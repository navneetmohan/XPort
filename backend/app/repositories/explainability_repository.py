import datetime
import uuid
from typing import Any, Dict, List, Optional
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.models.explainability_result import ExplainabilityResult


class ExplainabilityRepository:
    """
    Data Access Layer for ExplainabilityResult records.
    Maintains uniqueness per (recommendation_id, selected_portfolio_id).
    """

    def __init__(self, db: Session):
        self.db = db

    def get_by_recommendation_and_portfolio(
        self,
        recommendation_id: str,
        selected_portfolio_id: str,
    ) -> Optional[ExplainabilityResult]:
        return self.db.scalar(
            select(ExplainabilityResult).where(
                ExplainabilityResult.recommendation_id == recommendation_id,
                ExplainabilityResult.selected_portfolio_id == str(selected_portfolio_id),
            )
        )

    def upsert_result(
        self,
        recommendation_id: str,
        selected_portfolio_id: str,
        status: str,
        explainer_version: str = "shap-kernel-v1.0",
        baseline_value: Optional[float] = None,
        evaluated_score: Optional[float] = None,
        feature_attributions: Optional[List[Dict[str, Any]]] = None,
        feature_values: Optional[Dict[str, Any]] = None,
        feature_importance_ranking: Optional[List[Dict[str, Any]]] = None,
        positive_contributions: Optional[List[Dict[str, Any]]] = None,
        negative_contributions: Optional[List[Dict[str, Any]]] = None,
        background_metadata: Optional[Dict[str, Any]] = None,
        technical_explanation: Optional[str] = None,
        investor_explanation: Optional[str] = None,
        error_message: Optional[str] = None,
    ) -> ExplainabilityResult:
        portfolio_key = str(selected_portfolio_id)
        existing = self.get_by_recommendation_and_portfolio(recommendation_id, portfolio_key)

        if existing:
            existing.status = status
            existing.explainer_version = explainer_version
            existing.baseline_value = baseline_value
            existing.evaluated_score = evaluated_score
            existing.feature_attributions = feature_attributions
            existing.feature_values = feature_values
            existing.feature_importance_ranking = feature_importance_ranking
            existing.positive_contributions = positive_contributions
            existing.negative_contributions = negative_contributions
            existing.background_metadata = background_metadata
            existing.technical_explanation = technical_explanation
            existing.investor_explanation = investor_explanation
            existing.error_message = error_message
            existing.generated_at = datetime.datetime.now(datetime.timezone.utc)
            self.db.commit()
            self.db.refresh(existing)
            return existing

        record = ExplainabilityResult(
            id=str(uuid.uuid4()),
            recommendation_id=recommendation_id,
            selected_portfolio_id=portfolio_key,
            status=status,
            explainer_version=explainer_version,
            baseline_value=baseline_value,
            evaluated_score=evaluated_score,
            feature_attributions=feature_attributions,
            feature_values=feature_values,
            feature_importance_ranking=feature_importance_ranking,
            positive_contributions=positive_contributions,
            negative_contributions=negative_contributions,
            background_metadata=background_metadata,
            technical_explanation=technical_explanation,
            investor_explanation=investor_explanation,
            error_message=error_message,
            generated_at=datetime.datetime.now(datetime.timezone.utc),
        )
        self.db.add(record)
        self.db.commit()
        self.db.refresh(record)
        return record
