export type RiskTolerance = 'Conservative' | 'Moderate' | 'Aggressive';

export interface HealthStatus {
  status: string;
  version: string;
  environment: string;
  timestamp: string;
  database: 'connected' | 'unreachable' | 'unknown';
  redis: 'connected' | 'unreachable' | 'unknown';
}

export interface UserProfile {
  userId: string;
  email: string;
  displayName: string;
  avatarUrl?: string;
  createdAt?: string;
}

export interface InvestorProfile {
  profileId: string;
  userId: string;
  riskTolerance: RiskTolerance;
  investmentHorizon: number; // in years
  liquidityRequirements?: string;
  taxBracket?: string;
  preferredUniverse: string[];
  constraints?: Record<string, unknown>;
  updatedAt?: string;
}

export interface PortfolioAllocationItem {
  instrument: string;
  assetClass: 'Stocks' | 'Mutual Funds' | 'Bonds' | 'Gold' | 'Cash';
  weight: number; // 0.0 - 1.0
}

export interface ParetoCandidate {
  candidateId: string;
  expectedReturn: number;
  volatility: number;
  allocations: PortfolioAllocationItem[];
}

export interface PortfolioRecommendation {
  recommendationId: string;
  taskId: string;
  status: 'queued' | 'running' | 'completed' | 'failed';
  profileId: string;
  createdAt: string;
  allocations: PortfolioAllocationItem[];
  paretoSet?: ParetoCandidate[];
  explanationId?: string;
}

export interface FeatureAttribution {
  indicator: 'SMA' | 'EMA' | 'RSI' | 'MACD' | string;
  assetTicker: string;
  contributionValue: number;
  description?: string;
}

export interface ExplainabilityResult {
  explanationId: string;
  recommendationId: string;
  baseValue: number;
  featureAttributions: FeatureAttribution[];
  humanReadableExplanation: string;
  generatedAt: string;
}

export interface WhatIfScenario {
  scenarioId: string;
  originalRecommendationId: string;
  modifiedParameters: {
    investmentAmount?: number;
    riskTolerance?: RiskTolerance;
    investmentHorizon?: number;
  };
  scenarioAllocations: PortfolioAllocationItem[];
  comparison?: {
    expectedReturnDelta: number;
    riskDelta: number;
  };
}

export interface NotImplementedError {
  detail: string;
  status_code: number;
  stage_scheduled: string;
  endpoint: string;
}

export interface MarketDataRecord {
  id: number;
  symbol: string;
  asset_class?: string;
  date: string;
  open?: number;
  high?: number;
  low?: number;
  close?: number;
  adj_close?: number;
  volume?: number;
}

export interface EngineeredFeatureRecord {
  id: number;
  symbol: string;
  date: string;
  market_data_id?: number;
  sma_20?: number;
  sma_50?: number;
  ema_20?: number;
  ema_50?: number;
  rsi_14?: number;
  macd?: number;
  macd_signal?: number;
  macd_histogram?: number;
  daily_return?: number;
  rolling_volatility?: number;
}

export interface PipelineInstrumentStatus {
  symbol: string;
  name: string;
  asset_class: string;
  is_yahoo_supported: boolean;
  market_data_records: number;
  market_earliest_date?: string;
  market_latest_date?: string;
  features_records: number;
  features_earliest_date?: string;
  features_latest_date?: string;
  has_market_data: boolean;
  has_features: boolean;
}

export interface PipelineStatus {
  status: string;
  total_universe_instruments: number;
  instruments_with_market_data: number;
  instruments_with_features: number;
  total_market_records: number;
  total_feature_records: number;
  instruments: PipelineInstrumentStatus[];
  timestamp: string;
}

export interface PipelineTaskStatus {
  task_id: string;
  status: string;
  ready: boolean;
  successful?: boolean;
  result?: any;
  error?: string;
}

export interface MarketDataRefreshResponse {
  task_id: string;
  status: string;
  message: string;
  symbols_requested: string[];
}


export interface OptimizationRequestPayload {
  symbols?: string[];
  pop_size?: number;
  generations?: number;
  risk_tolerance?: RiskTolerance;
  investment_horizon?: number;
  investment_amount?: number;
  liquidity_preference?: 'Low' | 'Medium' | 'High';
  min_weight?: number;
  max_weight?: number;
  inflation_rate?: number;
}

export interface OptimizationCandidateMetrics {
  expected_return: number;
  real_return: number;
  volatility: number;
  liquidity_score: number;
  sharpe_ratio: number;
  inflation_rate: number;
}

export interface ParetoPortfolioCandidate {
  portfolio_id: number;
  weights: Record<string, number>;
  allocated_amounts: Record<string, number>;
  metrics: OptimizationCandidateMetrics;
  objectives: {
    neg_expected_return: number;
    volatility: number;
    neg_liquidity_score: number;
  };
  constraints_satisfied: boolean;
}

export interface OptimizationResultData {
  status: string;
  algorithm?: string;
  population_size?: number;
  generations?: number;
  symbols?: string[];
  num_solutions?: number;
  recommended_portfolio_id?: number;
  pareto_portfolios?: ParetoPortfolioCandidate[];
  objectives_note?: string;
  error?: string;
}

export interface OptimizationSubmitResponse {
  task_id: string;
  recommendation_id: string;
  status: string;
  message: string;
  symbols: string[];
  parameters?: Record<string, unknown>;
}

export interface OptimizationStatusResponse {
  recommendation_id: string;
  task_id?: string | null;
  status: string;
  parameters?: Record<string, unknown> | null;
  result_data?: OptimizationResultData | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface ShapFeatureAttribution {
  feature: string;
  display_name: string;
  feature_value: number;
  shap_value: number;
  importance: number;
  direction: 'positive' | 'negative' | 'neutral';
}

export interface FeatureImportanceRankItem {
  rank: number;
  feature: string;
  display_name: string;
  importance: number;
  direction: 'positive' | 'negative' | 'neutral';
}

export interface RecommendationExplanationResponse {
  explanation_id: string;
  recommendation_id: string;
  selected_portfolio_id: string;
  status: string;
  baseline_value: number;
  evaluated_score: number;
  feature_values: Record<string, number>;
  feature_attributions: ShapFeatureAttribution[];
  feature_importance_ranking: FeatureImportanceRankItem[];
  positive_contributions: ShapFeatureAttribution[];
  negative_contributions: ShapFeatureAttribution[];
  background_metadata: Record<string, unknown>;
  technical_explanation: string;
  investor_explanation: string;
  explainer_version: string;
  selected_portfolio?: {
    portfolio_id: number | string;
    weights: Record<string, number>;
    metrics: OptimizationCandidateMetrics;
  } | null;
  generated_at?: string | null;
}

export interface BacktestRequestPayload {
  portfolio_id?: number | null;
  start_date: string;
  end_date: string;
  initial_investment: number;
  benchmark_symbol?: string | null;
  transaction_cost: number;
  rebalancing_frequency: 'none' | 'monthly' | 'quarterly';
}

export interface BacktestValuePoint {
  date: string;
  value: number;
  drawdown: number;
  benchmark_value?: number;
}

export interface BacktestReturnPoint {
  date: string;
  return: number;
  benchmark_return?: number;
}

export interface BacktestBenchmarkMetrics {
  available: boolean;
  symbol: string;
  reason?: string;
  final_value?: number;
  total_return?: number;
  cagr?: number;
  annualized_volatility?: number;
  sharpe_ratio?: number | null;
  max_drawdown?: number;
  excess_return?: number;
}

export interface BacktestResultData {
  backtest_id: string;
  recommendation_id: string;
  selected_portfolio_id: string;
  task_id?: string | null;
  status: string;
  start_date: string;
  end_date: string;
  initial_investment: number;
  final_portfolio_value?: number | null;
  total_return?: number | null;
  cagr?: number | null;
  annualized_volatility?: number | null;
  sharpe_ratio?: number | null;
  sortino_ratio?: number | null;
  max_drawdown?: number | null;
  benchmark_symbol?: string | null;
  benchmark_metrics?: BacktestBenchmarkMetrics | null;
  transaction_cost: number;
  rebalancing_frequency: string;
  evaluation_mode: string;
  additional_metrics?: {
    best_day_return?: number;
    worst_day_return?: number;
    average_daily_return?: number;
    downside_deviation?: number;
    total_transaction_costs?: number;
    rebalance_count?: number;
    trading_days?: number;
    evaluation_start_date?: string;
    evaluation_end_date?: string;
    methodology_note?: string;
  } | null;
  portfolio_value_history?: BacktestValuePoint[] | null;
  daily_returns?: BacktestReturnPoint[] | null;
  error_message?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface WhatIfRequestPayload {
  scenario_name: string;
  modified_parameters: Record<string, unknown>;
}

export interface WhatIfMetricDiff {
  original: number;
  scenario: number;
  absolute_diff: number;
  percent_diff: number | null;
}

export interface WhatIfAllocationDiff {
  symbol: string;
  original_weight: number;
  scenario_weight: number;
  weight_diff: number;
}

export interface WhatIfComparisonData {
  original_portfolio_id: number;
  scenario_portfolio_id: number;
  original_pareto_count: number;
  scenario_pareto_count: number;
  metric_diffs: Record<string, WhatIfMetricDiff>;
  allocation_diffs: WhatIfAllocationDiff[];
  tradeoff_note: string;
}

export interface WhatIfScenarioData {
  scenario_id: string;
  parent_recommendation_id: string;
  task_id?: string | null;
  scenario_name: string;
  status: string;
  original_parameters?: Record<string, unknown> | null;
  modified_parameters?: Record<string, unknown> | null;
  optimization_result?: OptimizationResultData | null;
  selected_portfolio_id?: number | null;
  comparison?: WhatIfComparisonData | null;
  error_message?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}
