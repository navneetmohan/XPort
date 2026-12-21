import datetime
from typing import Any, Dict, List, Optional
from sqlalchemy import JSON, Date, DateTime, Float, ForeignKey, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column
from app.db.base import Base


class BacktestResult(Base):
    """
    Persistence model for historical portfolio backtesting runs.
    """

    __tablename__ = "backtest_results"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    recommendation_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("portfolio_recommendations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    selected_portfolio_id: Mapped[str] = mapped_column(String(50), nullable=False)
    task_id: Mapped[Optional[str]] = mapped_column(String(100), nullable=True, index=True)
    status: Mapped[str] = mapped_column(String(20), default="PENDING", nullable=False)

    start_date: Mapped[datetime.date] = mapped_column(Date, nullable=False)
    end_date: Mapped[datetime.date] = mapped_column(Date, nullable=False)
    initial_investment: Mapped[float] = mapped_column(Float, nullable=False)
    final_portfolio_value: Mapped[Optional[float]] = mapped_column(Float, nullable=True)

    total_return: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    cagr: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    annualized_volatility: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    sharpe_ratio: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    sortino_ratio: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    max_drawdown: Mapped[Optional[float]] = mapped_column(Float, nullable=True)

    benchmark_symbol: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    benchmark_metrics: Mapped[Optional[Dict[str, Any]]] = mapped_column(JSON, nullable=True)

    transaction_cost: Mapped[float] = mapped_column(Float, default=0.001, nullable=False)
    rebalancing_frequency: Mapped[str] = mapped_column(String(30), default="none", nullable=False)
    evaluation_mode: Mapped[str] = mapped_column(String(50), default="historical_in_sample", nullable=False)

    additional_metrics: Mapped[Optional[Dict[str, Any]]] = mapped_column(JSON, nullable=True)
    portfolio_value_history: Mapped[Optional[List[Dict[str, Any]]]] = mapped_column(JSON, nullable=True)
    daily_returns: Mapped[Optional[List[Dict[str, Any]]]] = mapped_column(JSON, nullable=True)
    error_message: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    def __repr__(self) -> str:
        return (
            f"<BacktestResult(id='{self.id}', recommendation_id='{self.recommendation_id}', "
            f"status='{self.status}')>"
        )
