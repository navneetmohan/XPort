import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from './App';
import { useAuthStore } from './stores/useAuthStore';
import { useMarketDataStore } from './stores/useMarketDataStore';

describe('XPort Frontend Navigation & Dashboard', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    useAuthStore.getState().loginMock();
    useMarketDataStore.setState({
      pipelineStatus: null,
      activeTask: null,
      isLoading: false,
      isRefreshing: false,
      error: null,
      selectedSymbol: null,
      symbolMarketData: null,
      symbolFeatures: null,
    });

    globalThis.fetch = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes('/health')) {
        return {
          ok: true,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            status: 'ok',
            version: '0.1.0',
            environment: 'test',
            database: 'connected',
            redis: 'connected',
          }),
        } as Response;
      }
      if (url.includes('/market-data/status')) {
        return {
          ok: true,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            status: 'operational',
            total_universe_instruments: 2,
            instruments_with_market_data: 2,
            instruments_with_features: 2,
            total_market_records: 200,
            total_feature_records: 200,
            timestamp: '2026-10-01T10:00:00Z',
            instruments: [
              {
                symbol: 'RELIANCE.NS',
                name: 'Reliance Industries Ltd',
                asset_class: 'stocks',
                is_yahoo_supported: true,
                market_data_records: 100,
                market_latest_date: '2026-10-01',
                features_records: 100,
                features_latest_date: '2026-10-01',
                has_market_data: true,
                has_features: true,
              },
              {
                symbol: 'TCS.NS',
                name: 'Tata Consultancy Services Ltd',
                asset_class: 'stocks',
                is_yahoo_supported: true,
                market_data_records: 100,
                market_latest_date: '2026-10-01',
                features_records: 100,
                features_latest_date: '2026-10-01',
                has_market_data: true,
                has_features: true,
              },
            ],
          }),
        } as Response;
      }
      if (url.endsWith('/recommendations')) {
        return {
          ok: true,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            task_id: 'task-rec-1',
            recommendation_id: 'rec-1',
            status: 'PENDING',
          }),
        } as Response;
      }
      if (url.includes('/recommendations/rec-1')) {
        return {
          ok: true,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            recommendation_id: 'rec-1',
            task_id: 'task-rec-1',
            status: 'COMPLETED',
            result_data: {
              algorithm: 'NSGA-II',
              num_solutions: 2,
              pareto_portfolios: [
                {
                  portfolio_id: 1,
                  weights: { 'RELIANCE.NS': 0.6, 'TCS.NS': 0.4 },
                  metrics: {
                    expected_return: 0.18,
                    volatility: 0.12,
                    liquidity_score: 0.95,
                    sharpe_ratio: 1.08,
                  },
                },
                {
                  portfolio_id: 2,
                  weights: { 'RELIANCE.NS': 0.3, 'TCS.NS': 0.7 },
                  metrics: {
                    expected_return: 0.14,
                    volatility: 0.09,
                    liquidity_score: 0.92,
                    sharpe_ratio: 1.0,
                  },
                },
              ],
            },
          }),
        } as Response;
      }
      return {
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ status: 'ok', data: [] }),
      } as Response;
    });
  });

  it('renders application brand, dashboard header, and navigation links', async () => {
    render(<App />);
    expect(screen.getByText('XPort')).toBeInTheDocument();
    expect(screen.getByText('Dashboard')).toBeInTheDocument();
    expect(screen.getByText('Explainability')).toBeInTheDocument();
    expect(screen.getByText('Backtesting')).toBeInTheDocument();
    expect(screen.getByText('What-if')).toBeInTheDocument();
    expect(screen.getByText('Profile')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Portfolio Overview')).toBeInTheDocument();
      expect(screen.getByText('v0.1.0')).toBeInTheDocument();
    });
  });

  it('renders ethical decision-support disclaimer banner', async () => {
    render(<App />);
    await waitFor(() => {
      expect(
        screen.getByText(/Ethical AI & Decision-Support Notice:/i)
      ).toBeInTheDocument();
    });
  });

  it('navigates across routes and toggles theme', async () => {
    render(<App />);

    fireEvent.click(screen.getByText('Explainability'));
    expect(screen.getByText('Explainability & Feature Contributions')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Backtesting'));
    expect(screen.getByText('Historical Backtesting')).toBeInTheDocument();

    fireEvent.click(screen.getByText('What-if'));
    expect(screen.getByText('What-if Scenario Simulator')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Profile'));
    expect(screen.getByText('Investor Profile Setup')).toBeInTheDocument();

    const themeBtn = screen.getByLabelText(/Switch to dark theme/i);
    fireEvent.click(themeBtn);
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');

    fireEvent.click(screen.getByText('Dashboard'));
    await waitFor(() => {
      expect(screen.getByText('Portfolio Overview')).toBeInTheDocument();
    });
  });

  it('triggers recommendation generation and renders Pareto solutions', async () => {
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('RELIANCE.NS')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Generate Recommendation/i }));

    await waitFor(() => {
      expect(screen.getByText('Optimization Completed')).toBeInTheDocument();
      expect(screen.getByText('2 non-dominated solutions')).toBeInTheDocument();
      expect(screen.getByText('Portfolio #1')).toBeInTheDocument();
    });
  });
});
