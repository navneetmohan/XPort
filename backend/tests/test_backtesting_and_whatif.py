import datetime
from unittest.mock import patch
import numpy as np
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.engineered_features import EngineeredFeatures
from app.models.market_data import MarketData
from app.repositories.backtest_repository import BacktestRepository
from app.repositories.recommendation_repository import RecommendationRepository
from app.repositories.whatif_repository import WhatIfRepository
from app.services.backtesting_service import BacktestingService, InsufficientBacktestDataError
from app.services.portfolio_optimizer import PortfolioOptimizer
from app.services.whatif_service import WhatIfService, WhatIfValidationError


def _seed_market_and_features(db_session: Session, num_days: int = 45):
    """Seed deterministic MarketData and EngineeredFeatures for RELIANCE.NS, TCS.NS, and NIFTYBEES.NS."""
    base_date = datetime.date(2026, 1, 1)
    symbols_cfg = {
        "RELIANCE.NS": (1000.0, 0.0020),
        "TCS.NS": (3000.0, 0.0012),
        "NIFTYBEES.NS": (250.0, 0.0010),
    }

    for sym, (start_px, base_ret) in symbols_cfg.items():
        px = start_px
        for idx in range(num_days):
            d = base_date + datetime.timedelta(days=idx)
            # Alternating small deterministic moves
            ret = base_ret + (0.004 if idx % 3 == 0 else -0.0015)
            prev_px = px
            px = round(prev_px * (1.0 + ret), 4)
            db_session.add(
                MarketData(
                    symbol=sym,
                    asset_class="stocks" if sym != "NIFTYBEES.NS" else "mutual_funds",
                    date=d,
                    open=prev_px,
                    high=max(prev_px, px) * 1.005,
                    low=min(prev_px, px) * 0.995,
                    close=px,
                    adj_close=px,
                    volume=100000 + idx * 500,
                )
            )
            db_session.add(
                EngineeredFeatures(
                    symbol=sym,
                    date=d,
                    sma_20=px * 0.99,
                    sma_50=px * 0.97,
                    ema_20=px * 0.992,
                    ema_50=px * 0.975,
                    rsi_14=56.0,
                    macd=1.2,
                    macd_signal=0.9,
                    macd_histogram=0.3,
                    daily_return=round(ret, 6),
                    rolling_volatility=0.14,
                )
            )
    db_session.commit()


def _create_completed_recommendation(db_session: Session, rec_id: str = "rec-stage9-1"):
    optimizer = PortfolioOptimizer(db_session)
    opt_res = optimizer.optimize(
        symbols=["RELIANCE.NS", "TCS.NS"],
        pop_size=12,
        generations=10,
        risk_tolerance="Moderate",
        investment_amount=100000.0,
        seed=42,
    )
    repo = RecommendationRepository(db_session)
    rec = repo.create_recommendation(
        symbols={"symbols": ["RELIANCE.NS", "TCS.NS"]},
        task_id=f"task-{rec_id}",
        recommendation_id=rec_id,
        parameters=opt_res["parameters"],
    )
    repo.update_recommendation(rec.id, status="COMPLETED", result_data=opt_res)
    return rec


# ---------------------------------------------------------------------------
# 1. Backtesting Unit & Service Tests
# ---------------------------------------------------------------------------


def test_backtesting_metrics_rebalancing_and_benchmark(db_session: Session):
    _seed_market_and_features(db_session, num_days=45)
    rec = _create_completed_recommendation(db_session, rec_id="rec-bt-unit")

    svc = BacktestingService(db_session)
    bt, _, _ = svc.validate_and_create_backtest(
        recommendation_id=rec.id,
        start_date=datetime.date(2026, 1, 1),
        end_date=datetime.date(2026, 2, 14),
        initial_investment=100000.0,
        benchmark_symbol="NIFTYBEES.NS",
        transaction_cost=0.001,
        rebalancing_frequency="monthly",
    )
    completed = svc.execute_backtest(bt.id)

    assert completed.status == "COMPLETED"
    assert completed.evaluation_mode == "historical_in_sample"
    assert completed.final_portfolio_value is not None and completed.final_portfolio_value > 0
    assert completed.total_return is not None
    assert completed.cagr is not None
    assert completed.annualized_volatility is not None and completed.annualized_volatility >= 0
    assert completed.max_drawdown is not None and completed.max_drawdown <= 0
    assert completed.sharpe_ratio is not None
    assert completed.sortino_ratio is not None
    assert len(completed.portfolio_value_history) == 44
    assert len(completed.daily_returns) == 44
    assert completed.additional_metrics["rebalance_count"] >= 1
    assert completed.additional_metrics["total_transaction_costs"] > 0
    # Verify daily_returns[t] matches value[t] / value[t-1] - 1 even across rebalance days
    for idx in range(1, len(completed.portfolio_value_history)):
        prev_v = completed.portfolio_value_history[idx - 1]["value"]
        curr_v = completed.portfolio_value_history[idx]["value"]
        expected_ret = (curr_v / prev_v) - 1.0
        assert abs(completed.daily_returns[idx]["return"] - expected_ret) < 1e-3
    assert completed.benchmark_metrics is not None
    assert completed.benchmark_metrics["available"] is True
    assert completed.benchmark_metrics["symbol"] == "NIFTYBEES.NS"


def test_backtesting_missing_benchmark_still_completes(db_session: Session):
    _seed_market_and_features(db_session, num_days=20)
    rec = _create_completed_recommendation(db_session, rec_id="rec-bt-nobench")

    svc = BacktestingService(db_session)
    bt, _, _ = svc.validate_and_create_backtest(
        recommendation_id=rec.id,
        start_date=datetime.date(2026, 1, 1),
        end_date=datetime.date(2026, 1, 20),
        initial_investment=50000.0,
        benchmark_symbol="MISSING_BENCH.NS",
        transaction_cost=0.0,
        rebalancing_frequency="none",
    )
    completed = svc.execute_backtest(bt.id)

    assert completed.status == "COMPLETED"
    assert completed.benchmark_metrics["available"] is False
    assert "No historical market data" in completed.benchmark_metrics["reason"]


def test_backtesting_insufficient_data_marks_failed(db_session: Session):
    _seed_market_and_features(db_session, num_days=4)
    repo = RecommendationRepository(db_session)
    rec = repo.create_recommendation(
        symbols={"symbols": ["RELIANCE.NS", "TCS.NS"]},
        task_id="task-short-bt",
        recommendation_id="rec-short-bt",
    )
    repo.update_recommendation(
        rec.id,
        status="COMPLETED",
        result_data={
            "recommended_portfolio_id": 1,
            "pareto_portfolios": [
                {"portfolio_id": 1, "weights": {"RELIANCE.NS": 0.5, "TCS.NS": 0.5}, "metrics": {}}
            ],
        },
    )

    svc = BacktestingService(db_session)
    bt, _, _ = svc.validate_and_create_backtest(
        recommendation_id=rec.id,
        start_date=datetime.date(2026, 1, 1),
        end_date=datetime.date(2026, 1, 10),
    )
    with pytest.raises(InsufficientBacktestDataError):
        svc.execute_backtest(bt.id)

    failed = BacktestRepository(db_session).get_by_id(bt.id)
    assert failed is not None
    assert failed.status == "FAILED"
    assert "Insufficient" in (failed.error_message or "")


# ---------------------------------------------------------------------------
# 2. Backtesting API Tests
# ---------------------------------------------------------------------------


def test_backtest_api_submission_listing_and_errors(client: TestClient, db_session: Session):
    _seed_market_and_features(db_session, num_days=30)
    rec = _create_completed_recommendation(db_session, rec_id="rec-bt-api")

    # 1. Invalid date range -> 422
    bad_dates = client.post(
        f"/api/v1/recommendations/{rec.id}/backtest",
        json={"start_date": "2026-02-01", "end_date": "2026-01-01"},
    )
    assert bad_dates.status_code == 422

    # 2. Missing recommendation -> 404
    missing_rec = client.post(
        "/api/v1/recommendations/does-not-exist/backtest",
        json={"start_date": "2026-01-01", "end_date": "2026-01-25"},
    )
    assert missing_rec.status_code == 404

    # 3. Invalid portfolio ID -> 404
    bad_port = client.post(
        f"/api/v1/recommendations/{rec.id}/backtest",
        json={"portfolio_id": 9999, "start_date": "2026-01-01", "end_date": "2026-01-25"},
    )
    assert bad_port.status_code == 404

    # 4. Valid submission (mock Celery task execution so SessionLocal is not used)
    with patch("app.api.v1.endpoints.recommendations.run_backtest_task.delay") as mock_delay:
        mock_delay.return_value.id = "celery-bt-task-1"
        res = client.post(
            f"/api/v1/recommendations/{rec.id}/backtest",
            json={
                "start_date": "2026-01-01",
                "end_date": "2026-01-25",
                "initial_investment": 100000,
                "benchmark_symbol": "NIFTYBEES.NS",
                "transaction_cost": 0.001,
                "rebalancing_frequency": "none",
            },
        )
    assert res.status_code == 202
    bt_id = res.json()["backtest_id"]

    # Execute via service using test db_session
    BacktestingService(db_session).execute_backtest(bt_id)

    # 5. List & Retrieve
    list_res = client.get(f"/api/v1/recommendations/{rec.id}/backtest")
    assert list_res.status_code == 200
    assert list_res.json()["total"] == 1

    detail_res = client.get(f"/api/v1/recommendations/{rec.id}/backtest/{bt_id}")
    assert detail_res.status_code == 200
    assert detail_res.json()["status"] == "COMPLETED"
    assert detail_res.json()["final_portfolio_value"] > 0


# ---------------------------------------------------------------------------
# 3. What-If Unit, Isolation & API Tests
# ---------------------------------------------------------------------------


def test_whatif_service_execution_and_parent_isolation(db_session: Session):
    _seed_market_and_features(db_session, num_days=30)
    rec = _create_completed_recommendation(db_session, rec_id="rec-wi-unit")
    original_snapshot = dict(rec.result_data)
    original_params = dict(rec.parameters)

    svc = WhatIfService(db_session)
    scen, parent = svc.create_validated_scenario(
        recommendation_id=rec.id,
        scenario_name="Aggressive Scenario",
        modified_parameters={
            "risk_tolerance": "Aggressive",
            "investment_amount": 250000.0,
            "pop_size": 12,
            "generations": 10,
        },
    )
    completed = svc.execute_scenario(scen.id)

    assert completed.status == "COMPLETED"
    assert completed.optimization_result is not None
    assert completed.selected_portfolio_id is not None

    comparison = svc.build_comparison(parent, completed)
    assert comparison is not None
    assert "expected_return" in comparison["metric_diffs"]
    assert len(comparison["allocation_diffs"]) == 2

    # Verify parent recommendation was NOT mutated
    refreshed_parent = RecommendationRepository(db_session).get_by_id_or_task_id(rec.id)
    assert refreshed_parent is not None
    assert refreshed_parent.parameters == original_params
    assert refreshed_parent.result_data == original_snapshot


def test_whatif_validation_and_api_crud(client: TestClient, db_session: Session):
    _seed_market_and_features(db_session, num_days=30)
    rec = _create_completed_recommendation(db_session, rec_id="rec-wi-api")

    # 1. Invalid bounds (min_weight >= max_weight) -> 422
    bad_bounds = client.post(
        f"/api/v1/recommendations/{rec.id}/whatif",
        json={
            "scenario_name": "Invalid Bounds",
            "modified_parameters": {"min_weight": 0.6, "max_weight": 0.4},
        },
    )
    assert bad_bounds.status_code == 422

    # 2. Unsupported parameter -> 422
    bad_param = client.post(
        f"/api/v1/recommendations/{rec.id}/whatif",
        json={
            "scenario_name": "Unknown Param",
            "modified_parameters": {"magic_multiplier": 99},
        },
    )
    assert bad_param.status_code == 422

    # 3. Valid submission (mock Celery delay)
    with patch("app.api.v1.endpoints.recommendations.run_whatif_scenario_task.delay") as mock_delay:
        mock_delay.return_value.id = "celery-wi-task-1"
        res = client.post(
            f"/api/v1/recommendations/{rec.id}/whatif",
            json={
                "scenario_name": "Conservative Shift",
                "modified_parameters": {
                    "risk_tolerance": "Conservative",
                    "investment_horizon": 10,
                    "pop_size": 12,
                    "generations": 10,
                },
            },
        )
    assert res.status_code == 202
    scen_id = res.json()["scenario_id"]

    # Execute scenario in test session
    WhatIfService(db_session).execute_scenario(scen_id)

    # 4. List & Detail
    list_res = client.get(f"/api/v1/recommendations/{rec.id}/whatif")
    assert list_res.status_code == 200
    assert list_res.json()["total"] == 1
    assert list_res.json()["scenarios"][0]["comparison"] is not None

    detail_res = client.get(f"/api/v1/recommendations/{rec.id}/whatif/{scen_id}")
    assert detail_res.status_code == 200
    assert detail_res.json()["status"] == "COMPLETED"

    # 5. Delete scenario preserves parent recommendation
    del_res = client.delete(f"/api/v1/recommendations/{rec.id}/whatif/{scen_id}")
    assert del_res.status_code == 200
    assert del_res.json()["deleted"] is True
    assert RecommendationRepository(db_session).get_by_id_or_task_id(rec.id) is not None
    assert WhatIfRepository(db_session).get_by_id(scen_id) is None
