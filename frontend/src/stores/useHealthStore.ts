import { create } from 'zustand';
import { HealthStatus } from '../types';
import { fetchHealthStatus } from '../services/healthService';

interface HealthState {
  health: HealthStatus | null;
  loading: boolean;
  lastChecked: string | null;
  checkHealth: () => Promise<void>;
}

export const useHealthStore = create<HealthState>((set) => ({
  health: null,
  loading: false,
  lastChecked: null,
  checkHealth: async () => {
    set({ loading: true });
    try {
      const data = await fetchHealthStatus();
      set({
        health: data,
        loading: false,
        lastChecked: new Date().toISOString(),
      });
    } catch {
      set({
        health: null,
        loading: false,
        lastChecked: new Date().toISOString(),
      });
    }
  },
}));
