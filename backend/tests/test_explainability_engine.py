import datetime
from unittest.mock import patch
import numpy as np
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.engineered_features import EngineeredFeatures
from app.repositories.explainability_repository import ExplainabilityRepository
from app.repositories.recommendation_repository import RecommendationRepository
from app.services.portfolio_optimizer import PortfolioOptimizer
from app.services.rule_based_explainer import RuleBasedExplainer
from app.services.shap_explainer import (
    FEATURE_ORDER,
    BackgroundDatasetBuilder,
    InsufficientExplainabilityDataError,
    PortfolioEvaluationModel,
    ShapExplainer,
)


def _seed_feature_history(
    db_session: Session,
    symbols=("RELIANCE.NS", "TCS.NS", "HDFCBANK.NS"),
    num_days: int = 30,
    include_missing_row: bool = False,
):
    """Seed deterministic EngineeredFeatures rows for testing without live market data."""
    base_date = datetime.date(2026, 2, 1)
    for sym_idx, sym in enumerate(symbols):
        for day_idx in range(num_days):
            d = base_date + datetime.timedelta(days=day_idx)
            if include_missing_row and day_idx == 5:
                db_session.add(
                    EngineeredFeatures(
                        symbol=sym,
                        date=d,
                        sma_20=None,
                        sma_50=None,
                        ema_20=None,
                        ema_50=None,
                        rsi_14=None,
                        macd=None,
                        macd_signal=None,
                        macd_histogram=None,
                        daily_return=None,
                        rolling_volatility=None,
                    )
                )
                continue

            trend_factor = 1.0 + 0.002 * day_idx + 0.001 * sym_idx
            sma_50 = 1000.0 + sym_idx * 500.0
            sma_20 = sma_50 * (0.995 + 0.001 * day_idx)
            ema_50 = sma_50 * 0.998
            ema_20 = ema_50 * (0.996 + 0.0012 * day_idx)
            rsi = min(72.0, 42.0 + day_idx * 0.8 + sym_idx * 1.5)
            macd_hist = -0.5 + day_idx * 0.08
            daily_ret = 0.0005 * ((day_idx % 5) - 1) + 0.001 * trend_factor
            roll_vol = 0.14 + 0.003 * (day_idx % 7)

            db_session.add(
                EngineeredFeatures(
                    symbol=sym,
                    date=d,
                    sma_20=round(sma_20, 4),
                    sma_50=round(sma_50, 4),
                    ema_20=round(ema_20, 4),
                    ema_50=round(ema_50, 4),
                    rsi_14=round(rsi, 4),
                    macd=round(macd_hist + 1.0, 4),
                    macd_signal=1.0,
                    macd_histogram=round(macd_hist, 4),
                    daily_return=round(daily_ret, 6),
                    rolling_volatility=round(roll_vol, 6),
                )
            )
    db_session.commit()


def _load_features_by_symbol(db_session: Session, symbols):
    out = {}
    for sym in symbols:
        rows = (
            db_session.query(EngineeredFeatures)
            .filter(EngineeredFeatures.symbol == sym)
            .order_by(EngineeredFeatures.date.asc())
            .all()
        )
        out[sym] = rows
    return out


# ---------------------------------------------------------------------------
# 1. SHAP Engine Tests
# ---------------------------------------------------------------------------


def test_shap_evaluation_model_input_and_ordering():
    model = PortfolioEvaluationModel(risk_tolerance="Moderate", liquidity_score=0.8)
    X = np.array(
        [
            [0.02, 0.025, 62.0, 1.5, 0.004, 0.12],
            [-0.02, -0.025, 35.0, -1.5, -0.004, 0.32],
        ]
    )
    scores = model.evaluate(X)
    assert scores.shape == (2,)
    assert scores[0] > scores[1]

    with pytest.raises(ValueError, match="Expected 6 features"):
        model.evaluate(np.array([[1.0, 2.0]]))


def test_shap_explainer_generation_determinism_and_additivity(db_session: Session):
    symbols = ["RELIANCE.NS", "TCS.NS"]
    _seed_feature_history(db_session, symbols=symbols, num_days=25, include_missing_row=True)
    features_by_sym = _load_features_by_symbol(db_session, symbols)
    weights = {"RELIANCE.NS": 0.6, "TCS.NS": 0.4}

    explainer = ShapExplainer()
    res1 = explainer.explain(
        features_by_symbol=features_by_sym,
        weights=weights,
        risk_tolerance="Moderate",
        liquidity_score=0.75,
        seed=42,
    )
    res2 = explainer.explain(
        features_by_symbol=features_by_sym,
        weights=weights,
        risk_tolerance="Moderate",
        liquidity_score=0.75,
        seed=42,
    )

    assert res1["background_metadata"]["feature_order"] == FEATURE_ORDER
    assert res1["background_metadata"]["background_date_end"] < res1["observation_date"]
    assert res1["baseline_value"] == res2["baseline_value"]
    assert res1["evaluated_score"] == res2["evaluated_score"]
    assert res1["feature_attributions"] == res2["feature_attributions"]

    shap_sum = sum(a["shap_value"] for a in res1["feature_attributions"])
    assert abs((res1["baseline_value"] + shap_sum) - res1["evaluated_score"]) < 1e-3

    directions = {a["direction"] for a in res1["feature_attributions"]}
    assert len(res1["feature_attributions"]) == len(FEATURE_ORDER)
    assert "positive" in directions or "negative" in directions


def test_shap_positive_and_negative_attributions_present(db_session: Session):
    symbols = ["RELIANCE.NS", "TCS.NS"]
    _seed_feature_history(db_session, symbols=symbols, num_days=20)
    # Override the latest observation with strong positive momentum and high volatility
    latest_date = datetime.date(2026, 2, 1) + datetime.timedelta(days=19)
    for sym in symbols:
        rec = (
            db_session.query(EngineeredFeatures)
            .filter(EngineeredFeatures.symbol == sym, EngineeredFeatures.date == latest_date)
            .one()
        )
        rec.sma_20 = 1200.0
        rec.sma_50 = 1000.0
        rec.ema_20 = 1210.0
        rec.ema_50 = 1000.0
        rec.rsi_14 = 66.0
        rec.macd_histogram = 3.5
        rec.daily_return = 0.015
        rec.rolling_volatility = 0.55
    db_session.commit()

    features_by_sym = _load_features_by_symbol(db_session, symbols)
    res = ShapExplainer().explain(
        features_by_symbol=features_by_sym,
        weights={"RELIANCE.NS": 0.5, "TCS.NS": 0.5},
        risk_tolerance="Conservative",
        liquidity_score=0.7,
        seed=42,
    )

    assert len(res["positive_contributions"]) > 0
    assert len(res["negative_contributions"]) > 0
    neg_features = {c["feature"] for c in res["negative_contributions"]}
    assert "rolling_volatility" in neg_features


def test_shap_insufficient_background_data_raises_error(db_session: Session):
    symbols = ["RELIANCE.NS", "TCS.NS"]
    _seed_feature_history(db_session, symbols=symbols, num_days=5)
    features_by_sym = _load_features_by_symbol(db_session, symbols)

    with pytest.raises(InsufficientExplainabilityDataError, match="Insufficient overlapping historical feature"):
        BackgroundDatasetBuilder.build(
            features_by_symbol=features_by_sym,
            weights={"RELIANCE.NS": 0.5, "TCS.NS": 0.5},
        )


# ---------------------------------------------------------------------------
# 2. Rule-Based Engine Tests
# ---------------------------------------------------------------------------


def test_rule_based_explainer_positive_negative_neutral_and_ranking():
    attributions = [
        {
            "feature": "rolling_volatility",
            "display_name": "Rolling Volatility (20d)",
            "feature_value": 0.32,
            "shap_value": -0.095,
            "importance": 0.095,
            "direction": "negative",
        },
        {
            "feature": "rsi_14",
            "display_name": "Momentum (RSI-14)",
            "feature_value": 63.0,
            "shap_value": 0.072,
            "importance": 0.072,
            "direction": "positive",
        },
        {
            "feature": "macd_histogram",
            "display_name": "MACD Histogram",
            "feature_value": 0.01,
            "shap_value": 0.001,
            "importance": 0.001,
            "direction": "neutral",
        },
    ]

    engine = RuleBasedExplainer(neutral_threshold=0.005)
    output = engine.generate(
        feature_attributions=attributions,
        baseline_value=0.10,
        evaluated_score=0.078,
        portfolio_context={
            "risk_tolerance": "Moderate",
            "expected_return": 0.14,
            "volatility": 0.18,
            "liquidity_score": 0.85,
        },
    )

    tech = output["technical_explanation"]
    inv = output["investor_explanation"]

    assert "Momentum (RSI-14)" in tech
    assert "Rolling Volatility (20d)" in tech
    assert "negligible/neutral" in tech
    assert "MACD Histogram" in tech
    assert "do not imply causal return guarantees" in tech

    assert "Moderate" in inv
    assert "do not guarantee future performance" in inv
    # Ensure no contradictory claim that rolling_volatility was positive
    assert "rolling volatility" in inv.lower()


# ---------------------------------------------------------------------------
# 3. Backend API, Persistence, Failure Handling & E2E Integration Tests
# ---------------------------------------------------------------------------


def test_explanation_api_not_found_and_not_ready(client: TestClient, db_session: Session):
    # 1. Missing recommendation -> 404
    res_missing = client.get("/api/v1/recommendations/non-existent-id/explanation")
    assert res_missing.status_code == 404

    # 2. PENDING recommendation -> 409
    repo = RecommendationRepository(db_session)
    rec = repo.create_recommendation(
        symbols={"symbols": ["RELIANCE.NS", "TCS.NS"]},
        task_id="pending-task-1",
        recommendation_id="rec-pending-1",
    )
    res_pending = client.get(f"/api/v1/recommendations/{rec.id}/explanation")
    assert res_pending.status_code == 409


def test_explanation_api_insufficient_data_persists_failure(client: TestClient, db_session: Session):
    _seed_feature_history(db_session, symbols=["RELIANCE.NS", "TCS.NS"], num_days=4)

    repo = RecommendationRepository(db_session)
    rec = repo.create_recommendation(
        symbols={"symbols": ["RELIANCE.NS", "TCS.NS"]},
        task_id="task-short-1",
        recommendation_id="rec-short-1",
    )
    repo.update_recommendation(
        rec.id,
        status="COMPLETED",
        result_data={
            "recommended_portfolio_id": 1,
            "pareto_portfolios": [
                {
                    "portfolio_id": 1,
                    "weights": {"RELIANCE.NS": 0.5, "TCS.NS": 0.5},
                    "metrics": {
                        "expected_return": 0.12,
                        "volatility": 0.15,
                        "liquidity_score": 0.8,
                        "sharpe_ratio": 0.46,
                    },
                }
            ],
        },
    )

    res = client.get(f"/api/v1/recommendations/{rec.id}/explanation")
    assert res.status_code == 422
    assert "Insufficient" in res.json()["detail"]

    exp_repo = ExplainabilityRepository(db_session)
    failed_rec = exp_repo.get_by_recommendation_and_portfolio(rec.id, "1")
    assert failed_rec is not None
    assert failed_rec.status == "FAILED"
    assert failed_rec.feature_attributions is None


def test_end_to_end_optimization_explanation_persistence_and_retrieval(
    client: TestClient, db_session: Session
):
    symbols = ["RELIANCE.NS", "TCS.NS", "HDFCBANK.NS"]
    _seed_feature_history(db_session, symbols=symbols, num_days=25)

    # 1. Run real NSGA-II optimizer on seeded DB
    optimizer = PortfolioOptimizer(db_session)
    opt_result = optimizer.optimize(
        symbols=symbols,
        pop_size=12,
        generations=10,
        risk_tolerance="Moderate",
        seed=42,
    )
    assert opt_result["status"] == "success"
    rec_pid = opt_result["recommended_portfolio_id"]

    # 2. Persist recommendation
    repo = RecommendationRepository(db_session)
    rec = repo.create_recommendation(
        symbols={"symbols": symbols},
        task_id="task-e2e-xai",
        recommendation_id="rec-e2e-xai",
        parameters=opt_result["parameters"],
    )
    repo.update_recommendation(rec.id, status="COMPLETED", result_data=opt_result)

    # 3. First GET computes, persists, and returns explanation
    res1 = client.get(f"/api/v1/recommendations/{rec.id}/explanation")
    assert res1.status_code == 200
    body1 = res1.json()
    assert body1["recommendation_id"] == rec.id
    assert body1["selected_portfolio_id"] == str(rec_pid)
    assert len(body1["feature_attributions"]) == len(FEATURE_ORDER)
    assert len(body1["feature_importance_ranking"]) == len(FEATURE_ORDER)
    assert body1["technical_explanation"]
    assert body1["investor_explanation"]
    assert body1["selected_portfolio"]["portfolio_id"] == rec_pid

    # 4. Second GET returns persisted record without invoking ShapExplainer.explain again
    with patch("app.services.explainability_service.ShapExplainer.explain") as mock_explain:
        res2 = client.get(f"/api/v1/recommendations/{rec.id}/explanation")
        assert res2.status_code == 200
        mock_explain.assert_not_called()
        assert res2.json()["explanation_id"] == body1["explanation_id"]
