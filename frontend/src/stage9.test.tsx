import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

import { useRecommendationStore } from './stores/useRecommendationStore';
import { useBacktestingStore } from './stores/useBacktestingStore';
import { useWhatIfStore } from './stores/useWhatIfStore';
import { Backtesting } from './pages/Backtesting';
import { WhatIf } from './pages/WhatIf';

const completedRecommendationResult = {
  status: 'success',
  recommended_portfolio_id: 1,
  num_solutions: 1,
  pareto_portfolios: [
    {
      portfolio_id: 1,
      weights: { 'RELIANCE.NS': 0.6, 'TCS.NS': 0.4 },
      allocated_amounts: { 'RELIANCE.NS': 60000, 'TCS.NS': 40000 },
      metrics: {
        expected_return: 0.16,
        real_return: 0.1,
        volatility: 0.18,
        liquidity_score: 0.85,
        sharpe_ratio: 0.61,
        inflation_rate: 0.06,
      },
      objectives: {
        neg_expected_return: -0.16,
        volatility: 0.18,
        neg_liquidity_score: -0.85,
      },
      constraints_satisfied: true,
    },
  ],
};

const completedBacktestPayload = {
  backtest_id: 'bt-1',
  recommendation_id: 'rec-1',
  selected_portfolio_id: '1',
  status: 'COMPLETED',
  start_date: '2026-01-01',
  end_date: '2026-03-01',
  initial_investment: 100000,
  final_portfolio_value: 112500,
  total_return: 0.125,
  cagr: 0.24,
  annualized_volatility: 0.14,
  sharpe_ratio: 1.35,
  sortino_ratio: 1.85,
  max_drawdown: -0.045,
  benchmark_symbol: 'NIFTYBEES.NS',
  benchmark_metrics: {
    available: true,
    symbol: 'NIFTYBEES.NS',
    total_return: 0.08,
    cagr: 0.15,
    max_drawdown: -0.06,
    excess_return: 0.045,
  },
  transaction_cost: 0.001,
  rebalancing_frequency: 'none',
  evaluation_mode: 'historical_in_sample',
  additional_metrics: {
    trading_days: 40,
    rebalance_count: 0,
    total_transaction_costs: 100,
    methodology_note: 'Historical in-sample simulation.',
  },
  portfolio_value_history: [
    { date: '2026-01-02', value: 101000, drawdown: 0, benchmark_value: 100500 },
    { date: '2026-01-03', value: 112500, drawdown: 0, benchmark_value: 108000 },
  ],
  daily_returns: [
    { date: '2026-01-02', return: 0.01, benchmark_return: 0.005 },
    { date: '2026-01-03', return: 0.02, benchmark_return: 0.01 },
  ],
};

const completedWhatIfPayload = {
  scenario_id: 'scen-1',
  parent_recommendation_id: 'rec-1',
  scenario_name: 'Aggressive Growth Test',
  status: 'COMPLETED',
  selected_portfolio_id: 1,
  comparison: {
    original_portfolio_id: 1,
    scenario_portfolio_id: 1,
    original_pareto_count: 1,
    scenario_pareto_count: 2,
    metric_diffs: {
      expected_return: { original: 0.16, scenario: 0.2, absolute_diff: 0.04, percent_diff: 25 },
      volatility: { original: 0.18, scenario: 0.22, absolute_diff: 0.04, percent_diff: 22.22 },
    },
    allocation_diffs: [
      { symbol: 'RELIANCE.NS', original_weight: 0.6, scenario_weight: 0.75, weight_diff: 0.15 },
      { symbol: 'TCS.NS', original_weight: 0.4, scenario_weight: 0.25, weight_diff: -0.15 },
    ],
    tradeoff_note: 'Higher return accompanies higher volatility.',
  },
};

describe('Stage 9 Backtesting & What-If Frontend Integration', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useRecommendationStore.getState().reset();
    useBacktestingStore.getState().reset();
    useWhatIfStore.getState().reset();
  });

  it('Backtesting submits configuration and renders completed metrics', async () => {
    globalThis.fetch = vi
      .fn()
      // Initial loadHistory
      .mockResolvedValueOnce({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ recommendation_id: 'rec-1', total: 0, backtests: [] }),
      } as Response)
      // POST backtest
      .mockResolvedValueOnce({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => completedBacktestPayload,
      } as Response)
      // Refresh loadHistory
      .mockResolvedValueOnce({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ recommendation_id: 'rec-1', total: 1, backtests: [completedBacktestPayload] }),
      } as Response);

    useRecommendationStore.setState({
      recommendationId: 'rec-1',
      status: 'COMPLETED',
      selectedPortfolioId: 1,
      resultData: completedRecommendationResult,
    });

    render(
      <MemoryRouter>
        <Backtesting />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /Run Historical Backtest/i }));

    await waitFor(() => {
      expect(screen.getAllByText(/1,?12,500/).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/12\.50%/).length).toBeGreaterThan(0);
      expect(screen.getByText(/1\.35/)).toBeInTheDocument();
      expect(screen.getByText(/Saved Backtest Runs \(1\)/i)).toBeInTheDocument();
    });
  });

  it('Backtesting displays error alert when API fails', async () => {
    globalThis.fetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ recommendation_id: 'rec-1', total: 0, backtests: [] }),
      } as Response)
      .mockResolvedValueOnce({
        ok: false,
        status: 422,
        statusText: 'Unprocessable Entity',
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ detail: 'start_date must be strictly before end_date.' }),
      } as Response);

    useRecommendationStore.setState({
      recommendationId: 'rec-1',
      status: 'COMPLETED',
      selectedPortfolioId: 1,
      resultData: completedRecommendationResult,
    });

    render(
      <MemoryRouter>
        <Backtesting />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /Run Historical Backtest/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        /start_date must be strictly before end_date/i
      );
    });
  });

  it('WhatIf submits modified parameters and renders comparison + history', async () => {
    globalThis.fetch = vi
      .fn()
      // Initial loadScenarios
      .mockResolvedValueOnce({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ recommendation_id: 'rec-1', total: 0, scenarios: [] }),
      } as Response)
      // POST whatif
      .mockResolvedValueOnce({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => completedWhatIfPayload,
      } as Response)
      // Refresh loadScenarios
      .mockResolvedValueOnce({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ recommendation_id: 'rec-1', total: 1, scenarios: [completedWhatIfPayload] }),
      } as Response);

    useRecommendationStore.setState({
      recommendationId: 'rec-1',
      status: 'COMPLETED',
      selectedPortfolioId: 1,
      resultData: completedRecommendationResult,
    });

    render(
      <MemoryRouter>
        <WhatIf />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Aggressive' }));
    fireEvent.click(screen.getByRole('button', { name: /Run What-If Simulation/i }));

    await waitFor(() => {
      expect(screen.getByText(/Scenario History \(1\)/i)).toBeInTheDocument();
      expect(screen.getByText(/Higher return accompanies higher volatility/i)).toBeInTheDocument();
      expect(screen.getByText(/16\.00% → 20\.00%/i)).toBeInTheDocument();
    });
  });
});
