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
