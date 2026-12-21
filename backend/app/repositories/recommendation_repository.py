import logging
import uuid
from typing import Any, Dict, Optional
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from app.models.portfolio_recommendation import PortfolioRecommendation

logger = logging.getLogger(__name__)


class RecommendationRepository:
    """
    Data Access Layer for PortfolioRecommendation records.
    """

    def __init__(self, db: Session):
        self.db = db

    def create_recommendation(
        self,
        symbols: Dict[str, Any],
        task_id: Optional[str] = None,
        recommendation_id: Optional[str] = None,
        parameters: Optional[Dict[str, Any]] = None,
    ) -> PortfolioRecommendation:
        """Create a new portfolio recommendation record in PENDING status."""
        rec_id = recommendation_id or str(uuid.uuid4())
        rec = PortfolioRecommendation(
            id=rec_id,
            task_id=task_id,
            status="PENDING",
            symbols=symbols,
            parameters=parameters,
            result_data=None,
        )
        try:
            self.db.add(rec)
            self.db.commit()
            self.db.refresh(rec)
            return rec
        except Exception:
            self.db.rollback()
            raise

    def get_or_create_recommendation(
        self,
        symbols: Dict[str, Any],
        task_id: Optional[str] = None,
        recommendation_id: Optional[str] = None,
        parameters: Optional[Dict[str, Any]] = None,
    ) -> PortfolioRecommendation:
        """Retrieve an existing recommendation by ID or create one safely."""
        if recommendation_id:
            existing = self.get_by_id_or_task_id(recommendation_id)
            if existing is not None:
                return existing
        try:
            return self.create_recommendation(
                symbols=symbols,
                task_id=task_id,
                recommendation_id=recommendation_id,
                parameters=parameters,
            )
        except IntegrityError:
            self.db.rollback()
            if recommendation_id:
                existing = self.get_by_id_or_task_id(recommendation_id)
                if existing is not None:
                    return existing
            raise

    def set_task_id(self, recommendation_id: str, task_id: str) -> Optional[PortfolioRecommendation]:
        """Attach a task_id to an existing recommendation if not already set."""
        rec = self.db.scalar(
            select(PortfolioRecommendation).where(PortfolioRecommendation.id == recommendation_id)
        )
        if rec and not rec.task_id:
            try:
                rec.task_id = task_id
                self.db.commit()
                self.db.refresh(rec)
            except Exception:
                self.db.rollback()
                raise
        return rec

    def update_recommendation(
        self,
        recommendation_id: str,
        status: str,
        result_data: Optional[Dict[str, Any]] = None,
        task_id: Optional[str] = None,
    ) -> Optional[PortfolioRecommendation]:
        """Update status, optional task_id, and result_data for a recommendation."""
        rec = self.db.scalar(
            select(PortfolioRecommendation).where(PortfolioRecommendation.id == recommendation_id)
        )
        if rec:
            try:
                rec.status = status
                if task_id and not rec.task_id:
                    rec.task_id = task_id
                if result_data is not None:
                    rec.result_data = result_data
                self.db.commit()
                self.db.refresh(rec)
            except Exception:
                self.db.rollback()
                raise
        return rec

    def get_by_id_or_task_id(self, identifier: str) -> Optional[PortfolioRecommendation]:
        """Query recommendation by recommendation ID or Celery task_id."""
        return self.db.scalar(
            select(PortfolioRecommendation).where(
                (PortfolioRecommendation.id == identifier)
                | (PortfolioRecommendation.task_id == identifier)
            )
        )
