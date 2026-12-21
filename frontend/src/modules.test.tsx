import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

import { request, ApiError } from './services/apiClient';
import { fetchHealthStatus } from './services/healthService';
import {
  fetchPipelineStatus,
  triggerMarketDataRefresh,
  fetchTaskStatus,
  fetchSymbolMarketData,
  fetchSymbolFeatures,
} from './services/marketDataService';
import {
  submitPortfolioOptimization,
  fetchRecommendationStatus,
} from './services/recommendationService';
import { useAuthStore } from './stores/useAuthStore';
import { useProfileStore } from './stores/useProfileStore';
import { useMarketDataStore } from './stores/useMarketDataStore';
import { useRecommendationStore } from './stores/useRecommendationStore';

import { Backtesting } from './pages/Backtesting';
import { Explainability } from './pages/Explainability';
import { Login } from './pages/Login';
import { Profile } from './pages/Profile';
import { WhatIf } from './pages/WhatIf';

describe('Frontend Services', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('apiClient request handles JSON success, HTTP error, and network failure', async () => {
    globalThis.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ status: 'ok' }),
    } as Response);

    const okRes = await request<{ status: string }>('/health');
    expect(okRes.status).toBe('ok');

    globalThis.fetch = vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 404,
      statusText: 'Not Found',
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ detail: 'Symbol not found' }),
    } as Response);

    await expect(request('/missing')).rejects.toMatchObject({
      name: 'ApiError',
      status: 404,
      message: 'Symbol not found',
    });

    globalThis.fetch = vi.fn().mockRejectedValueOnce(new Error('Network down'));
    await expect(request('/health')).rejects.toBeInstanceOf(ApiError);
  });

  it('healthService and marketDataService call expected endpoints', async () => {
    const fetchMock = vi.fn().mockImplementation(async () => ({
      ok: true,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ status: 'ok', data: [] }),
    }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await fetchHealthStatus();
    expect(fetchMock).toHaveBeenLastCalledWith('/api/v1/health', expect.any(Object));

    await fetchPipelineStatus();
    expect(fetchMock).toHaveBeenLastCalledWith('/api/v1/market-data/status', expect.any(Object));

    await triggerMarketDataRefresh(['RELIANCE.NS'], 90);
    expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/v1/market-data/refresh',
      expect.objectContaining({ method: 'POST' })
    );

    await fetchTaskStatus('task-1');
    expect(fetchMock).toHaveBeenLastCalledWith('/api/v1/market-data/task/task-1', expect.any(Object));

    await fetchSymbolMarketData('RELIANCE.NS', 1, 10);
    expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/v1/market-data/RELIANCE.NS?page=1&page_size=10',
      expect.any(Object)
    );

    await fetchSymbolFeatures('RELIANCE.NS', 1, 10);
    expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/v1/features/RELIANCE.NS?page=1&page_size=10',
      expect.any(Object)
    );
  });
});

describe('Frontend Zustand Stores', () => {
  it('useAuthStore toggles authentication state', () => {
    useAuthStore.getState().logout();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(useAuthStore.getState().user).toBeNull();

    useAuthStore.getState().loginMock();
    expect(useAuthStore.getState().isAuthenticated).toBe(true);
    expect(useAuthStore.getState().user?.email).toBe('investor@xport.local');
  });

  it('useProfileStore updates profile fields', () => {
    useProfileStore.getState().setRiskTolerance('Aggressive');
    useProfileStore.getState().setInvestmentHorizon(10);
    useProfileStore.getState().setPreferredUniverse(['RELIANCE.NS', 'TCS.NS']);

    const { profile } = useProfileStore.getState();
    expect(profile.riskTolerance).toBe('Aggressive');
    expect(profile.investmentHorizon).toBe(10);
    expect(profile.preferredUniverse).toEqual(['RELIANCE.NS', 'TCS.NS']);
  });

  it('useMarketDataStore handles clearSelectedSymbol and error state', async () => {
    globalThis.fetch = vi.fn().mockRejectedValueOnce(new Error('API unreachable'));
    await useMarketDataStore.getState().loadPipelineStatus();
    expect(useMarketDataStore.getState().error).toBe('API unreachable');
    expect(useMarketDataStore.getState().isLoading).toBe(false);

    useMarketDataStore.setState({ selectedSymbol: 'RELIANCE.NS', symbolMarketData: [], symbolFeatures: [] });
    useMarketDataStore.getState().clearSelectedSymbol();
    expect(useMarketDataStore.getState().selectedSymbol).toBeNull();
    expect(useMarketDataStore.getState().symbolMarketData).toBeNull();
  });
});

describe('Frontend Page Components', () => {
  it('renders Backtesting, Explainability, Login, Profile, and WhatIf pages', () => {
    render(
      <MemoryRouter>
        <Backtesting />
        <Explainability />
        <Login />
        <Profile />
        <WhatIf />
      </MemoryRouter>
    );

    expect(screen.getAllByText(/Backtesting/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Explainability/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Investor Profile/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/What-if/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Sign in/i).length).toBeGreaterThan(0);
  });
});

describe('Recommendation Service & Store (Stage 7)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useRecommendationStore.getState().reset();
  });

  it('recommendationService calls POST /recommendations and GET /recommendations/{id}', async () => {
    const fetchMock = vi.fn().mockImplementation(async () => ({
      ok: true,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({
        task_id: 'task-opt-1',
        recommendation_id: 'rec-opt-1',
        status: 'PENDING',
        symbols: ['RELIANCE.NS', 'TCS.NS'],
      }),
    }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await submitPortfolioOptimization({ symbols: ['RELIANCE.NS', 'TCS.NS'], risk_tolerance: 'Moderate' });
    expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/v1/recommendations',
      expect.objectContaining({ method: 'POST' })
    );

    await fetchRecommendationStatus('rec-opt-1');
    expect(fetchMock).toHaveBeenLastCalledWith('/api/v1/recommendations/rec-opt-1', expect.any(Object));
  });

  it('useRecommendationStore polls and stores completed Pareto candidates', async () => {
    globalThis.fetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          task_id: 'task-1',
          recommendation_id: 'rec-1',
          status: 'PENDING',
          symbols: ['RELIANCE.NS', 'TCS.NS'],
        }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          recommendation_id: 'rec-1',
          task_id: 'task-1',
          status: 'COMPLETED',
          result_data: {
            status: 'success',
            recommended_portfolio_id: 1,
            num_solutions: 2,
            pareto_portfolios: [
              {
                portfolio_id: 1,
                weights: { 'RELIANCE.NS': 0.6, 'TCS.NS': 0.4 },
                allocated_amounts: { 'RELIANCE.NS': 60000, 'TCS.NS': 40000 },
                metrics: {
                  expected_return: 0.14,
                  real_return: 0.08,
                  volatility: 0.16,
                  liquidity_score: 0.9,
                  sharpe_ratio: 0.56,
                  inflation_rate: 0.06,
                },
                objectives: {
                  neg_expected_return: -0.14,
                  volatility: 0.16,
                  neg_liquidity_score: -0.9,
                },
                constraints_satisfied: true,
              },
            ],
          },
        }),
      } as Response);

    await useRecommendationStore.getState().runOptimization({ symbols: ['RELIANCE.NS', 'TCS.NS'] });
    const state = useRecommendationStore.getState();
    expect(state.status).toBe('COMPLETED');
    expect(state.selectedPortfolioId).toBe(1);
    expect(state.resultData?.pareto_portfolios?.length).toBe(1);
  });
});
