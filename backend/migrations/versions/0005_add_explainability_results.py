"""Add explainability_results table for Stage 8 SHAP & rule-based explanations

Revision ID: 0006_add_explainability_results
Revises: 0005_add_rec_parameters
Create Date: 2026-12-21 14:45:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "0006_add_explainability_results"
down_revision: Union[str, None] = "0005_add_rec_parameters"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Create explainability_results table."""
    op.create_table(
        "explainability_results",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("recommendation_id", sa.String(length=36), nullable=False),
        sa.Column("selected_portfolio_id", sa.String(length=50), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False, server_default="COMPLETED"),
        sa.Column("baseline_value", sa.Float(), nullable=True),
        sa.Column("evaluated_score", sa.Float(), nullable=True),
        sa.Column("feature_attributions", sa.JSON(), nullable=True),
        sa.Column("feature_values", sa.JSON(), nullable=True),
        sa.Column("feature_importance_ranking", sa.JSON(), nullable=True),
        sa.Column("positive_contributions", sa.JSON(), nullable=True),
        sa.Column("negative_contributions", sa.JSON(), nullable=True),
        sa.Column("background_metadata", sa.JSON(), nullable=True),
        sa.Column("technical_explanation", sa.Text(), nullable=True),
        sa.Column("investor_explanation", sa.Text(), nullable=True),
        sa.Column("explainer_version", sa.String(length=50), nullable=False, server_default="shap-kernel-v1.0"),
        sa.Column("error_message", sa.Text(), nullable=True),
        sa.Column(
            "generated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["recommendation_id"],
            ["portfolio_recommendations.id"],
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "recommendation_id",
            "selected_portfolio_id",
            name="uq_explainability_rec_portfolio",
        ),
    )
    op.create_index(
        op.f("ix_explainability_results_recommendation_id"),
        "explainability_results",
        ["recommendation_id"],
        unique=False,
    )


def downgrade() -> None:
    """Drop explainability_results table."""
    op.drop_index(
        op.f("ix_explainability_results_recommendation_id"),
        table_name="explainability_results",
    )
    op.drop_table("explainability_results")
