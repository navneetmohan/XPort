import uuid
from typing import Any, Dict, List, Optional
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.models.whatif_scenario import WhatIfScenario


class WhatIfRepository:
    """Data Access Layer for WhatIfScenario records."""

    def __init__(self, db: Session):
        self.db = db

    def create_scenario(
        self,
        parent_recommendation_id: str,
        scenario_name: str,
        original_parameters: Dict[str, Any],
        modified_parameters: Dict[str, Any],
        task_id: Optional[str] = None,
        scenario_id: Optional[str] = None,
    ) -> WhatIfScenario:
        rec = WhatIfScenario(
            id=scenario_id or str(uuid.uuid4()),
            parent_recommendation_id=parent_recommendation_id,
            task_id=task_id,
            scenario_name=scenario_name,
            status="PENDING",
            original_parameters=original_parameters,
            modified_parameters=modified_parameters,
        )
        self.db.add(rec)
        self.db.commit()
        self.db.refresh(rec)
        return rec

    def get_by_id(self, scenario_id: str) -> Optional[WhatIfScenario]:
        return self.db.scalar(
            select(WhatIfScenario).where(WhatIfScenario.id == scenario_id)
        )

    def get_for_recommendation(
        self, recommendation_id: str, scenario_id: str
    ) -> Optional[WhatIfScenario]:
        return self.db.scalar(
            select(WhatIfScenario).where(
                WhatIfScenario.id == scenario_id,
                WhatIfScenario.parent_recommendation_id == recommendation_id,
            )
        )

    def list_by_recommendation(self, recommendation_id: str) -> List[WhatIfScenario]:
        stmt = (
            select(WhatIfScenario)
            .where(WhatIfScenario.parent_recommendation_id == recommendation_id)
            .order_by(WhatIfScenario.created_at.desc())
        )
        return list(self.db.scalars(stmt).all())

    def update_scenario(
        self,
        scenario_id: str,
        status: str,
        optimization_result: Optional[Dict[str, Any]] = None,
        selected_portfolio_id: Optional[int] = None,
        error_message: Optional[str] = None,
    ) -> Optional[WhatIfScenario]:
        rec = self.get_by_id(scenario_id)
        if not rec:
            return None
        rec.status = status
        rec.error_message = error_message
        if optimization_result is not None:
            rec.optimization_result = optimization_result
        if selected_portfolio_id is not None:
            rec.selected_portfolio_id = selected_portfolio_id
        self.db.commit()
        self.db.refresh(rec)
        return rec

    def delete_for_recommendation(self, recommendation_id: str, scenario_id: str) -> bool:
        rec = self.get_for_recommendation(recommendation_id, scenario_id)
        if not rec:
            return False
        self.db.delete(rec)
        self.db.commit()
        return True
