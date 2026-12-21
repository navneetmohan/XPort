import { create } from 'zustand';
import {
  OptimizationRequestPayload,
  OptimizationResultData,
  RecommendationExplanationResponse,
} from '../types';
import {
  fetchRecommendationExplanation,
  fetchRecommendationStatus,
  submitPortfolioOptimization,
} from '../services/recommendationService';

interface RecommendationState {
  isSubmitting: boolean;
  isPolling: boolean;
  error: string | null;
  taskId: string | null;
  recommendationId: string | null;
  status: string | null;
  resultData: OptimizationResultData | null;
  selectedPortfolioId: number | null;
  explanation: RecommendationExplanationResponse | null;
  isLoadingExplanation: boolean;
  explanationError: string | null;

  runOptimization: (payload: OptimizationRequestPayload) => Promise<void>;
  pollStatus: (identifier: string) => Promise<string | null>;
  selectPortfolio: (portfolioId: number) => void;
  loadExplanation: (recommendationId: string, portfolioId?: number | null) => Promise<void>;
  reset: () => void;
}

export const useRecommendationStore = create<RecommendationState>((set, get) => ({
  isSubmitting: false,
  isPolling: false,
  error: null,
  taskId: null,
  recommendationId: null,
  status: null,
  resultData: null,
  selectedPortfolioId: null,
  explanation: null,
  isLoadingExplanation: false,
  explanationError: null,

  runOptimization: async (payload: OptimizationRequestPayload) => {
    set({
      isSubmitting: true,
      isPolling: false,
      error: null,
      status: 'PENDING',
      resultData: null,
      selectedPortfolioId: null,
      explanation: null,
      isLoadingExplanation: false,
      explanationError: null,
    });

    try {
      const resp = await submitPortfolioOptimization(payload);
      set({
        isSubmitting: false,
        isPolling: true,
        taskId: resp.task_id,
        recommendationId: resp.recommendation_id,
        status: resp.status,
      });

      // Poll up to 20 times (1s interval) for completion
      for (let attempt = 0; attempt < 20; attempt++) {
        const currentStatus = await get().pollStatus(resp.recommendation_id);
        if (currentStatus === 'COMPLETED' || currentStatus === 'FAILED') {
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    } catch (err: any) {
      set({
        isSubmitting: false,
        isPolling: false,
        status: 'FAILED',
        error: err.message || 'Failed to submit portfolio optimization request',
      });
    }
  },

  pollStatus: async (identifier: string) => {
    try {
      const statusResp = await fetchRecommendationStatus(identifier);
      const nextStatus = statusResp.status;
      const result = statusResp.result_data || null;

      if (nextStatus === 'COMPLETED' && result) {
        const defaultId =
          result.recommended_portfolio_id ??
          result.pareto_portfolios?.[0]?.portfolio_id ??
          null;
        set({
          status: nextStatus,
          resultData: result,
          selectedPortfolioId: defaultId,
          isPolling: false,
        });
      } else if (nextStatus === 'FAILED') {
        set({
          status: nextStatus,
          resultData: result,
          error: result?.error || 'Portfolio optimization failed',
          isPolling: false,
        });
      } else {
        set({ status: nextStatus });
      }
      return nextStatus;
    } catch (err: any) {
      set({
        isPolling: false,
        error: err.message || 'Failed to fetch optimization status',
      });
      return null;
    }
  },

  selectPortfolio: (portfolioId: number) =>
    set({ selectedPortfolioId: portfolioId, explanation: null, explanationError: null }),

  loadExplanation: async (recommendationId: string, portfolioId?: number | null) => {
    set({ isLoadingExplanation: true, explanationError: null });
    try {
      const data = await fetchRecommendationExplanation(recommendationId, portfolioId);
      set({
        explanation: data,
        isLoadingExplanation: false,
        explanationError: null,
      });
    } catch (err: any) {
      set({
        explanation: null,
        isLoadingExplanation: false,
        explanationError: err?.message || 'Failed to load SHAP explanation',
      });
    }
  },

  reset: () =>
    set({
      isSubmitting: false,
      isPolling: false,
      error: null,
      taskId: null,
      recommendationId: null,
      status: null,
      resultData: null,
      selectedPortfolioId: null,
      explanation: null,
      isLoadingExplanation: false,
      explanationError: null,
    }),
}));
