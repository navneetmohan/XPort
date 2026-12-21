import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

import { fetchRecommendationExplanation } from './services/recommendationService';
import { useRecommendationStore } from './stores/useRecommendationStore';
import { Explainability } from './pages/Explainability';

const mockExplanationPayload = {
  explanation_id: 'exp-uuid-1',
  recommendation_id: 'rec-uuid-1',
  selected_portfolio_id: '1',
  status: 'COMPLETED',
  baseline_value: 0.112,
  evaluated_score: 0.184,
  feature_values: {
    rsi_14: 62.5,
    rolling_volatility: 0.18,
  },
  feature_attributions: [
    {
      feature: 'rsi_14',
      display_name: 'Momentum (RSI-14)',
      feature_value: 62.5,
      shap_value: 0.082,
      importance: 0.082,
      direction: 'positive' as const,
    },
    {
      feature: 'rolling_volatility',
      display_name: 'Rolling Volatility (20d)',
      feature_value: 0.18,
      shap_value: -0.025,
      importance: 0.025,
      direction: 'negative' as const,
    },
  ],
  feature_importance_ranking: [
    {
      rank: 1,
      feature: 'rsi_14',
      display_name: 'Momentum (RSI-14)',
      importance: 0.082,
      direction: 'positive' as const,
    },
    {
      rank: 2,
      feature: 'rolling_volatility',
      display_name: 'Rolling Volatility (20d)',
      importance: 0.025,
      direction: 'negative' as const,
    },
  ],
  positive_contributions: [],
  negative_contributions: [],
  background_metadata: {},
  technical_explanation:
    'The selected portfolio achieved an evaluation score of 0.1840 above baseline 0.1120.',
  investor_explanation:
    'This portfolio was selected for a Moderate risk profile with supportive momentum.',
  explainer_version: 'shap-kernel-v1.0',
  selected_portfolio: {
    portfolio_id: 1,
    weights: { 'RELIANCE.NS': 0.6, 'TCS.NS': 0.4 },
    metrics: {
      expected_return: 0.16,
      real_return: 0.1,
      volatility: 0.18,
      liquidity_score: 0.88,
      sharpe_ratio: 0.61,
      inflation_rate: 0.06,
    },
  },
  generated_at: '2026-12-21T09:00:00Z',
};

describe('Stage 8 Explainability Frontend Integration', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useRecommendationStore.getState().reset();
  });

  it('fetchRecommendationExplanation calls the explanation endpoint', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => mockExplanationPayload,
    } as Response);
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const result = await fetchRecommendationExplanation('rec-uuid-1', 1);
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/recommendations/rec-uuid-1/explanation?portfolio_id=1',
      expect.any(Object)
    );
    expect(result.explanation_id).toBe('exp-uuid-1');
  });

  it('renders loading state when explanation is loading', () => {
    useRecommendationStore.setState({
      recommendationId: 'rec-uuid-1',
      status: 'COMPLETED',
      selectedPortfolioId: 1,
      isLoadingExplanation: true,
      explanation: null,
      explanationError: null,
    });

    render(
      <MemoryRouter>
        <Explainability />
      </MemoryRouter>
    );

    expect(
      screen.getByText(/Computing SHAP attributions and rule-based explanations/i)
    ).toBeInTheDocument();
  });

  it('renders error state when explanation API fails', async () => {
    globalThis.fetch = vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 422,
      statusText: 'Unprocessable Entity',
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ detail: 'Insufficient historical feature observations.' }),
    } as Response);

    useRecommendationStore.setState({
      recommendationId: 'rec-uuid-1',
      status: 'COMPLETED',
      selectedPortfolioId: 1,
    });

    render(
      <MemoryRouter>
        <Explainability />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Unable to Load Explanation/i)).toBeInTheDocument();
      expect(
        screen.getByText(/Insufficient historical feature observations/i)
      ).toBeInTheDocument();
    });
  });

  it('renders SHAP attributions, importance ranking, explanations, and recommendation context', async () => {
    globalThis.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => mockExplanationPayload,
    } as Response);

    useRecommendationStore.setState({
      recommendationId: 'rec-uuid-1',
      status: 'COMPLETED',
      selectedPortfolioId: 1,
    });

    render(
      <MemoryRouter>
        <Explainability />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Recommendation ID: rec-uuid-1/i)).toBeInTheDocument();
      expect(screen.getAllByText(/Momentum \(RSI-14\)/i).length).toBeGreaterThan(0);
      expect(screen.getByText(/\+0\.0820/)).toBeInTheDocument();
      expect(
        screen.getByText(/This portfolio was selected for a Moderate risk profile/i)
      ).toBeInTheDocument();
      expect(
        screen.getByText(/achieved an evaluation score of 0\.1840 above baseline 0\.1120/i)
      ).toBeInTheDocument();
    });
  });
});
