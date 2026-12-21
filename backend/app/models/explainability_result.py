import datetime
from typing import Any, Dict, List, Optional
from sqlalchemy import JSON, DateTime, Float, ForeignKey, String, Text, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column
from app.db.base import Base


class ExplainabilityResult(Base):
    """
    Persistence model for storing SHAP feature attributions and rule-based
    explanations for a selected portfolio recommendation candidate.
    """

    __tablename__ = "explainability_results"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    recommendation_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("portfolio_recommendations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    selected_portfolio_id: Mapped[str] = mapped_column(String(50), nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="COMPLETED", nullable=False)

    baseline_value: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    evaluated_score: Mapped[Optional[float]] = mapped_column(Float, nullable=True)

    feature_attributions: Mapped[Optional[List[Dict[str, Any]]]] = mapped_column(JSON, nullable=True)
    feature_values: Mapped[Optional[Dict[str, Any]]] = mapped_column(JSON, nullable=True)
    feature_importance_ranking: Mapped[Optional[List[Dict[str, Any]]]] = mapped_column(JSON, nullable=True)
    positive_contributions: Mapped[Optional[List[Dict[str, Any]]]] = mapped_column(JSON, nullable=True)
    negative_contributions: Mapped[Optional[List[Dict[str, Any]]]] = mapped_column(JSON, nullable=True)
    background_metadata: Mapped[Optional[Dict[str, Any]]] = mapped_column(JSON, nullable=True)

    technical_explanation: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    investor_explanation: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    explainer_version: Mapped[str] = mapped_column(String(50), default="shap-kernel-v1.0", nullable=False)
    error_message: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    generated_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    __table_args__ = (
        UniqueConstraint(
            "recommendation_id",
            "selected_portfolio_id",
            name="uq_explainability_rec_portfolio",
        ),
    )

    def __repr__(self) -> str:
        return (
            f"<ExplainabilityResult(id='{self.id}', recommendation_id='{self.recommendation_id}', "
            f"selected_portfolio_id='{self.selected_portfolio_id}', status='{self.status}')>"
        )
