"""Add backtest_results and whatif_scenarios tables for Stage 9

Revision ID: 0007_add_backtest_whatif
Revises: 0006_add_explainability_results
Create Date: 2026-12-21 15:00:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "0007_add_backtest_whatif"
down_revision: Union[str, None] = "0006_add_explainability_results"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Create backtest_results and whatif_scenarios tables."""
    op.create_table(
        "backtest_results",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("recommendation_id", sa.String(length=36), nullable=False),
        sa.Column("selected_portfolio_id", sa.String(length=50), nullable=False),
        sa.Column("task_id", sa.String(length=100), nullable=True),
        sa.Column("status", sa.String(length=20), nullable=False, server_default="PENDING"),
        sa.Column("start_date", sa.Date(), nullable=False),
        sa.Column("end_date", sa.Date(), nullable=False),
        sa.Column("initial_investment", sa.Float(), nullable=False),
        sa.Column("final_portfolio_value", sa.Float(), nullable=True),
        sa.Column("total_return", sa.Float(), nullable=True),
        sa.Column("cagr", sa.Float(), nullable=True),
        sa.Column("annualized_volatility", sa.Float(), nullable=True),
        sa.Column("sharpe_ratio", sa.Float(), nullable=True),
        sa.Column("sortino_ratio", sa.Float(), nullable=True),
        sa.Column("max_drawdown", sa.Float(), nullable=True),
        sa.Column("benchmark_symbol", sa.String(length=50), nullable=True),
        sa.Column("benchmark_metrics", sa.JSON(), nullable=True),
        sa.Column("transaction_cost", sa.Float(), nullable=False, server_default="0.001"),
        sa.Column("rebalancing_frequency", sa.String(length=30), nullable=False, server_default="none"),
        sa.Column("evaluation_mode", sa.String(length=50), nullable=False, server_default="historical_in_sample"),
        sa.Column("additional_metrics", sa.JSON(), nullable=True),
        sa.Column("portfolio_value_history", sa.JSON(), nullable=True),
        sa.Column("daily_returns", sa.JSON(), nullable=True),
        sa.Column("error_message", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["recommendation_id"], ["portfolio_recommendations.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_backtest_results_recommendation_id"), "backtest_results", ["recommendation_id"], unique=False)
    op.create_index(op.f("ix_backtest_results_task_id"), "backtest_results", ["task_id"], unique=False)

    op.create_table(
        "whatif_scenarios",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("parent_recommendation_id", sa.String(length=36), nullable=False),
        sa.Column("task_id", sa.String(length=100), nullable=True),
        sa.Column("scenario_name", sa.String(length=120), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False, server_default="PENDING"),
        sa.Column("original_parameters", sa.JSON(), nullable=True),
        sa.Column("modified_parameters", sa.JSON(), nullable=True),
        sa.Column("optimization_result", sa.JSON(), nullable=True),
        sa.Column("selected_portfolio_id", sa.Integer(), nullable=True),
        sa.Column("error_message", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["parent_recommendation_id"], ["portfolio_recommendations.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_whatif_scenarios_parent_recommendation_id"), "whatif_scenarios", ["parent_recommendation_id"], unique=False)
    op.create_index(op.f("ix_whatif_scenarios_task_id"), "whatif_scenarios", ["task_id"], unique=False)


def downgrade() -> None:
    """Drop whatif_scenarios and backtest_results tables."""
    op.drop_index(op.f("ix_whatif_scenarios_task_id"), table_name="whatif_scenarios")
    op.drop_index(op.f("ix_whatif_scenarios_parent_recommendation_id"), table_name="whatif_scenarios")
    op.drop_table("whatif_scenarios")

    op.drop_index(op.f("ix_backtest_results_task_id"), table_name="backtest_results")
    op.drop_index(op.f("ix_backtest_results_recommendation_id"), table_name="backtest_results")
    op.drop_table("backtest_results")
