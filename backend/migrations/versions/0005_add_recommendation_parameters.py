"""Add parameters JSON column to portfolio_recommendations

Revision ID: 0005_add_rec_parameters
Revises: 0004_add_asset_class_and_ema50
Create Date: 2026-12-21 14:30:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "0005_add_rec_parameters"
down_revision: Union[str, None] = "0004_add_asset_class_and_ema50"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Add parameters column to portfolio_recommendations."""
    op.add_column(
        "portfolio_recommendations",
        sa.Column("parameters", sa.JSON(), nullable=True),
    )


def downgrade() -> None:
    """Remove parameters column from portfolio_recommendations."""
    op.drop_column("portfolio_recommendations", "parameters")
