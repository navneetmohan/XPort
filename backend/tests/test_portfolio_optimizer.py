import numpy as np
import pytest
from sqlalchemy.orm import Session
from app.services.portfolio_optimizer import PortfolioOptimizer


def test_nsga2_optimization_execution_and_constraints(db_session: Session, populated_market_data):
    """
    Verify NSGA-II optimizer generates valid non-dominated Pareto frontier solutions
    with long-only weights summing to 1.0, bounds respected, and finite objective metrics.
    """
    optimizer = PortfolioOptimizer(db_session)
    res = optimizer.optimize(
        symbols=populated_market_data,
        pop_size=24,
        generations=20,
        risk_tolerance="Moderate",
        investment_amount=250000.0,
        min_weight=0.05,
        max_weight=0.60,
        seed=42,
    )

    assert res["status"] == "success"
    assert res["algorithm"] == "NSGA-II"
    assert res["num_solutions"] >= 2
    assert len(res["pareto_portfolios"]) == res["num_solutions"]
    assert res["recommended_portfolio_id"] is not None
    assert "correlation_matrix" in res
    assert len(res["asset_metrics"]) == len(res["symbols"])

    for port in res["pareto_portfolios"]:
        weights = port["weights"]
        amounts = port["allocated_amounts"]
        metrics = port["metrics"]
        objectives = port["objectives"]

        # 1. Long-only & bound constraints: min_weight <= w <= max_weight
        for sym, w in weights.items():
            assert w >= 0.0, f"Weight for {sym} is negative: {w}"
            assert 0.05 - 1e-3 <= w <= 0.60 + 1e-3, f"Weight for {sym} out of bounds: {w}"

        # 2. Sum of weights == 1.0 and allocated amounts sum to investment_amount
        total_weight = sum(weights.values())
        assert abs(total_weight - 1.0) <= 1e-3, f"Weights sum to {total_weight}, expected 1.0"
        assert abs(sum(amounts.values()) - 250000.0) <= 50.0
        assert port["constraints_satisfied"] is True

        # 3. Finite numerical objective metrics and real_return consistency
        assert np.isfinite(metrics["expected_return"])
        assert np.isfinite(metrics["real_return"])
        assert abs(metrics["real_return"] - (metrics["expected_return"] - metrics["inflation_rate"])) <= 1e-4
        assert np.isfinite(metrics["volatility"]) and metrics["volatility"] >= 0.0
        assert np.isfinite(metrics["liquidity_score"])
        assert np.isfinite(metrics["sharpe_ratio"])
        assert abs(objectives["neg_expected_return"] + metrics["expected_return"]) <= 1e-5
        assert abs(objectives["volatility"] - metrics["volatility"]) <= 1e-5
        assert abs(objectives["neg_liquidity_score"] + metrics["liquidity_score"]) <= 1e-5

    # 4. Verify non-dominance among returned Pareto candidates
    objs = np.array(
        [
            [
                p["objectives"]["neg_expected_return"],
                p["objectives"]["volatility"],
                p["objectives"]["neg_liquidity_score"],
            ]
            for p in res["pareto_portfolios"]
        ]
    )
    for i in range(len(objs)):
        for j in range(len(objs)):
            if i != j:
                assert not (np.all(objs[j] <= objs[i] + 1e-9) and np.any(objs[j] < objs[i] - 1e-9))


def test_nsga2_risk_tolerance_selection(db_session: Session, populated_market_data):
    """Verify Conservative vs Aggressive risk tolerance selects appropriate Pareto candidates."""
    optimizer = PortfolioOptimizer(db_session)
    res_cons = optimizer.optimize(
        symbols=populated_market_data,
        pop_size=24,
        generations=20,
        risk_tolerance="Conservative",
        seed=42,
    )
    res_agg = optimizer.optimize(
        symbols=populated_market_data,
        pop_size=24,
        generations=20,
        risk_tolerance="Aggressive",
        seed=42,
    )
    cons_port = next(
        p for p in res_cons["pareto_portfolios"] if p["portfolio_id"] == res_cons["recommended_portfolio_id"]
    )
    agg_port = next(
        p for p in res_agg["pareto_portfolios"] if p["portfolio_id"] == res_agg["recommended_portfolio_id"]
    )
    assert cons_port["metrics"]["volatility"] <= agg_port["metrics"]["volatility"] + 1e-6


def test_nsga2_invalid_inputs_and_insufficient_data(db_session: Session, populated_market_data):
    """Verify NSGA-II rejects invalid parameters and insufficient market data."""
    optimizer = PortfolioOptimizer(db_session)

    with pytest.raises(ValueError, match="Insufficient market data"):
        optimizer.optimize(symbols=["NON_EXISTENT1.NS", "NON_EXISTENT2.NS"])

    with pytest.raises(ValueError, match="At least 2 distinct"):
        optimizer.optimize(symbols=["RELIANCE.NS"])

    with pytest.raises(ValueError, match="min_weight"):
        optimizer.optimize(
            symbols=populated_market_data,
            min_weight=0.5,
            max_weight=0.3,
        )

    with pytest.raises(ValueError, match="investment_amount"):
        optimizer.optimize(symbols=populated_market_data, investment_amount=-100.0)
