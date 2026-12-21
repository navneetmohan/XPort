import logging
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy.orm import Session

from app.models.portfolio_recommendation import PortfolioRecommendation
from app.models.whatif_scenario import WhatIfScenario
from app.repositories.recommendation_repository import RecommendationRepository
from app.repositories.whatif_repository import WhatIfRepository
from app.schemas.recommendations import RecommendationRequest
from app.services.portfolio_optimizer import PortfolioOptimizer

logger = logging.getLogger(__name__)

SUPPORTED_WHATIF_KEYS = {
    "pop_size",
    "generations",
    "risk_tolerance",
    "investment_horizon",
    "investment_amount",
    "liquidity_preference",
    "min_weight",
    "max_weight",
    "max_volatility",
    "inflation_rate",
    "risk_free_rate",
    "seed",
}


class WhatIfError(Exception):
    """Base exception for What-If simulation errors."""


class WhatIfNotFoundError(WhatIfError):
    """Raised when parent recommendation or scenario is not found."""


class WhatIfConflictError(WhatIfError):
    """Raised when parent recommendation is not completed."""


class WhatIfValidationError(WhatIfError):
    """Raised when modified scenario parameters fail validation."""


class WhatIfService:
    """
    What-If Scenario Simulation Service.

    Allows investors to modify optimization parameters and constraints,
    re-run NSGA-II portfolio optimization independently, and compare
    scenario allocations/metrics against the original recommendation
    without mutating the parent recommendation.
    """

    def __init__(self, db: Session):
        self.db = db
        self.rec_repo = RecommendationRepository(db)
        self.whatif_repo = WhatIfRepository(db)

    @staticmethod
    def extract_original_parameters(rec: PortfolioRecommendation) -> Dict[str, Any]:
        raw_params = dict(rec.parameters or (rec.result_data or {}).get("parameters") or {})
        defaults = RecommendationRequest().model_dump()
        merged = {k: raw_params.get(k, defaults.get(k)) for k in SUPPORTED_WHATIF_KEYS}
        return merged

    @staticmethod
    def validate_modified_parameters(
        symbols: List[str],
        original_params: Dict[str, Any],
        overrides: Dict[str, Any],
    ) -> Dict[str, Any]:
        unknown_keys = set(overrides.keys()) - SUPPORTED_WHATIF_KEYS
        if unknown_keys:
            raise WhatIfValidationError(
                f"Unsupported What-If parameters: {sorted(unknown_keys)}."
            )

        candidate_params = dict(original_params)
        for k, v in overrides.items():
            candidate_params[k] = v

        try:
            validated = RecommendationRequest(symbols=symbols, **candidate_params)
        except Exception as exc:
            raise WhatIfValidationError(str(exc)) from exc

        dumped = validated.model_dump()
        return {k: dumped[k] for k in SUPPORTED_WHATIF_KEYS}

    @staticmethod
    def build_comparison(
        parent_rec: PortfolioRecommendation,
        scenario: WhatIfScenario,
    ) -> Optional[Dict[str, Any]]:
        if scenario.status != "COMPLETED" or not scenario.optimization_result:
            return None
        parent_res = parent_rec.result_data or {}
        parent_candidates = parent_res.get("pareto_portfolios") or []
        scen_res = scenario.optimization_result
        scen_candidates = scen_res.get("pareto_portfolios") or []

        if not parent_candidates or not scen_candidates:
            return None

        orig_pid = parent_res.get("recommended_portfolio_id") or parent_candidates[0].get("portfolio_id")
        orig_port = next(
            (c for c in parent_candidates if str(c.get("portfolio_id")) == str(orig_pid)),
            parent_candidates[0],
        )

        scen_pid = scenario.selected_portfolio_id or scen_res.get("recommended_portfolio_id") or scen_candidates[0].get("portfolio_id")
        scen_port = next(
            (c for c in scen_candidates if str(c.get("portfolio_id")) == str(scen_pid)),
            scen_candidates[0],
        )

        orig_m = orig_port.get("metrics") or {}
        scen_m = scen_port.get("metrics") or {}

        metric_diffs: Dict[str, Dict[str, Optional[float]]] = {}
        for key in ("expected_return", "real_return", "volatility", "sharpe_ratio", "liquidity_score"):
            o_val = float(orig_m.get(key, 0.0))
            s_val = float(scen_m.get(key, 0.0))
            abs_diff = round(s_val - o_val, 6)
            pct_diff = round(((s_val - o_val) / abs(o_val)) * 100.0, 2) if abs(o_val) > 1e-9 else None
            metric_diffs[key] = {
                "original": round(o_val, 6),
                "scenario": round(s_val, 6),
                "absolute_diff": abs_diff,
                "percent_diff": pct_diff,
            }

        orig_w = orig_port.get("weights") or {}
        scen_w = scen_port.get("weights") or {}
        all_syms = sorted(set(orig_w.keys()) | set(scen_w.keys()))
        allocation_diffs = [
            {
                "symbol": sym,
                "original_weight": round(float(orig_w.get(sym, 0.0)), 4),
                "scenario_weight": round(float(scen_w.get(sym, 0.0)), 4),
                "weight_diff": round(float(scen_w.get(sym, 0.0)) - float(orig_w.get(sym, 0.0)), 4),
            }
            for sym in all_syms
        ]

        return {
            "original_portfolio_id": orig_port.get("portfolio_id"),
            "scenario_portfolio_id": scen_port.get("portfolio_id"),
            "original_pareto_count": len(parent_candidates),
            "scenario_pareto_count": len(scen_candidates),
            "metric_diffs": metric_diffs,
            "allocation_diffs": allocation_diffs,
            "tradeoff_note": (
                "Changes in expected return, volatility, and liquidity reflect multi-objective "
                "Pareto trade-offs under the modified constraints; higher expected return often "
                "accompanies higher volatility or lower liquidity."
            ),
        }

    def create_validated_scenario(
        self,
        recommendation_id: str,
        scenario_name: str,
        modified_parameters: Dict[str, Any],
        task_id: Optional[str] = None,
    ) -> Tuple[WhatIfScenario, PortfolioRecommendation]:
        rec = self.rec_repo.get_by_id_or_task_id(recommendation_id)
        if not rec:
            raise WhatIfNotFoundError(f"Recommendation '{recommendation_id}' not found.")
        if rec.status != "COMPLETED" or not rec.result_data:
            raise WhatIfConflictError(
                f"Recommendation '{rec.id}' is currently '{rec.status}' and cannot be used for What-If simulation."
            )

        clean_name = (scenario_name or "").strip()
        if not clean_name:
            raise WhatIfValidationError("scenario_name must not be empty.")

        symbols = (rec.symbols or {}).get("symbols") or (rec.result_data or {}).get("symbols") or []
        if len(symbols) < 2:
            raise WhatIfValidationError("Parent recommendation does not have at least 2 symbols.")

        original_params = self.extract_original_parameters(rec)
        validated_modified = self.validate_modified_parameters(
            symbols=symbols,
            original_params=original_params,
            overrides=modified_parameters,
        )

        scenario = self.whatif_repo.create_scenario(
            parent_recommendation_id=rec.id,
            scenario_name=clean_name,
            original_parameters=original_params,
            modified_parameters=validated_modified,
            task_id=task_id,
        )
        return scenario, rec

    def execute_scenario(self, scenario_id: str) -> WhatIfScenario:
        scenario = self.whatif_repo.get_by_id(scenario_id)
        if not scenario:
            raise WhatIfNotFoundError(f"What-If scenario '{scenario_id}' not found.")

        self.whatif_repo.update_scenario(scenario.id, status="RUNNING")

        try:
            parent_rec = self.rec_repo.get_by_id_or_task_id(scenario.parent_recommendation_id)
            if not parent_rec or parent_rec.status != "COMPLETED":
                raise WhatIfConflictError("Parent recommendation is missing or not completed.")

            symbols = (
                (parent_rec.symbols or {}).get("symbols")
                or (parent_rec.result_data or {}).get("symbols")
                or []
            )
            params = scenario.modified_parameters or {}

            optimizer = PortfolioOptimizer(self.db)
            opt_result = optimizer.optimize(
                symbols=symbols,
                pop_size=int(params.get("pop_size", 50)),
                generations=int(params.get("generations", 50)),
                risk_free_rate=float(params.get("risk_free_rate", 0.05)),
                risk_tolerance=str(params.get("risk_tolerance", "Moderate")),
                investment_horizon=int(params.get("investment_horizon", 5)),
                investment_amount=float(params.get("investment_amount", 100000.0)),
                liquidity_preference=str(params.get("liquidity_preference", "Medium")),
                min_weight=float(params.get("min_weight", 0.0)),
                max_weight=params.get("max_weight"),
                max_volatility=params.get("max_volatility"),
                inflation_rate=float(params.get("inflation_rate", 0.06)),
                seed=int(params.get("seed", 42)),
            )

            selected_pid = opt_result.get("recommended_portfolio_id")
            updated = self.whatif_repo.update_scenario(
                scenario.id,
                status="COMPLETED",
                optimization_result=opt_result,
                selected_portfolio_id=selected_pid,
            )
            return updated  # type: ignore[return-value]

        except Exception as exc:
            logger.error(f"What-If scenario {scenario.id} failed: {exc}", exc_info=True)
            self.whatif_repo.update_scenario(
                scenario.id,
                status="FAILED",
                error_message=str(exc),
            )
            raise
