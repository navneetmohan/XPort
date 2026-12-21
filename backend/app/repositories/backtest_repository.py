import datetime
import uuid
from typing import Any, Dict, List, Optional
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.models.backtest_result import BacktestResult


class BacktestRepository:
    """Data Access Layer for BacktestResult records."""

    def __init__(self, db: Session):
        self.db = db

    def create_backtest(
        self,
        recommendation_id: str,
        selected_portfolio_id: str,
        start_date: datetime.date,
        end_date: datetime.date,
        initial_investment: float,
        transaction_cost: float,
        rebalancing_frequency: str,
        benchmark_symbol: Optional[str] = None,
        task_id: Optional[str] = None,
        backtest_id: Optional[str] = None,
    ) -> BacktestResult:
        rec = BacktestResult(
            id=backtest_id or str(uuid.uuid4()),
            recommendation_id=recommendation_id,
            selected_portfolio_id=str(selected_portfolio_id),
            task_id=task_id,
            status="PENDING",
            start_date=start_date,
            end_date=end_date,
            initial_investment=initial_investment,
            transaction_cost=transaction_cost,
            rebalancing_frequency=rebalancing_frequency,
            benchmark_symbol=benchmark_symbol,
        )
        self.db.add(rec)
        self.db.commit()
        self.db.refresh(rec)
        return rec

    def get_by_id(self, backtest_id: str) -> Optional[BacktestResult]:
        return self.db.scalar(
            select(BacktestResult).where(BacktestResult.id == backtest_id)
        )

    def get_for_recommendation(
        self, recommendation_id: str, backtest_id: str
    ) -> Optional[BacktestResult]:
        return self.db.scalar(
            select(BacktestResult).where(
                BacktestResult.id == backtest_id,
                BacktestResult.recommendation_id == recommendation_id,
            )
        )

    def list_by_recommendation(self, recommendation_id: str) -> List[BacktestResult]:
        stmt = (
            select(BacktestResult)
            .where(BacktestResult.recommendation_id == recommendation_id)
            .order_by(BacktestResult.created_at.desc())
        )
        return list(self.db.scalars(stmt).all())

    def update_backtest(
        self,
        backtest_id: str,
        status: str,
        fields: Optional[Dict[str, Any]] = None,
        error_message: Optional[str] = None,
    ) -> Optional[BacktestResult]:
        rec = self.get_by_id(backtest_id)
        if not rec:
            return None
        rec.status = status
        rec.error_message = error_message
        if fields:
            for key, val in fields.items():
                if hasattr(rec, key):
                    setattr(rec, key, val)
        self.db.commit()
        self.db.refresh(rec)
        return rec

    def set_task_id(self, backtest_id: str, task_id: str) -> Optional[BacktestResult]:
        rec = self.get_by_id(backtest_id)
        if not rec:
            return None
        rec.task_id = task_id
        self.db.commit()
        self.db.refresh(rec)
        return rec
