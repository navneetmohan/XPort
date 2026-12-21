import datetime
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field, model_validator


class RecommendationRequest(BaseModel):
    """Payload for submitting an NSGA-II portfolio optimization job."""

    symbols: Optional[List[str]] = Field(
        default=None,
        description="Target asset universe for portfolio optimization. Uses standard Indian equities/ETFs if omitted.",
        json_schema_extra={"example": ["RELIANCE.NS", "TCS.NS", "HDFCBANK.NS", "INFY.NS", "ICICIBANK.NS"]},
    )
    pop_size: int = Field(
        default=50,
        description="NSGA-II population size.",
        ge=10,
        le=500,
    )
    generations: int = Field(
        default=50,
        description="NSGA-II number of generations.",
        ge=10,
        le=500,
    )
    risk_tolerance: Literal["Conservative", "Moderate", "Aggressive"] = Field(
        default="Moderate",
        description="Investor risk tolerance profile.",
    )
    investment_horizon: int = Field(
        default=5,
        description="Investment horizon in years.",
        ge=1,
        le=50,
    )
    investment_amount: float = Field(
        default=100000.0,
        description="Total capital amount to allocate.",
        gt=0,
    )
    liquidity_preference: Literal["Low", "Medium", "High"] = Field(
        default="Medium",
        description="Investor preference for portfolio liquidity.",
    )
    min_weight: float = Field(
        default=0.0,
        description="Minimum allocation weight per asset (long-only >= 0).",
        ge=0.0,
        le=0.5,
    )
    max_weight: Optional[float] = Field(
        default=None,
        description="Maximum allocation weight per asset. Derived from risk_tolerance if omitted.",
        gt=0.0,
        le=1.0,
    )
    max_volatility: Optional[float] = Field(
        default=None,
        description="Optional maximum annualized portfolio volatility constraint.",
        gt=0.0,
        le=2.0,
    )
    inflation_rate: float = Field(
        default=0.06,
        description="Expected annual inflation rate used to compute real return.",
        ge=0.0,
        le=0.5,
    )
    risk_free_rate: float = Field(
        default=0.05,
        description="Annualized risk-free rate for Sharpe ratio calculation.",
        ge=0.0,
        le=0.5,
    )
    seed: int = Field(
        default=42,
        description="Random seed for deterministic NSGA-II execution.",
        ge=0,
    )

    @model_validator(mode="after")
    def validate_bounds(self) -> "RecommendationRequest":
        if self.max_weight is not None and self.min_weight >= self.max_weight:
            raise ValueError("min_weight must be strictly less than max_weight.")
        if self.symbols is not None:
            unique_syms = list(dict.fromkeys(s.strip().upper() for s in self.symbols if s.strip()))
            if len(unique_syms) < 2:
                raise ValueError("At least 2 distinct asset symbols are required for portfolio optimization.")
            if self.min_weight * len(unique_syms) > 1.0 + 1e-6:
                raise ValueError("min_weight * number of symbols cannot exceed 1.0.")
            if self.max_weight is not None and self.max_weight * len(unique_syms) < 1.0 - 1e-6:
                raise ValueError("max_weight * number of symbols must be at least 1.0 to form a valid portfolio.")
            self.symbols = unique_syms
        return self


class PortfolioMetrics(BaseModel):
    expected_return: float
    real_return: float
    volatility: float
    liquidity_score: float
    sharpe_ratio: float
    inflation_rate: float


class ParetoPortfolioItem(BaseModel):
    portfolio_id: int
    weights: Dict[str, float]
    allocated_amounts: Dict[str, float]
    metrics: PortfolioMetrics
    objectives: Dict[str, float]
    constraints_satisfied: bool


class RecommendationResponse(BaseModel):
    """Asynchronous response when submitting a portfolio recommendation job."""

    task_id: str
    recommendation_id: str
    status: str = "PENDING"
    message: str = "NSGA-II optimization task dispatched to background worker"
    symbols: List[str]
    parameters: Optional[Dict[str, Any]] = None


class RecommendationStatusResponse(BaseModel):
    """Response when querying recommendation task status or result."""

    recommendation_id: str
    task_id: Optional[str] = None
    status: str
    parameters: Optional[Dict[str, Any]] = None
    result_data: Optional[Dict[str, Any]] = None
    created_at: Optional[datetime.datetime] = None
    updated_at: Optional[datetime.datetime] = None

    model_config = ConfigDict(from_attributes=True)


class FeatureAttributionItem(BaseModel):
    feature: str
    display_name: str
    feature_value: float
    shap_value: float
    importance: float
    direction: Literal["positive", "negative", "neutral"]


class FeatureImportanceItem(BaseModel):
    rank: int
    feature: str
    display_name: str
    importance: float
    direction: Literal["positive", "negative", "neutral"]


class SelectedPortfolioContext(BaseModel):
    portfolio_id: Any
    weights: Dict[str, float]
    metrics: Dict[str, Any]


class ExplanationResponse(BaseModel):
    """SHAP feature attribution and rule-based explanation response."""

    explanation_id: str
    recommendation_id: str
    selected_portfolio_id: str
    status: str
    baseline_value: float
    evaluated_score: float
    feature_values: Dict[str, float] = Field(default_factory=dict)
    feature_attributions: List[FeatureAttributionItem]
    feature_importance_ranking: List[FeatureImportanceItem] = Field(default_factory=list)
    positive_contributions: List[FeatureAttributionItem] = Field(default_factory=list)
    negative_contributions: List[FeatureAttributionItem] = Field(default_factory=list)
    background_metadata: Dict[str, Any] = Field(default_factory=dict)
    technical_explanation: str
    investor_explanation: str
    explainer_version: str
    selected_portfolio: Optional[SelectedPortfolioContext] = None
    generated_at: Optional[datetime.datetime] = None

    model_config = ConfigDict(from_attributes=True)


class BacktestCreateRequest(BaseModel):
    """Payload for submitting a historical portfolio backtest."""

    portfolio_id: Optional[int] = Field(
        default=None,
        description="Pareto portfolio_id to backtest. Defaults to recommended_portfolio_id.",
    )
    start_date: datetime.date = Field(..., description="Backtest start date (YYYY-MM-DD).")
    end_date: datetime.date = Field(..., description="Backtest end date (YYYY-MM-DD).")
    initial_investment: float = Field(default=100000.0, gt=0, description="Initial capital.")
    benchmark_symbol: Optional[str] = Field(
        default="NIFTYBEES.NS",
        description="Optional benchmark symbol for comparison.",
    )
    transaction_cost: float = Field(
        default=0.001,
        ge=0.0,
        lt=0.5,
        description="Fractional transaction cost per trade (e.g., 0.001 = 0.1%).",
    )
    rebalancing_frequency: Literal["none", "monthly", "quarterly"] = Field(
        default="none",
        description="Rebalancing schedule: 'none' (buy-and-hold), 'monthly', or 'quarterly'.",
    )

    @model_validator(mode="after")
    def validate_dates(self) -> "BacktestCreateRequest":
        if self.start_date >= self.end_date:
            raise ValueError("start_date must be strictly before end_date.")
        return self


class BacktestResponse(BaseModel):
    """Historical backtest status and performance metrics response."""

    backtest_id: str
    recommendation_id: str
    selected_portfolio_id: str
    task_id: Optional[str] = None
    status: str
    start_date: datetime.date
    end_date: datetime.date
    initial_investment: float
    final_portfolio_value: Optional[float] = None
    total_return: Optional[float] = None
    cagr: Optional[float] = None
    annualized_volatility: Optional[float] = None
    sharpe_ratio: Optional[float] = None
    sortino_ratio: Optional[float] = None
    max_drawdown: Optional[float] = None
    benchmark_symbol: Optional[str] = None
    benchmark_metrics: Optional[Dict[str, Any]] = None
    transaction_cost: float
    rebalancing_frequency: str
    evaluation_mode: str = "historical_in_sample"
    additional_metrics: Optional[Dict[str, Any]] = None
    portfolio_value_history: Optional[List[Dict[str, Any]]] = None
    daily_returns: Optional[List[Dict[str, Any]]] = None
    error_message: Optional[str] = None
    created_at: Optional[datetime.datetime] = None
    updated_at: Optional[datetime.datetime] = None

    model_config = ConfigDict(from_attributes=True)


class WhatIfCreateRequest(BaseModel):
    """Payload for submitting an isolated What-If NSGA-II scenario."""

    scenario_name: str = Field(..., min_length=1, max_length=120, description="Scenario label.")
    modified_parameters: Dict[str, Any] = Field(
        default_factory=dict,
        description="Modified investor/optimizer parameters to test.",
    )


class WhatIfScenarioResponse(BaseModel):
    """What-If scenario status, optimization results, and comparison to parent."""

    scenario_id: str
    parent_recommendation_id: str
    task_id: Optional[str] = None
    scenario_name: str
    status: str
    original_parameters: Optional[Dict[str, Any]] = None
    modified_parameters: Optional[Dict[str, Any]] = None
    optimization_result: Optional[Dict[str, Any]] = None
    selected_portfolio_id: Optional[int] = None
    comparison: Optional[Dict[str, Any]] = None
    error_message: Optional[str] = None
    created_at: Optional[datetime.datetime] = None
    updated_at: Optional[datetime.datetime] = None

    model_config = ConfigDict(from_attributes=True)
