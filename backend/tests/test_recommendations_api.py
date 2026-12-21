from unittest.mock import patch
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session
from app.core.tasks import run_portfolio_optimization_task
from app.repositories.recommendation_repository import RecommendationRepository


@patch("app.api.v1.endpoints.recommendations.run_portfolio_optimization_task.delay")
def test_submit_recommendation_with_payload(mock_task, client: TestClient):
    """Verify submitting a POST recommendation with JSON payload dispatches job and returns 202 Accepted."""
    mock_task.return_value.id = "rec-task-uuid-123"
    payload = {
        "symbols": ["RELIANCE.NS", "TCS.NS", "HDFCBANK.NS"],
        "pop_size": 20,
        "generations": 20,
        "risk_tolerance": "Conservative",
        "investment_horizon": 7,
        "investment_amount": 500000.0,
        "min_weight": 0.1,
        "max_weight": 0.6,
    }
    response = client.post("/api/v1/recommendations", json=payload)
    assert response.status_code == 202
    data = response.json()
    assert data["task_id"] == "rec-task-uuid-123"
    assert "recommendation_id" in data
    assert data["status"] == "PENDING"
    assert data["symbols"] == ["RELIANCE.NS", "TCS.NS", "HDFCBANK.NS"]
    assert data["parameters"]["risk_tolerance"] == "Conservative"
    assert data["parameters"]["investment_amount"] == 500000.0
    mock_task.assert_called_once()


def test_submit_recommendation_rejects_invalid_bounds(client: TestClient):
    """Verify invalid min_weight/max_weight returns HTTP 422."""
    response = client.post(
        "/api/v1/recommendations",
        json={
            "symbols": ["RELIANCE.NS", "TCS.NS"],
            "min_weight": 0.6,
            "max_weight": 0.4,
        },
    )
    assert response.status_code == 422


def test_get_recommendation_status_endpoint(client: TestClient, db_session: Session):
    """Verify querying GET /api/v1/recommendations/{id} returns saved recommendation result."""
    repo = RecommendationRepository(db_session)
    rec = repo.create_recommendation(
        symbols={"symbols": ["RELIANCE.NS", "TCS.NS"]},
        task_id="test-task-999",
        recommendation_id="rec-uuid-12345",
    )
    repo.update_recommendation(
        recommendation_id=rec.id,
        status="COMPLETED",
        result_data={
            "status": "success",
            "algorithm": "NSGA-II",
            "pareto_portfolios": [
                {
                    "portfolio_id": 1,
                    "weights": {"RELIANCE.NS": 0.6, "TCS.NS": 0.4},
                    "metrics": {"expected_return": 0.15, "volatility": 0.12, "sharpe_ratio": 0.83},
                }
            ],
        },
    )

    response = client.get(f"/api/v1/recommendations/{rec.id}")
    assert response.status_code == 200
    data = response.json()
    assert data["recommendation_id"] == "rec-uuid-12345"
    assert data["status"] == "COMPLETED"
    assert "result_data" in data
    assert len(data["result_data"]["pareto_portfolios"]) == 1


@patch("app.core.tasks.SessionLocal")
def test_run_portfolio_optimization_celery_task(mock_session_local, db_session: Session, populated_market_data):
    """Verify Celery task run_portfolio_optimization_task executes eagerly and stores result in DB."""
    mock_session_local.return_value = db_session
    result = run_portfolio_optimization_task(
        symbols=populated_market_data,
        pop_size=20,
        generations=20,
        recommendation_id="rec-celery-test-1",
    )  
    assert result["status"] == "success"
    assert result["algorithm"] == "NSGA-II"

    repo = RecommendationRepository(db_session)
    stored_rec = repo.get_by_id_or_task_id("rec-celery-test-1")
    assert stored_rec is not None
    assert stored_rec.status == "COMPLETED"
    assert stored_rec.result_data["num_solutions"] > 0


def test_end_to_end_recommendation_lifecycle_no_duplicate_insert(
    client: TestClient, db_session: Session, populated_market_data
):
    """
    Regression test for duplicate primary-key violation:
    1. FastAPI creates exactly one PENDING record before dispatching Celery.
    2. Celery updates the existing record (RUNNING -> COMPLETED) instead of inserting a duplicate.
    3. Duplicate task delivery does not create duplicate rows or fail.
    4. Persisted Pareto results are retrievable via GET and satisfy weight constraints.
    """
    from sqlalchemy import func, select
    from app.models.portfolio_recommendation import PortfolioRecommendation

    payload = {
        "symbols": populated_market_data,
        "pop_size": 20,
        "generations": 20,
        "risk_tolerance": "Moderate",
    }

    with patch("app.core.tasks.SessionLocal", return_value=db_session), patch.object(
        db_session, "close", lambda: None
    ):
        # Step 1: Submit via FastAPI (executes eagerly via Celery test config)
        post_res = client.post("/api/v1/recommendations", json=payload)
        assert post_res.status_code == 202
        rec_id = post_res.json()["recommendation_id"]

        # Verify exactly one record exists in DB
        count = db_session.scalar(
            select(func.count()).select_from(PortfolioRecommendation).where(
                PortfolioRecommendation.id == rec_id
            )
        )
        assert count == 1

        # Step 2: Simulate duplicate Celery task delivery with the same recommendation_id
        dup_res = run_portfolio_optimization_task(
            symbols=populated_market_data,
            pop_size=20,
            generations=20,
            recommendation_id=rec_id,
        )
        assert dup_res["status"] == "success"

        count_after_dup = db_session.scalar(
            select(func.count()).select_from(PortfolioRecommendation).where(
                PortfolioRecommendation.id == rec_id
            )
        )
        assert count_after_dup == 1

    # Step 3: Retrieve persisted result via GET endpoint
    get_res = client.get(f"/api/v1/recommendations/{rec_id}")
    assert get_res.status_code == 200
    body = get_res.json()
    assert body["status"] == "COMPLETED"
    pareto = body["result_data"]["pareto_portfolios"]
    assert len(pareto) >= 1
    for port in pareto:
        weights = port["weights"]
        assert all(w >= 0.0 for w in weights.values())
        assert abs(sum(weights.values()) - 1.0) <= 1e-3


def test_optimization_failure_marks_record_failed(db_session: Session):
    """Verify optimization exceptions roll back cleanly and mark existing record as FAILED."""
    repo = RecommendationRepository(db_session)
    rec = repo.create_recommendation(
        symbols={"symbols": ["NON_EXISTENT_1.NS", "NON_EXISTENT_2.NS"]},
        recommendation_id="rec-fail-test-1",
    )
    assert rec.status == "PENDING"

    with patch("app.core.tasks.SessionLocal", return_value=db_session), patch.object(
        db_session, "close", lambda: None
    ):
        err_res = run_portfolio_optimization_task(
            symbols=["NON_EXISTENT_1.NS", "NON_EXISTENT_2.NS"],
            pop_size=20,
            generations=20,
            recommendation_id="rec-fail-test-1",
        )

    assert err_res["status"] == "FAILED"
    assert "error" in err_res
    stored = repo.get_by_id_or_task_id("rec-fail-test-1")
    assert stored is not None
    assert stored.status == "FAILED"
    assert stored.result_data["status"] == "FAILED"
