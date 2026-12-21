import { request } from './apiClient';
import {
  OptimizationRequestPayload,
  OptimizationStatusResponse,
  OptimizationSubmitResponse,
  RecommendationExplanationResponse,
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
