import logging
from typing import Any, Dict, List, Optional
from sqlalchemy.orm import Session
from app.models.explainability_result import ExplainabilityResult
from app.models.portfolio_recommendation import PortfolioRecommendation
from app.repositories.engineered_features_repository import EngineeredFeaturesRepository
from app.repositories.explainability_repository import ExplainabilityRepository
from app.repositories.recommendation_repository import RecommendationRepository
from app.services.rule_based_explainer import RuleBasedExplainer
from app.services.shap_explainer import (
    EXPLAINER_VERSION,
    ExplainabilityError,
    InsufficientExplainabilityDataError,
    ShapExplainer,
)

logger = logging.getLogger(__name__)


class RecommendationNotFoundError(ExplainabilityError):
    """Raised when the target recommendation does not exist."""


class RecommendationNotReadyError(ExplainabilityError):
    """Raised when the target recommendation has not completed optimization."""


class PortfolioCandidateNotFoundError(ExplainabilityError):
    """Raised when the requested Pareto portfolio candidate does not exist."""


class ExplainabilityService:
    """
    Orchestrates SHAP feature attribution and rule-based explanation generation
    for persisted NSGA-II portfolio recommendations.
    """

    def __init__(self, db: Session):
        self.db = db
        self.rec_repo = RecommendationRepository(db)
        self.fe_repo = EngineeredFeaturesRepository(db)
        self.exp_repo = ExplainabilityRepository(db)
        self.shap_explainer = ShapExplainer()
        self.rule_explainer = RuleBasedExplainer()

    @staticmethod
    def _resolve_portfolio_candidate(
        rec: PortfolioRecommendation,
        portfolio_id: Optional[int] = None,
    ) -> Dict[str, Any]:
        result_data = rec.result_data or {}
        candidates: List[Dict[str, Any]] = result_data.get("pareto_portfolios") or []
        if not candidates:
            raise PortfolioCandidateNotFoundError(
                f"Recommendation '{rec.id}' does not contain any Pareto portfolio candidates."
            )

        target_id = portfolio_id
        if target_id is None:
            target_id = result_data.get("recommended_portfolio_id")
        if target_id is None:
            target_id = candidates[0].get("portfolio_id")

        for cand in candidates:
            if str(cand.get("portfolio_id")) == str(target_id):
                return cand

        raise PortfolioCandidateNotFoundError(
            f"Portfolio candidate '{target_id}' not found in recommendation '{rec.id}'."
        )

    @staticmethod
    def _format_response(
        record: ExplainabilityResult,
        candidate: Dict[str, Any],
    ) -> Dict[str, Any]:
        return {
            "explanation_id": record.id,
            "recommendation_id": record.recommendation_id,
            "selected_portfolio_id": str(record.selected_portfolio_id),
            "status": record.status,
            "baseline_value": record.baseline_value,
            "evaluated_score": record.evaluated_score,
            "feature_values": record.feature_values or {},
            "feature_attributions": record.feature_attributions or [],
            "feature_importance_ranking": record.feature_importance_ranking or [],
            "positive_contributions": record.positive_contributions or [],
            "negative_contributions": record.negative_contributions or [],
            "background_metadata": record.background_metadata or {},
            "technical_explanation": record.technical_explanation or "",
            "investor_explanation": record.investor_explanation or "",
            "explainer_version": record.explainer_version,
            "selected_portfolio": {
                "portfolio_id": candidate.get("portfolio_id"),
                "weights": candidate.get("weights", {}),
                "metrics": candidate.get("metrics", {}),
            },
            "generated_at": record.generated_at.isoformat() if record.generated_at else None,
        }

    def get_or_generate_explanation(
        self,
        recommendation_id: str,
        portfolio_id: Optional[int] = None,
        force_recompute: bool = False,
    ) -> Dict[str, Any]:
        """
        Return persisted SHAP + rule-based explanation if available, otherwise
        compute, persist, and return it. Raises domain errors on missing data
        without fabricating explanations.
        """
        rec = self.rec_repo.get_by_id_or_task_id(recommendation_id)
        if not rec:
            raise RecommendationNotFoundError(
                f"Recommendation '{recommendation_id}' was not found."
            )

        if rec.status != "COMPLETED" or not rec.result_data:
            raise RecommendationNotReadyError(
                f"Recommendation '{rec.id}' is currently '{rec.status}' and cannot be explained yet."
            )

        candidate = self._resolve_portfolio_candidate(rec, portfolio_id=portfolio_id)
        selected_pid = str(candidate["portfolio_id"])

        if not force_recompute:
            existing = self.exp_repo.get_by_recommendation_and_portfolio(rec.id, selected_pid)
            if existing and existing.status == "COMPLETED":
                return self._format_response(existing, candidate)

        weights: Dict[str, float] = candidate.get("weights") or {}
        active_symbols = [sym.strip().upper() for sym, w in weights.items() if float(w) > 1e-6]
        features_by_symbol = {
            sym: self.fe_repo.get_features(symbol=sym, limit=5000)
            for sym in active_symbols
        }

        params = rec.parameters or (rec.result_data or {}).get("parameters") or {}
        metrics = candidate.get("metrics") or {}
        risk_tolerance = params.get("risk_tolerance", "Moderate")
        risk_free_rate = float(params.get("risk_free_rate", 0.05))
        liquidity_score = float(metrics.get("liquidity_score", 0.5))
        seed = int(params.get("seed", 42))

        try:
            shap_result = self.shap_explainer.explain(
                features_by_symbol=features_by_symbol,
                weights=weights,
                risk_tolerance=risk_tolerance,
                liquidity_score=liquidity_score,
                risk_free_rate=risk_free_rate,
                seed=seed,
            )

            portfolio_context = {
                "risk_tolerance": risk_tolerance,
                "expected_return": metrics.get("expected_return"),
                "volatility": metrics.get("volatility"),
                "liquidity_score": metrics.get("liquidity_score"),
                "sharpe_ratio": metrics.get("sharpe_ratio"),
            }
            nl_explanations = self.rule_explainer.generate(
                feature_attributions=shap_result["feature_attributions"],
                baseline_value=shap_result["baseline_value"],
                evaluated_score=shap_result["evaluated_score"],
                portfolio_context=portfolio_context,
            )

            saved = self.exp_repo.upsert_result(
                recommendation_id=rec.id,
                selected_portfolio_id=selected_pid,
                status="COMPLETED",
                explainer_version=shap_result["explainer_version"],
                baseline_value=shap_result["baseline_value"],
                evaluated_score=shap_result["evaluated_score"],
                feature_attributions=shap_result["feature_attributions"],
                feature_values=shap_result["feature_values"],
                feature_importance_ranking=shap_result["feature_importance_ranking"],
                positive_contributions=shap_result["positive_contributions"],
                negative_contributions=shap_result["negative_contributions"],
                background_metadata=shap_result["background_metadata"],
                technical_explanation=nl_explanations["technical_explanation"],
                investor_explanation=nl_explanations["investor_explanation"],
                error_message=None,
            )
            return self._format_response(saved, candidate)

        except InsufficientExplainabilityDataError as exc:
            logger.warning(f"Insufficient data for SHAP explanation of {rec.id}: {exc}")
            self.exp_repo.upsert_result(
                recommendation_id=rec.id,
                selected_portfolio_id=selected_pid,
                status="FAILED",
                explainer_version=EXPLAINER_VERSION,
                error_message=str(exc),
            )
            raise
        except Exception as exc:
            logger.error(f"Unexpected error generating explanation for {rec.id}: {exc}", exc_info=True)
            self.exp_repo.upsert_result(
                recommendation_id=rec.id,
                selected_portfolio_id=selected_pid,
                status="FAILED",
                explainer_version=EXPLAINER_VERSION,
                error_message=str(exc),
            )
            raise ExplainabilityError(f"Failed to generate SHAP explanation: {exc}") from exc
