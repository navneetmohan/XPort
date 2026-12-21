import logging
from typing import Any, Dict, List, Optional, Tuple
import numpy as np
import pandas as pd
from pymoo.algorithms.moo.nsga2 import NSGA2
from pymoo.core.problem import ElementwiseProblem
from pymoo.optimize import minimize
from sqlalchemy.orm import Session
from app.core.instruments import get_asset_class_for_symbol
from app.repositories.engineered_features_repository import EngineeredFeaturesRepository
from app.repositories.market_data_repository import MarketDataRepository

logger = logging.getLogger(__name__)


def _project_weights_to_simplex_bounds(
    raw_x: np.ndarray,
    min_weight: float,
    max_weight: float,
) -> np.ndarray:
    """
    Project a non-negative decision vector onto the bounded simplex:
    sum(w) == 1.0 and min_weight <= w_i <= max_weight.
    """
    n = len(raw_x)
    w = np.clip(np.asarray(raw_x, dtype=float), 0.0, None)
    if np.sum(w) <= 1e-12:
        w = np.ones(n, dtype=float) / n
    else:
        w = w / np.sum(w)

    # Iterative water-filling projection to satisfy [min_weight, max_weight] and sum == 1
    for _ in range(n * 2):
        below = w < min_weight - 1e-9
        above = w > max_weight + 1e-9
        if not np.any(below) and not np.any(above):
            break
        w = np.clip(w, min_weight, max_weight)
        diff = 1.0 - float(np.sum(w))
        if abs(diff) <= 1e-9:
            break
        if diff > 0:
            free = w < max_weight - 1e-9
        else:
            free = w > min_weight + 1e-9
        if not np.any(free):
            break
        w[free] += diff / float(np.sum(free))
        w = np.clip(w, min_weight, max_weight)

    total = float(np.sum(w))
    if total > 0:
        w = w / total
    return w


def _filter_nondominated(candidates: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Keep only genuinely non-dominated candidates across (f1, f2, f3) to be minimized."""
    if len(candidates) <= 1:
        return candidates
    objs = np.array(
        [
            [
                c["objectives"]["neg_expected_return"],
                c["objectives"]["volatility"],
                c["objectives"]["neg_liquidity_score"],
            ]
            for c in candidates
        ],
        dtype=float,
    )
    keep: List[Dict[str, Any]] = []
    seen_weights = set()
    for i in range(len(candidates)):
        dominated = False
        for j in range(len(candidates)):
            if i == j:
                continue
            if np.all(objs[j] <= objs[i] + 1e-9) and np.any(objs[j] < objs[i] - 1e-9):
                dominated = True
                break
        if not dominated:
            weight_key = tuple(sorted(candidates[i]["weights"].items()))
            if weight_key not in seen_weights:
                seen_weights.add(weight_key)
                keep.append(candidates[i])
    return keep


class PortfolioOptimizationProblem(ElementwiseProblem):
    """
    pymoo ElementwiseProblem formulation for Multi-Objective Portfolio Optimization.

    Objectives (all minimized):
      f1: -Expected Return (Annualized)
      f2: Portfolio Volatility / Risk (Annualized Standard Deviation)
      f3: -Portfolio Liquidity (Normalized Average Volume Score)

    Constraints:
      - Long-only portfolio weights w_i >= 0, sum(w_i) == 1
      - Per-asset bounds min_weight <= w_i <= max_weight
      - Optional inequality constraint: portfolio_volatility <= max_volatility
    """

    def __init__(
        self,
        expected_returns: np.ndarray,
        cov_matrix: np.ndarray,
        liquidity_scores: np.ndarray,
        min_weight: float = 0.0,
        max_weight: float = 1.0,
        max_volatility: Optional[float] = None,
    ):
        self.expected_returns = expected_returns
        self.cov_matrix = cov_matrix
        self.liquidity_scores = liquidity_scores
        self.min_weight = min_weight
        self.max_weight = max_weight
        self.max_volatility = max_volatility
        n_assets = len(expected_returns)

        super().__init__(
            n_var=n_assets,
            n_obj=3,
            n_ieq_constr=1 if max_volatility is not None else 0,
            xl=np.full(n_assets, min_weight),
            xu=np.full(n_assets, max_weight),
        )

    def _evaluate(self, x: np.ndarray, out: Dict[str, Any], *args: Any, **kwargs: Any) -> None:
        weights = _project_weights_to_simplex_bounds(x, self.min_weight, self.max_weight)

        # 1. Expected Return (maximize -> minimize negative)
        exp_return = float(np.dot(weights, self.expected_returns))
        f1 = -exp_return

        # 2. Portfolio Volatility (minimize)
        port_variance = float(np.dot(weights.T, np.dot(self.cov_matrix, weights)))
        port_volatility = float(np.sqrt(max(port_variance, 1e-8)))
        f2 = port_volatility

        # 3. Portfolio Liquidity (maximize -> minimize negative)
        port_liquidity = float(np.dot(weights, self.liquidity_scores))
        f3 = -port_liquidity

        out["F"] = [f1, f2, f3]

        if self.max_volatility is not None:
            out["G"] = [port_volatility - self.max_volatility]


class PortfolioOptimizer:
    """
    Service for executing NSGA-II Multi-Objective Portfolio Optimization
    using real persisted market data and engineered features.
    """

    def __init__(self, db: Session):
        self.db = db
        self.market_repo = MarketDataRepository(db)
        self.features_repo = EngineeredFeaturesRepository(db)

    def prepare_data(
        self,
        symbols: List[str],
        start_date: Optional[Any] = None,
        end_date: Optional[Any] = None,
    ) -> Tuple[List[str], np.ndarray, np.ndarray, np.ndarray, Dict[str, Dict[str, float]], List[Dict[str, Any]]]:
        """
        Fetch historical daily returns and volume data for target symbols
        and construct mean return vector, covariance matrix, correlation matrix, and liquidity vector.
        """
        clean_symbols = list(dict.fromkeys(s.strip().upper() for s in symbols if s.strip()))
        if len(clean_symbols) < 2:
            raise ValueError("At least 2 distinct asset symbols are required for portfolio optimization.")

        returns_dict: Dict[str, pd.Series] = {}
        volumes_dict: Dict[str, float] = {}

        for sym in clean_symbols:
            features = self.features_repo.get_features(
                symbol=sym, start_date=start_date, end_date=end_date, limit=5000
            )
            if features:
                s_returns = pd.Series(
                    [float(f.daily_return) for f in features if f.daily_return is not None],
                    index=[f.date for f in features if f.daily_return is not None],
                )
                returns_dict[sym] = s_returns

            market_recs, _ = self.market_repo.get_market_data(
                symbol=sym, start_date=start_date, end_date=end_date, limit=5000
            )
            if market_recs:
                vols = [float(m.volume) for m in market_recs if m.volume is not None and m.volume > 0]
                volumes_dict[sym] = float(np.mean(vols)) if vols else 1.0
            else:
                volumes_dict[sym] = 1.0

        available_symbols = [s for s in clean_symbols if s in returns_dict and len(returns_dict[s]) >= 5]

        if len(available_symbols) < 2:
            raise ValueError(
                f"Insufficient market data available for symbols {symbols}. Need at least 2 symbols with return history."
            )

        # Align return series into a single DataFrame
        returns_df = pd.DataFrame({s: returns_dict[s] for s in available_symbols}).dropna()
        if len(returns_df) < 5:
            raise ValueError(f"Insufficient overlapping return data for symbols {available_symbols}.")

        logger.info(
            f"NSGA-II prepare_data: assets={len(available_symbols)}, "
            f"observations={len(returns_df)}, symbols={available_symbols}"
        )

        # Annualized metrics (assuming 252 trading days/year)
        daily_mean_returns = returns_df.mean().values.astype(float)
        expected_returns = daily_mean_returns * 252.0

        daily_cov = returns_df.cov().values.astype(float)
        cov_matrix = daily_cov * 252.0

        corr_df = returns_df.corr().fillna(0.0)
        correlation_matrix: Dict[str, Dict[str, float]] = {
            s1: {s2: round(float(corr_df.loc[s1, s2]), 4) for s2 in available_symbols}
            for s1 in available_symbols
        }

        # Liquidity vector normalized between [0, 1]
        raw_volumes = np.array([volumes_dict[s] for s in available_symbols], dtype=float)
        max_vol = max(float(np.max(raw_volumes)), 1.0)
        liquidity_scores = raw_volumes / max_vol

        asset_metrics: List[Dict[str, Any]] = []
        for idx, sym in enumerate(available_symbols):
            ann_vol = float(np.sqrt(max(cov_matrix[idx, idx], 1e-8)))
            asset_metrics.append(
                {
                    "symbol": sym,
                    "asset_class": get_asset_class_for_symbol(sym),
                    "expected_return": round(float(expected_returns[idx]), 6),
                    "volatility": round(ann_vol, 6),
                    "liquidity_score": round(float(liquidity_scores[idx]), 6),
                }
            )

        return available_symbols, expected_returns, cov_matrix, liquidity_scores, correlation_matrix, asset_metrics

    def _resolve_risk_defaults(
        self,
        n_assets: int,
        risk_tolerance: str,
        min_weight: float,
        max_weight: Optional[float],
        max_volatility: Optional[float],
    ) -> Tuple[float, Optional[float]]:
        """Resolve effective max_weight and max_volatility from investor risk tolerance."""
        if max_weight is not None:
            effective_max_w = max_weight
        elif risk_tolerance == "Conservative":
            effective_max_w = min(1.0, max(0.35, (1.0 / n_assets) + 0.15))
        elif risk_tolerance == "Moderate":
            effective_max_w = min(1.0, max(0.50, (1.0 / n_assets) + 0.25))
        else:  # Aggressive
            effective_max_w = 1.0

        if min_weight >= effective_max_w:
            raise ValueError(
                f"min_weight ({min_weight}) must be less than effective max_weight ({effective_max_w})."
            )
        if min_weight * n_assets > 1.0 + 1e-6:
            raise ValueError(
                f"Infeasible min_weight ({min_weight}) for {n_assets} assets: sum exceeds 1.0."
            )
        if effective_max_w * n_assets < 1.0 - 1e-6:
            raise ValueError(
                f"Infeasible max_weight ({effective_max_w}) for {n_assets} assets: max possible sum is less than 1.0."
            )

        return effective_max_w, max_volatility

    def _select_preferred_portfolio(
        self,
        candidates: List[Dict[str, Any]],
        risk_tolerance: str,
        liquidity_preference: str,
    ) -> Optional[int]:
        """Select a recommended candidate ID aligned with the investor's risk tolerance."""
        if not candidates:
            return None
        feasible = [c for c in candidates if c["constraints_satisfied"]]
        pool = feasible if feasible else candidates

        if risk_tolerance == "Conservative":
            chosen = min(pool, key=lambda c: (c["metrics"]["volatility"], -c["metrics"]["sharpe_ratio"]))
        elif risk_tolerance == "Aggressive":
            chosen = max(pool, key=lambda c: (c["metrics"]["expected_return"], c["metrics"]["sharpe_ratio"]))
        else:  # Moderate
            if liquidity_preference == "High":
                chosen = max(
                    pool,
                    key=lambda c: (c["metrics"]["sharpe_ratio"] * 0.7 + c["metrics"]["liquidity_score"] * 0.3),
                )
            else:
                chosen = max(pool, key=lambda c: c["metrics"]["sharpe_ratio"])
        return chosen["portfolio_id"]

    def optimize(
        self,
        symbols: Optional[List[str]] = None,
        pop_size: int = 50,
        generations: int = 50,
        risk_free_rate: float = 0.05,
        risk_tolerance: str = "Moderate",
        investment_horizon: int = 5,
        investment_amount: float = 100000.0,
        liquidity_preference: str = "Medium",
        min_weight: float = 0.0,
        max_weight: Optional[float] = None,
        max_volatility: Optional[float] = None,
        inflation_rate: float = 0.06,
        seed: int = 42,
    ) -> Dict[str, Any]:
        """
        Execute NSGA-II optimization and return the complete non-dominated Pareto-optimal
        portfolio candidate set along with investor-aligned recommendation metadata.
        """
        if pop_size < 2 or generations < 1:
            raise ValueError("pop_size must be >= 2 and generations must be >= 1.")
        if investment_amount <= 0:
            raise ValueError("investment_amount must be greater than 0.")

        target_symbols = symbols or ["RELIANCE.NS", "TCS.NS", "HDFCBANK.NS", "INFY.NS", "ICICIBANK.NS"]

        (
            valid_symbols,
            exp_returns,
            cov_matrix,
            liquidity_scores,
            correlation_matrix,
            asset_metrics,
        ) = self.prepare_data(target_symbols)

        effective_max_w, effective_max_vol = self._resolve_risk_defaults(
            n_assets=len(valid_symbols),
            risk_tolerance=risk_tolerance,
            min_weight=min_weight,
            max_weight=max_weight,
            max_volatility=max_volatility,
        )

        problem = PortfolioOptimizationProblem(
            expected_returns=exp_returns,
            cov_matrix=cov_matrix,
            liquidity_scores=liquidity_scores,
            min_weight=min_weight,
            max_weight=effective_max_w,
            max_volatility=effective_max_vol,
        )

        algorithm = NSGA2(pop_size=pop_size)

        res = minimize(
            problem,
            algorithm,
            termination=("n_gen", generations),
            seed=seed,
            verbose=False,
        )

        if res.X is None or len(res.X) == 0:
            raise RuntimeError("NSGA-II optimization failed to return valid candidate solutions.")

        raw_X = np.atleast_2d(res.X)
        pareto_portfolios: List[Dict[str, Any]] = []

        for idx in range(len(raw_X)):
            weights = _project_weights_to_simplex_bounds(raw_X[idx], min_weight, effective_max_w)

            exp_ret = float(np.dot(weights, exp_returns))
            real_ret = exp_ret - inflation_rate
            port_var = float(np.dot(weights.T, np.dot(cov_matrix, weights)))
            volatility = float(np.sqrt(max(port_var, 1e-8)))
            liquidity = float(np.dot(weights, liquidity_scores))
            sharpe = float((exp_ret - risk_free_rate) / max(volatility, 1e-4))

            # Round weights to 4 decimals and adjust largest weight so sum == 1.0000 exactly
            rounded = [round(float(w), 4) for w in weights]
            diff = round(1.0 - sum(rounded), 4)
            if abs(diff) > 0:
                max_i = int(np.argmax(rounded))
                rounded[max_i] = round(max(0.0, rounded[max_i] + diff), 4)

            weights_dict = {valid_symbols[i]: rounded[i] for i in range(len(valid_symbols))}
            amounts_dict = {
                valid_symbols[i]: round(rounded[i] * investment_amount, 2)
                for i in range(len(valid_symbols))
            }

            bounds_ok = all(
                min_weight - 1e-3 <= w <= effective_max_w + 1e-3 and w >= -1e-6
                for w in weights_dict.values()
            )
            sum_ok = abs(sum(weights_dict.values()) - 1.0) <= 1e-3
            vol_ok = effective_max_vol is None or volatility <= effective_max_vol + 1e-4

            pareto_portfolios.append(
                {
                    "portfolio_id": idx + 1,
                    "weights": weights_dict,
                    "allocated_amounts": amounts_dict,
                    "metrics": {
                        "expected_return": round(exp_ret, 6),
                        "real_return": round(real_ret, 6),
                        "volatility": round(volatility, 6),
                        "liquidity_score": round(liquidity, 6),
                        "sharpe_ratio": round(sharpe, 4),
                        "inflation_rate": round(inflation_rate, 4),
                    },
                    "objectives": {
                        "neg_expected_return": round(-exp_ret, 6),
                        "volatility": round(volatility, 6),
                        "neg_liquidity_score": round(-liquidity, 6),
                    },
                    "constraints_satisfied": bool(bounds_ok and sum_ok and vol_ok),
                }
            )

        pareto_portfolios = _filter_nondominated(pareto_portfolios)
        pareto_portfolios.sort(key=lambda p: p["metrics"]["sharpe_ratio"], reverse=True)
        for new_idx, port in enumerate(pareto_portfolios, start=1):
            port["portfolio_id"] = new_idx

        recommended_id = self._select_preferred_portfolio(
            pareto_portfolios,
            risk_tolerance=risk_tolerance,
            liquidity_preference=liquidity_preference,
        )

        return {
            "status": "success",
            "algorithm": "NSGA-II",
            "population_size": pop_size,
            "generations": generations,
            "seed": seed,
            "symbols": valid_symbols,
            "parameters": {
                "risk_tolerance": risk_tolerance,
                "investment_horizon": investment_horizon,
                "investment_amount": investment_amount,
                "liquidity_preference": liquidity_preference,
                "min_weight": min_weight,
                "max_weight": round(effective_max_w, 4),
                "max_volatility": effective_max_vol,
                "inflation_rate": inflation_rate,
                "risk_free_rate": risk_free_rate,
            },
            "num_solutions": len(pareto_portfolios),
            "recommended_portfolio_id": recommended_id,
            "pareto_portfolios": pareto_portfolios,
            "asset_metrics": asset_metrics,
            "correlation_matrix": correlation_matrix,
            "objectives_note": (
                "Optimizes 3 core objectives (expected return, volatility, liquidity) and computes "
                "inflation-adjusted real_return. Full tax-impact optimization requires investor tax-lot "
                "and holding-period data not yet present in the data model."
            ),
        }
