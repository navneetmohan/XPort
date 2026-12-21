import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import MarketDataPipelineView from './MarketDataPipelineView';
import * as marketDataService from '../services/marketDataService';
import { useMarketDataStore } from '../stores/useMarketDataStore';

vi.mock('../services/marketDataService', () => ({
  fetchPipelineStatus: vi.fn(),
  triggerMarketDataRefresh: vi.fn(),
  fetchTaskStatus: vi.fn(),
  fetchSymbolMarketData: vi.fn(),
  fetchSymbolFeatures: vi.fn(),
}));

const sampleStatus = {
  status: 'operational',
  total_universe_instruments: 3,
  instruments_with_market_data: 2,
  instruments_with_features: 2,
  total_market_records: 1250,
  total_feature_records: 1200,
  timestamp: '2026-09-30T10:00:00Z',
  instruments: [
    {
      symbol: 'RELIANCE.NS',
      name: 'Reliance Industries Ltd',
      asset_class: 'stocks',
      is_yahoo_supported: true,
      market_data_records: 500,
      market_earliest_date: '2024-09-30',
      market_latest_date: '2026-09-30',
      features_records: 500,
      features_latest_date: '2026-09-30',
      has_market_data: true,
      has_features: true,
    },
    {
      symbol: 'GOLDBEES.NS',
      name: 'Nippon India ETF Gold BeES',
      asset_class: 'gold',
      is_yahoo_supported: true,
      market_data_records: 750,
      market_earliest_date: '2023-09-30',
      market_latest_date: '2026-09-30',
      features_records: 700,
      features_latest_date: '2026-09-30',
      has_market_data: true,
      has_features: true,
    },
    {
      symbol: 'INR_CASH',
      name: 'Indian Rupee Cash Reserve',
      asset_class: 'cash',
      is_yahoo_supported: false,
      market_data_records: 0,
      features_records: 0,
      has_market_data: false,
      has_features: false,
    },
  ],
};

describe('MarketDataPipelineView Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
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
  });

  it('renders pipeline title, metrics, and supports search & asset-class filtering', async () => {
    vi.mocked(marketDataService.fetchPipelineStatus).mockResolvedValue(sampleStatus);

    render(<MarketDataPipelineView />);

    expect(
      screen.getByText('Market Data & Feature Engineering Pipeline')
    ).toBeInTheDocument();
    expect(screen.getByText('Refresh Market Pipeline')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('RELIANCE.NS')).toBeInTheDocument();
      expect(screen.getByText('GOLDBEES.NS')).toBeInTheDocument();
      expect(screen.getByText('INR_CASH')).toBeInTheDocument();
    });

    // Filter by asset class pill
    fireEvent.click(screen.getByRole('button', { name: /Gold \(1\)/i }));
    expect(screen.getByText('GOLDBEES.NS')).toBeInTheDocument();
    expect(screen.queryByText('RELIANCE.NS')).not.toBeInTheDocument();

    // Reset to All and test search
    fireEvent.click(screen.getByRole('button', { name: /All \(3\)/i }));
    const searchInput = screen.getByLabelText('Search instruments');
    fireEvent.change(searchInput, { target: { value: 'nonexistent-ticker' } });
    expect(screen.getByText('No instruments match your filter')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByText('RELIANCE.NS')).toBeInTheDocument();
  });

  it('opens instrument inspector and switches between OHLCV and Features tabs', async () => {
    vi.mocked(marketDataService.fetchPipelineStatus).mockResolvedValue(sampleStatus);
    vi.mocked(marketDataService.fetchSymbolMarketData).mockResolvedValue({
      total: 1,
      page: 1,
      pageSize: 10,
      data: [
        {
          id: 1,
          symbol: 'RELIANCE.NS',
          date: '2026-09-30',
          open: 2900,
          high: 2950,
          low: 2880,
          close: 2940,
          adj_close: 2940,
          volume: 1000000,
        },
      ],
    });
    vi.mocked(marketDataService.fetchSymbolFeatures).mockResolvedValue({
      symbol: 'RELIANCE.NS',
      total: 1,
      page: 1,
      pageSize: 10,
      data: [
        {
          id: 1,
          symbol: 'RELIANCE.NS',
          date: '2026-09-30',
          sma_20: 2910,
          sma_50: 2870,
          ema_20: 2915,
          ema_50: 2875,
          rsi_14: 58.4,
          macd: 12.1,
          macd_signal: 10.5,
          daily_return: 0.012,
        },
      ],
    });

    render(<MarketDataPipelineView />);

    await waitFor(() => {
      expect(screen.getByText('RELIANCE.NS')).toBeInTheDocument();
    });

    const inspectButtons = screen.getAllByRole('button', { name: /Inspect/i });
    fireEvent.click(inspectButtons[0]);

    await waitFor(() => {
      expect(screen.getByText(/Inspect Instrument:/i)).toBeInTheDocument();
      expect(screen.getAllByText('2940.00').length).toBeGreaterThan(0);
    });

    fireEvent.click(
      screen.getByRole('button', { name: /Engineered Features/i })
    );
    expect(screen.getByText('+1.20%')).toBeInTheDocument();
  });

  it('displays error state and retries loading status', async () => {
    vi.mocked(marketDataService.fetchPipelineStatus).mockRejectedValueOnce(
      new Error('Backend connection refused')
    );

    render(<MarketDataPipelineView />);

    await waitFor(() => {
      expect(screen.getByText('Backend connection refused')).toBeInTheDocument();
      expect(screen.getByText('Unable to load instrument universe')).toBeInTheDocument();
    });

    vi.mocked(marketDataService.fetchPipelineStatus).mockResolvedValueOnce(sampleStatus);
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    await waitFor(() => {
      expect(screen.getByText('RELIANCE.NS')).toBeInTheDocument();
    });
  });
});
