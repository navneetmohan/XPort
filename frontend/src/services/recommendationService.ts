import { request } from './apiClient';
import {
  OptimizationRequestPayload,
  OptimizationStatusResponse,
  OptimizationSubmitResponse,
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
