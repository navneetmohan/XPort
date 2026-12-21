import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  BarChart2,
  Info,
  Play,
  TrendingDown,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useBacktestingStore } from '../stores/useBacktestingStore';
import { useRecommendationStore } from '../stores/useRecommendationStore';

const formatPct = (val: number | null | undefined): string =>
  val === null || val === undefined ? 'N/A' : `${(val * 100).toFixed(2)}%`;

const formatNum = (val: number | null | undefined, digits = 2): string =>
  val === null || val === undefined ? 'N/A' : val.toFixed(digits);

export const Backtesting: React.FC = () => {
  const {
    recommendationId,
    status: recStatus,
    resultData,
    selectedPortfolioId,
    selectPortfolio,
  } = useRecommendationStore();

  const {
    isSubmitting,
    isPolling,
    error,
    activeBacktest,
    history,
    runBacktest,
    loadHistory,
    selectBacktest,
    reset: resetBacktest,
  } = useBacktestingStore();

  const paretoPortfolios = resultData?.pareto_portfolios ?? [];
  const effectivePortfolioId =
    selectedPortfolioId ??
    resultData?.recommended_portfolio_id ??
    paretoPortfolios[0]?.portfolio_id ??
    null;

  const [startDate, setStartDate] = useState('2025-01-01');
  const [endDate, setEndDate] = useState('2026-09-01');
  const [initialInvestment, setInitialInvestment] = useState(100000);
  const [benchmarkSymbol, setBenchmarkSymbol] = useState('NIFTYBEES.NS');
  const [transactionCost, setTransactionCost] = useState(0.001);
  const [rebalancingFrequency, setRebalancingFrequency] = useState<'none' | 'monthly' | 'quarterly'>('none');

  useEffect(() => {
    if (recommendationId && recStatus === 'COMPLETED') {
      if (activeBacktest && activeBacktest.recommendation_id !== recommendationId) {
        resetBacktest();
      }
      loadHistory(recommendationId);
    }
  }, [recommendationId, recStatus, activeBacktest, resetBacktest, loadHistory]);

  const handleRunBacktest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recommendationId) return;
    await runBacktest(recommendationId, {
      portfolio_id: effectivePortfolioId,
      start_date: startDate,
      end_date: endDate,
      initial_investment: Number(initialInvestment),
      benchmark_symbol: benchmarkSymbol.trim() || null,
      transaction_cost: Number(transactionCost),
      rebalancing_frequency: rebalancingFrequency,
    });
  };

  const valueHistory = activeBacktest?.portfolio_value_history ?? [];
  const dailyReturns = activeBacktest?.daily_returns ?? [];
  const benchMetrics = activeBacktest?.benchmark_metrics;
  const hasCompletedRec = Boolean(recommendationId && recStatus === 'COMPLETED');

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '1.35rem' }}>
      {/* Header */}
      <div className="card" style={{ padding: '1.15rem 1.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.35rem', flexWrap: 'wrap' }}>
          <span className="badge badge-blue">Simulation (UI-05)</span>
          {activeBacktest && (
            <span
              className={`badge ${
                activeBacktest.status === 'COMPLETED'
                  ? 'badge-emerald'
                  : activeBacktest.status === 'FAILED'
                  ? 'badge-rose'
                  : 'badge-indigo'
              }`}
            >
              Status: {activeBacktest.status}
            </span>
          )}
        </div>
        <h1 style={{ fontSize: '1.35rem', fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--text-primary)' }}>
          Historical Backtesting
        </h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.84rem', marginTop: '0.2rem' }}>
          Evaluate how recommended Pareto-optimal portfolio allocations perform across historical market data with transaction-cost and benchmark analysis.
        </p>
      </div>

      {/* Empty State when no completed recommendation */}
      {!hasCompletedRec && (
        <div className="card" style={{ padding: '2rem 1.5rem', textAlign: 'center' }}>
          <BarChart2 size={28} color="var(--primary)" style={{ margin: '0 auto 0.65rem' }} />
          <h2 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.35rem' }}>
            No Completed Portfolio Recommendation Selected
          </h2>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', maxWidth: 520, margin: '0 auto 1rem' }}>
            Run an NSGA-II portfolio optimization on the Dashboard first to backtest a Pareto-optimal portfolio against historical market prices.
          </p>
          <Link to="/" className="btn btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
            Go to Dashboard
          </Link>
        </div>
      )}

      {/* Configuration Form */}
      {hasCompletedRec && (
        <form onSubmit={handleRunBacktest} className="card" style={{ padding: '1.25rem 1.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
            <h2 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              Backtest Configuration
            </h2>
            <span className="font-mono" style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              Recommendation: {recommendationId}
            </span>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
              gap: '0.85rem',
            }}
          >
            <div>
              <label htmlFor="bt-portfolio" style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                Pareto Portfolio
              </label>
              <select
                id="bt-portfolio"
                value={effectivePortfolioId ?? ''}
                onChange={(e) => selectPortfolio(Number(e.target.value))}
                style={{ width: '100%', padding: '0.45rem 0.6rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)', background: 'var(--bg-main)', color: 'var(--text-primary)' }}
              >
                {paretoPortfolios.map((p) => (
                  <option key={p.portfolio_id} value={p.portfolio_id}>
                    Portfolio #{p.portfolio_id}
                    {p.portfolio_id === resultData?.recommended_portfolio_id ? ' (Recommended)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="bt-start-date" style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                Start Date
              </label>
              <input
                id="bt-start-date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                required
                style={{ width: '100%', padding: '0.45rem 0.6rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)', background: 'var(--bg-main)', color: 'var(--text-primary)' }}
              />
            </div>

            <div>
              <label htmlFor="bt-end-date" style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                End Date
              </label>
              <input
                id="bt-end-date"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                required
                style={{ width: '100%', padding: '0.45rem 0.6rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)', background: 'var(--bg-main)', color: 'var(--text-primary)' }}
              />
            </div>

            <div>
              <label htmlFor="bt-capital" style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                Initial Investment (₹)
              </label>
              <input
                id="bt-capital"
                type="number"
                min={1000}
                step={1000}
                value={initialInvestment}
                onChange={(e) => setInitialInvestment(Number(e.target.value))}
                required
                style={{ width: '100%', padding: '0.45rem 0.6rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)', background: 'var(--bg-main)', color: 'var(--text-primary)' }}
              />
            </div>

            <div>
              <label htmlFor="bt-benchmark" style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                Benchmark Symbol
              </label>
              <input
                id="bt-benchmark"
                type="text"
                value={benchmarkSymbol}
                onChange={(e) => setBenchmarkSymbol(e.target.value)}
                placeholder="NIFTYBEES.NS"
                style={{ width: '100%', padding: '0.45rem 0.6rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)', background: 'var(--bg-main)', color: 'var(--text-primary)' }}
              />
            </div>

            <div>
              <label htmlFor="bt-cost" style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                Transaction Cost (Fraction)
              </label>
              <input
                id="bt-cost"
                type="number"
                min={0}
                max={0.1}
                step={0.0005}
                value={transactionCost}
                onChange={(e) => setTransactionCost(Number(e.target.value))}
                style={{ width: '100%', padding: '0.45rem 0.6rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)', background: 'var(--bg-main)', color: 'var(--text-primary)' }}
              />
            </div>

            <div>
              <label htmlFor="bt-rebalance" style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                Rebalancing
              </label>
              <select
                id="bt-rebalance"
                value={rebalancingFrequency}
                onChange={(e) => setRebalancingFrequency(e.target.value as 'none' | 'monthly' | 'quarterly')}
                style={{ width: '100%', padding: '0.45rem 0.6rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)', background: 'var(--bg-main)', color: 'var(--text-primary)' }}
              >
                <option value="none">None (Buy &amp; Hold)</option>
                <option value="monthly">Monthly</option>
                <option value="quarterly">Quarterly</option>
              </select>
            </div>
          </div>

          <div style={{ marginTop: '1rem', display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={isSubmitting || isPolling}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}
            >
              <Play size={15} />
              {isSubmitting || isPolling ? 'Running Backtest...' : 'Run Historical Backtest'}
            </button>
          </div>
        </form>
      )}

      {/* Error State */}
      {error && (
        <div
          className="card"
          role="alert"
          style={{
            padding: '1rem 1.25rem',
            borderColor: 'var(--accent-rose)',
            display: 'flex',
            alignItems: 'center',
            gap: '0.6rem',
          }}
        >
          <AlertCircle size={18} color="var(--accent-rose)" />
          <span style={{ fontSize: '0.84rem', color: 'var(--text-primary)' }}>{error}</span>
        </div>
      )}

      {/* Completed Backtest Results */}
      {activeBacktest && activeBacktest.status === 'COMPLETED' && (
        <>
          {/* KPI Metric Cards */}
          <div className="kpi-grid">
            <div className="card" style={{ padding: '1rem 1.15rem' }}>
              <div style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-muted)' }}>Final Portfolio Value</div>
              <div className="tabular-nums" style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '0.2rem' }}>
                ₹{(activeBacktest.final_portfolio_value ?? 0).toLocaleString()}
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                Initial: ₹{activeBacktest.initial_investment.toLocaleString()}
              </div>
            </div>

            <div className="card" style={{ padding: '1rem 1.15rem' }}>
              <div style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-muted)' }}>Total Return / CAGR</div>
              <div className="tabular-nums" style={{ fontSize: '1.25rem', fontWeight: 700, color: (activeBacktest.total_return ?? 0) >= 0 ? 'var(--accent-emerald)' : 'var(--accent-rose)', marginTop: '0.2rem' }}>
                {formatPct(activeBacktest.total_return)}
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                CAGR: {formatPct(activeBacktest.cagr)}
              </div>
            </div>

            <div className="card" style={{ padding: '1rem 1.15rem' }}>
              <div style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-muted)' }}>Volatility &amp; Drawdown</div>
              <div className="tabular-nums" style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--accent-rose)', marginTop: '0.2rem' }}>
                {formatPct(activeBacktest.max_drawdown)}
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                Ann. Vol: {formatPct(activeBacktest.annualized_volatility)}
              </div>
            </div>

            <div className="card" style={{ padding: '1rem 1.15rem' }}>
              <div style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-muted)' }}>Sharpe / Sortino</div>
              <div className="tabular-nums" style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--primary)', marginTop: '0.2rem' }}>
                {formatNum(activeBacktest.sharpe_ratio)}
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                Sortino: {formatNum(activeBacktest.sortino_ratio)}
              </div>
            </div>
          </div>

          {/* Benchmark Summary Banner */}
          {benchMetrics && (
            <div className="card" style={{ padding: '0.95rem 1.25rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Activity size={17} color="var(--primary)" />
                <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  Benchmark ({benchMetrics.symbol})
                </span>
              </div>
              {benchMetrics.available ? (
                <div style={{ display: 'flex', gap: '1.25rem', flexWrap: 'wrap', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                  <span>Total Return: <strong>{formatPct(benchMetrics.total_return)}</strong></span>
                  <span>CAGR: <strong>{formatPct(benchMetrics.cagr)}</strong></span>
                  <span>Max Drawdown: <strong>{formatPct(benchMetrics.max_drawdown)}</strong></span>
                  <span>Excess Return: <strong>{formatPct(benchMetrics.excess_return)}</strong></span>
                </div>
              ) : (
                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  {benchMetrics.reason || 'Benchmark data unavailable for this window.'}
                </span>
              )}
            </div>
          )}

          {/* Charts Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '1.25rem' }}>
            {/* Portfolio Value vs Benchmark */}
            <div className="card" style={{ padding: '1.25rem 1.4rem' }}>
              <h2 style={{ fontSize: '0.95rem', fontWeight: 700, marginBottom: '0.75rem' }}>
                Portfolio Value Trajectory
              </h2>
              <div style={{ height: 250 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={valueHistory}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} minTickGap={25} />
                    <YAxis tick={{ fontSize: 11, fill: 'var(--text-muted)' }} width={70} />
                    <Tooltip />
                    <Legend />
                    <Line type="monotone" dataKey="value" name="Portfolio (₹)" stroke="var(--primary)" dot={false} strokeWidth={2} />
                    {benchMetrics?.available && (
                      <Line type="monotone" dataKey="benchmark_value" name={`Benchmark (${benchMetrics.symbol})`} stroke="var(--text-muted)" dot={false} strokeDasharray="4 4" />
                    )}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Drawdown Chart */}
            <div className="card" style={{ padding: '1.25rem 1.4rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.75rem' }}>
                <TrendingDown size={16} color="var(--accent-rose)" />
                <h2 style={{ fontSize: '0.95rem', fontWeight: 700 }}>Drawdown Over Time</h2>
              </div>
              <div style={{ height: 250 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={valueHistory}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} minTickGap={25} />
                    <YAxis tickFormatter={(v) => `${(Number(v) * 100).toFixed(0)}%`} tick={{ fontSize: 11, fill: 'var(--text-muted)' }} width={50} />
                    <Tooltip formatter={(v) => `${(Number(v) * 100).toFixed(2)}%`} />
                    <ReferenceLine y={0} stroke="var(--border-strong)" />
                    <Area type="monotone" dataKey="drawdown" name="Drawdown" stroke="var(--accent-rose)" fill="var(--accent-rose)" fillOpacity={0.2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Daily Returns Chart */}
          <div className="card" style={{ padding: '1.25rem 1.4rem' }}>
            <h2 style={{ fontSize: '0.95rem', fontWeight: 700, marginBottom: '0.75rem' }}>
              Daily Portfolio Returns
            </h2>
            <div style={{ height: 210 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dailyReturns}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} minTickGap={25} />
                  <YAxis tickFormatter={(v) => `${(Number(v) * 100).toFixed(1)}%`} tick={{ fontSize: 11, fill: 'var(--text-muted)' }} width={52} />
                  <Tooltip formatter={(v) => `${(Number(v) * 100).toFixed(3)}%`} />
                  <ReferenceLine y={0} stroke="var(--border-strong)" />
                  <Bar dataKey="return" name="Daily Return">
                    {dailyReturns.map((entry, idx) => (
                      <Cell
                        key={idx}
                        fill={entry.return >= 0 ? 'var(--accent-emerald)' : 'var(--accent-rose)'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Methodology & Limitations */}
          {activeBacktest.additional_metrics && (
            <div className="card" style={{ padding: '1rem 1.25rem', background: 'var(--bg-main)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.4rem' }}>
                <Info size={15} color="var(--primary)" />
                <span style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  Methodology, Assumptions &amp; Limitations ({activeBacktest.evaluation_mode})
                </span>
              </div>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                {activeBacktest.additional_metrics.methodology_note}
              </p>
              <div style={{ display: 'flex', gap: '1.25rem', flexWrap: 'wrap', marginTop: '0.5rem', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                <span>Trading Days: {activeBacktest.additional_metrics.trading_days}</span>
                <span>Rebalances: {activeBacktest.additional_metrics.rebalance_count}</span>
                <span>Total Tx Costs: ₹{activeBacktest.additional_metrics.total_transaction_costs?.toLocaleString()}</span>
              </div>
            </div>
          )}
        </>
      )}

      {/* Historical Backtest Runs */}
      {history.length > 0 && (
        <div className="card" style={{ padding: '1.15rem 1.4rem' }}>
          <h2 style={{ fontSize: '0.95rem', fontWeight: 700, marginBottom: '0.65rem' }}>
            Saved Backtest Runs ({history.length})
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
            {history.map((bt) => (
              <button
                key={bt.backtest_id}
                type="button"
                onClick={() => selectBacktest(bt)}
                style={{
                  textAlign: 'left',
                  padding: '0.55rem 0.75rem',
                  borderRadius: 'var(--radius-sm)',
                  border: activeBacktest?.backtest_id === bt.backtest_id ? '1px solid var(--primary)' : '1px solid var(--border-color)',
                  background: 'var(--bg-main)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: '0.8rem',
                  color: 'var(--text-primary)',
                }}
              >
                <span>
                  Portfolio #{bt.selected_portfolio_id} · {bt.start_date} → {bt.end_date} ({bt.rebalancing_frequency})
                </span>
                <span className="font-mono">
                  {bt.status} {bt.total_return != null ? `· ${formatPct(bt.total_return)}` : ''}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
