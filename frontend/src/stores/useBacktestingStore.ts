import { create } from 'zustand';
import { BacktestRequestPayload, BacktestResultData } from '../types';
import {
  fetchBacktestDetail,
  listBacktests,
  submitBacktest,
} from '../services/recommendationService';

interface BacktestingState {
  isSubmitting: boolean;
  isPolling: boolean;
  isLoadingHistory: boolean;
  error: string | null;
  activeBacktest: BacktestResultData | null;
  history: BacktestResultData[];

  runBacktest: (recommendationId: string, payload: BacktestRequestPayload) => Promise<void>;
  loadHistory: (recommendationId: string) => Promise<void>;
  selectBacktest: (backtest: BacktestResultData) => void;
  reset: () => void;
}

export const useBacktestingStore = create<BacktestingState>((set, get) => ({
  isSubmitting: false,
  isPolling: false,
  isLoadingHistory: false,
  error: null,
  activeBacktest: null,
  history: [],

  runBacktest: async (recommendationId: string, payload: BacktestRequestPayload) => {
    set({ isSubmitting: true, isPolling: false, error: null });
    try {
      let current = await submitBacktest(recommendationId, payload);
      set({
        isSubmitting: false,
        activeBacktest: current,
        isPolling: current.status === 'PENDING' || current.status === 'RUNNING',
      });

      if (current.status === 'PENDING' || current.status === 'RUNNING') {
        for (let attempt = 0; attempt < 20; attempt++) {
          await new Promise((resolve) => setTimeout(resolve, 750));
          current = await fetchBacktestDetail(recommendationId, current.backtest_id);
          set({ activeBacktest: current });
          if (current.status === 'COMPLETED' || current.status === 'FAILED') {
            break;
          }
        }
      }

      if (current.status === 'FAILED') {
        set({
          isPolling: false,
          error: current.error_message || 'Historical backtest failed',
        });
      } else {
        set({ isPolling: false });
      }

      await get().loadHistory(recommendationId);
    } catch (err: any) {
      set({
        isSubmitting: false,
        isPolling: false,
        error: err?.message || 'Failed to run historical backtest',
      });
    }
  },

  loadHistory: async (recommendationId: string) => {
    set({ isLoadingHistory: true });
    try {
      const res = await listBacktests(recommendationId);
      set({
        history: res.backtests || [],
        isLoadingHistory: false,
      });
    } catch {
      set({ isLoadingHistory: false });
    }
  },

  selectBacktest: (backtest: BacktestResultData) =>
    set({ activeBacktest: backtest, error: backtest.error_message || null }),

  reset: () =>
    set({
      isSubmitting: false,
      isPolling: false,
      isLoadingHistory: false,
      error: null,
      activeBacktest: null,
      history: [],
    }),
}));
