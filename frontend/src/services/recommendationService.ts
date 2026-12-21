import { request } from './apiClient';
import {
  BacktestRequestPayload,
  BacktestResultData,
  OptimizationRequestPayload,
  OptimizationStatusResponse,
  OptimizationSubmitResponse,
  RecommendationExplanationResponse,
  WhatIfRequestPayload,
  WhatIfScenarioData,
} from '../types';

export async function submitPortfolioOptimization(
  payload: OptimizationRequestPayload
): Promise<OptimizationSubmitResponse> {
  return request<OptimizationSubmitResponse>('/recommendations', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchRecommendationStatus(
  identifier: string
): Promise<OptimizationStatusResponse> {
  return request<OptimizationStatusResponse>(
    `/recommendations/${encodeURIComponent(identifier)}`
  );
}

export async function fetchRecommendationExplanation(
  recommendationId: string,
  portfolioId?: number | null
): Promise<RecommendationExplanationResponse> {
  const query =
    portfolioId !== undefined && portfolioId !== null
      ? `?portfolio_id=${encodeURIComponent(String(portfolioId))}`
      : '';
  return request<RecommendationExplanationResponse>(
    `/recommendations/${encodeURIComponent(recommendationId)}/explanation${query}`
  );
}

export async function submitBacktest(
  recommendationId: string,
  payload: BacktestRequestPayload
): Promise<BacktestResultData> {
  return request<BacktestResultData>(
    `/recommendations/${encodeURIComponent(recommendationId)}/backtest`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
}

export async function listBacktests(
  recommendationId: string
): Promise<{ recommendation_id: string; total: number; backtests: BacktestResultData[] }> {
  return request<{ recommendation_id: string; total: number; backtests: BacktestResultData[] }>(
    `/recommendations/${encodeURIComponent(recommendationId)}/backtest`
  );
}

export async function fetchBacktestDetail(
  recommendationId: string,
  backtestId: string
): Promise<BacktestResultData> {
  return request<BacktestResultData>(
    `/recommendations/${encodeURIComponent(recommendationId)}/backtest/${encodeURIComponent(backtestId)}`
  );
}

export async function submitWhatIfScenario(
  recommendationId: string,
  payload: WhatIfRequestPayload
): Promise<WhatIfScenarioData> {
  return request<WhatIfScenarioData>(
    `/recommendations/${encodeURIComponent(recommendationId)}/whatif`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
}

export async function listWhatIfScenarios(
  recommendationId: string
): Promise<{ recommendation_id: string; total: number; scenarios: WhatIfScenarioData[] }> {
  return request<{ recommendation_id: string; total: number; scenarios: WhatIfScenarioData[] }>(
    `/recommendations/${encodeURIComponent(recommendationId)}/whatif`
  );
}

export async function fetchWhatIfScenario(
  recommendationId: string,
  scenarioId: string
): Promise<WhatIfScenarioData> {
  return request<WhatIfScenarioData>(
    `/recommendations/${encodeURIComponent(recommendationId)}/whatif/${encodeURIComponent(scenarioId)}`
  );
}

export async function deleteWhatIfScenario(
  recommendationId: string,
  scenarioId: string
): Promise<{ deleted: boolean; scenario_id: string }> {
  return request<{ deleted: boolean; scenario_id: string }>(
    `/recommendations/${encodeURIComponent(recommendationId)}/whatif/${encodeURIComponent(scenarioId)}`,
    { method: 'DELETE' }
  );
}
