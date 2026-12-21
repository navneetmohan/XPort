import { create } from 'zustand';
import { WhatIfRequestPayload, WhatIfScenarioData } from '../types';
import {
  deleteWhatIfScenario,
  fetchWhatIfScenario,
  listWhatIfScenarios,
  submitWhatIfScenario,
} from '../services/recommendationService';

interface WhatIfState {
  isSubmitting: boolean;
  isPolling: boolean;
  isLoadingHistory: boolean;
  error: string | null;
  activeScenario: WhatIfScenarioData | null;
  scenarios: WhatIfScenarioData[];

  runScenario: (recommendationId: string, payload: WhatIfRequestPayload) => Promise<void>;
  loadScenarios: (recommendationId: string) => Promise<void>;
  selectScenario: (scenario: WhatIfScenarioData) => void;
  removeScenario: (recommendationId: string, scenarioId: string) => Promise<void>;
  reset: () => void;
}

export const useWhatIfStore = create<WhatIfState>((set, get) => ({
  isSubmitting: false,
  isPolling: false,
  isLoadingHistory: false,
  error: null,
  activeScenario: null,
  scenarios: [],

  runScenario: async (recommendationId: string, payload: WhatIfRequestPayload) => {
    set({ isSubmitting: true, isPolling: false, error: null });
    try {
      let current = await submitWhatIfScenario(recommendationId, payload);
      set({
        isSubmitting: false,
        activeScenario: current,
        isPolling: current.status === 'PENDING' || current.status === 'RUNNING',
      });

      if (current.status === 'PENDING' || current.status === 'RUNNING') {
        for (let attempt = 0; attempt < 20; attempt++) {
          await new Promise((resolve) => setTimeout(resolve, 750));
          current = await fetchWhatIfScenario(recommendationId, current.scenario_id);
          set({ activeScenario: current });
          if (current.status === 'COMPLETED' || current.status === 'FAILED') {
            break;
          }
        }
      }

      if (current.status === 'FAILED') {
        set({
          isPolling: false,
          error: current.error_message || 'What-If scenario simulation failed',
        });
      } else {
        set({ isPolling: false });
      }

      await get().loadScenarios(recommendationId);
    } catch (err: any) {
      set({
        isSubmitting: false,
        isPolling: false,
        error: err?.message || 'Failed to submit What-If scenario',
      });
    }
  },

  loadScenarios: async (recommendationId: string) => {
    set({ isLoadingHistory: true });
    try {
      const res = await listWhatIfScenarios(recommendationId);
      set({
        scenarios: res.scenarios || [],
        isLoadingHistory: false,
      });
    } catch {
      set({ isLoadingHistory: false });
    }
  },

  selectScenario: (scenario: WhatIfScenarioData) =>
    set({ activeScenario: scenario, error: scenario.error_message || null }),

  removeScenario: async (recommendationId: string, scenarioId: string) => {
    try {
      await deleteWhatIfScenario(recommendationId, scenarioId);
      const { activeScenario, scenarios } = get();
      set({
        scenarios: scenarios.filter((s) => s.scenario_id !== scenarioId),
        activeScenario:
          activeScenario?.scenario_id === scenarioId ? null : activeScenario,
      });
    } catch (err: any) {
      set({ error: err?.message || 'Failed to delete scenario' });
    }
  },

  reset: () =>
    set({
      isSubmitting: false,
      isPolling: false,
      isLoadingHistory: false,
      error: null,
      activeScenario: null,
      scenarios: [],
    }),
}));
