import datetime
from typing import Any, Dict, Optional
from sqlalchemy import JSON, DateTime, ForeignKey, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column
from app.db.base import Base


class WhatIfScenario(Base):
    """
    Persistence model for isolated What-If NSGA-II re-optimization scenarios.
    Linked to a parent PortfolioRecommendation without mutating it.
    """

    __tablename__ = "whatif_scenarios"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    parent_recommendation_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("portfolio_recommendations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    task_id: Mapped[Optional[str]] = mapped_column(String(100), nullable=True, index=True)
    scenario_name: Mapped[str] = mapped_column(String(120), nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="PENDING", nullable=False)

    original_parameters: Mapped[Optional[Dict[str, Any]]] = mapped_column(JSON, nullable=True)
    modified_parameters: Mapped[Optional[Dict[str, Any]]] = mapped_column(JSON, nullable=True)
    optimization_result: Mapped[Optional[Dict[str, Any]]] = mapped_column(JSON, nullable=True)
    selected_portfolio_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    error_message: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    def __repr__(self) -> str:
        return (
            f"<WhatIfScenario(id='{self.id}', parent='{self.parent_recommendation_id}', "
            f"name='{self.scenario_name}', status='{self.status}')>"
        )
