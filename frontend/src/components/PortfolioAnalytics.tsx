import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  PieChart as PieChartIcon,
  TrendingUp,
  SlidersHorizontal,
  Sparkles,
  Activity,
  CheckCircle2,
  ArrowUpRight,
} from 'lucide-react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  CartesianGrid,
  Legend,
  ZAxis,
} from 'recharts';
import { InvestorProfile } from '../types';

export interface BackendParetoPortfolio {
  portfolio_id: number;
  weights: Record<string, number>;
  metrics: {
    expected_return: number;
    volatility: number;
    liquidity_score?: number;
    sharpe_ratio: number;
  };
}

export interface OptimizationRunData {
  algorithm?: string;
  population_size?: number;
  generations?: number;
  num_solutions?: number;
  pareto_portfolios: BackendParetoPortfolio[];
}

interface PortfolioAnalyticsProps {
  profile: InvestorProfile;
  optimizationData: OptimizationRunData | null;
  selectedPortfolioId: number | null;
  onSelectPortfolio: (portfolioId: number) => void;
  isGenerating: boolean;
}

const ALLOCATION_COLORS = [
  '#2563EB',
  '#0284C7',
  '#4F46E5',
  '#0EA5E9',
  '#64748B',
  '#3B82F6',
  '#1D4ED8',
  '#475569',
];

export const PortfolioAnalytics: React.FC<PortfolioAnalyticsProps> = ({
  profile,
  optimizationData,
  selectedPortfolioId,
  onSelectPortfolio,
  isGenerating,
}) => {
  const portfolios = optimizationData?.pareto_portfolios ?? [];

  const activePortfolio = useMemo(() => {
    if (portfolios.length === 0) return null;
    return (
      portfolios.find((p) => p.portfolio_id === selectedPortfolioId) ??
      portfolios[0]
    );
  }, [portfolios, selectedPortfolioId]);

  const allocationEntries = useMemo(() => {
    if (!activePortfolio) return [];
    return Object.entries(activePortfolio.weights)
      .filter(([, weight]) => weight > 0.0001)
      .sort((a, b) => b[1] - a[1])
      .map(([symbol, weight], index) => ({
        symbol,
        weight,
        percent: Number((weight * 100).toFixed(2)),
        color: ALLOCATION_COLORS[index % ALLOCATION_COLORS.length],
      }));
  }, [activePortfolio]);

  const scatterPoints = useMemo(() => {
    return portfolios.map((p) => ({
      portfolio_id: p.portfolio_id,
      volatilityPct: Number((p.metrics.volatility * 100).toFixed(2)),
      returnPct: Number((p.metrics.expected_return * 100).toFixed(2)),
      sharpe: p.metrics.sharpe_ratio,
      liquidity: p.metrics.liquidity_score ?? null,
      isSelected: activePortfolio?.portfolio_id === p.portfolio_id,
    }));
  }, [portfolios, activePortfolio]);

  const selectedPoints = useMemo(
    () => scatterPoints.filter((p) => p.isSelected),
    [scatterPoints]
  );
  const otherPoints = useMemo(
    () => scatterPoints.filter((p) => !p.isSelected),
    [scatterPoints]
  );

  const visibleUniverse = profile.preferredUniverse.slice(0, 5);
  const hiddenUniverseCount = Math.max(0, profile.preferredUniverse.length - visibleUniverse.length);

  return (
    <section className="analytics-grid">
      {/* Card 1: Investment Profile */}
      <div className="card col-span-5" style={{ padding: '1.35rem 1.5rem', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '1rem' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
            <div>
              <h2 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                Investment Profile
              </h2>
              <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '0.1rem' }}>
                Active constraints guiding optimization
              </p>
            </div>
            <Link
              to="/profile"
              className="btn-ghost"
              style={{ fontSize: '0.78rem', color: 'var(--primary)', fontWeight: 600, padding: '0.3rem 0.55rem' }}
            >
              <span>Edit Profile</span>
              <ArrowUpRight size={14} />
            </Link>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0.62rem 0.85rem',
                background: 'var(--bg-main)',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--border-color)',
              }}
            >
              <span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Risk Tolerance</span>
              <span className="badge badge-blue">{profile.riskTolerance}</span>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0.62rem 0.85rem',
                background: 'var(--bg-main)',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--border-color)',
              }}
            >
              <span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Time Horizon</span>
              <span className="tabular-nums" style={{ fontWeight: 600, fontSize: '0.83rem', color: 'var(--text-primary)' }}>
                {profile.investmentHorizon} Years
              </span>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.75rem',
                padding: '0.62rem 0.85rem',
                background: 'var(--bg-main)',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--border-color)',
              }}
            >
              <span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', flexShrink: 0 }}>
                Liquidity &amp; Tax
              </span>
              <span style={{ fontSize: '0.79rem', color: 'var(--text-primary)', fontWeight: 500 }}>
                {profile.liquidityRequirements || '—'} • {profile.taxBracket || '—'}
              </span>
            </div>

            <div
              style={{
                padding: '0.68rem 0.85rem',
                background: 'var(--bg-main)',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--border-color)',
              }}
            >
              <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginBottom: '0.45rem' }}>
                Target Universe ({profile.preferredUniverse.length})
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                {visibleUniverse.map((sym) => (
                  <span key={sym} className="badge badge-neutral font-mono" style={{ fontSize: '0.7rem' }}>
                    {sym}
                  </span>
                ))}
                {hiddenUniverseCount > 0 && (
                  <span className="badge badge-neutral" style={{ fontSize: '0.7rem' }}>
                    +{hiddenUniverseCount} more
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        <div
          style={{
            padding: '0.62rem 0.85rem',
            background: 'var(--primary-subtle)',
            border: '1px solid var(--primary-border)',
            borderRadius: 'var(--radius-sm)',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
          }}
        >
          <CheckCircle2 size={15} color="var(--primary)" style={{ flexShrink: 0 }} />
          <span style={{ fontSize: '0.78rem', color: 'var(--primary)', fontWeight: 600 }}>
            Baseline Investor Profile Active
          </span>
        </div>
      </div>

      {/* Card 2: Portfolio Allocation */}
      <div className="card col-span-7" style={{ padding: '1.35rem 1.5rem', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <h2 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                Portfolio Allocation
              </h2>
              {activePortfolio ? (
                <span className="badge badge-blue font-mono">
                  Portfolio #{activePortfolio.portfolio_id}
                </span>
              ) : (
                <span className="badge badge-neutral">NSGA-II Weights</span>
              )}
            </div>
            <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '0.1rem' }}>
              Optimal long-only asset weights from multi-objective optimization
            </p>
          </div>

          <Link
            to="/explainability"
            className="btn-secondary"
            style={{ padding: '0.38rem 0.75rem', fontSize: '0.77rem' }}
          >
            <Sparkles size={13} color="var(--primary)" />
            <span>View Explanation</span>
          </Link>
        </div>

        {activePortfolio && allocationEntries.length > 0 ? (
          <div className="allocation-split">
            <div style={{ width: '100%', height: 210 }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={allocationEntries}
                    dataKey="percent"
                    nameKey="symbol"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={84}
                    paddingAngle={2}
                    stroke="var(--bg-card)"
                    strokeWidth={2}
                  >
                    {allocationEntries.map((entry) => (
                      <Cell key={entry.symbol} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value) => {
                      const num = Number(value ?? 0);
                      return [`${num.toFixed(1)}%`, 'Weight'];
                    }}
                    contentStyle={{
                      backgroundColor: 'var(--bg-card)',
                      borderColor: 'var(--border-color)',
                      borderRadius: '10px',
                      fontSize: '0.78rem',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
              {allocationEntries.map((item) => (
                <div key={item.symbol} style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.8rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                      <span
                        style={{
                          width: '8px',
                          height: '8px',
                          borderRadius: '2px',
                          background: item.color,
                          flexShrink: 0,
                        }}
                      />
                      <span className="font-mono" style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                        {item.symbol}
                      </span>
                    </div>
                    <span className="tabular-nums" style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                      {item.percent.toFixed(1)}%
                    </span>
                  </div>
                  <div
                    style={{
                      height: '5px',
                      width: '100%',
                      background: 'var(--bg-subtle)',
                      borderRadius: 'var(--radius-full)',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        height: '100%',
                        width: `${Math.min(100, item.percent)}%`,
                        background: item.color,
                        borderRadius: 'var(--radius-full)',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div
            style={{
              minHeight: '210px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-main)',
              border: '1px dashed var(--border-strong)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.55rem',
              padding: '1.5rem',
              textAlign: 'center',
            }}
          >
            <div
              style={{
                width: '2.4rem',
                height: '2.4rem',
                borderRadius: 'var(--radius-md)',
                background: 'var(--primary-subtle)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <PieChartIcon size={20} color="var(--primary)" />
            </div>
            <div style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--text-primary)' }}>
              {isGenerating ? 'Running NSGA-II Optimization...' : 'Allocation Visualization Container'}
            </div>
            <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', maxWidth: '340px' }}>
              {isGenerating
                ? 'Computing optimal asset weights across your market universe.'
                : 'Displays asset weights across Stocks, Mutual Funds, Bonds, Gold, and Cash once you generate a recommendation.'}
            </p>
          </div>
        )}
      </div>

      {/* Card 3: Wide Pareto Frontier Visualization */}
      <div className="card col-span-12" style={{ padding: '1.35rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.75rem',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
              <h2 style={{ fontSize: '1.02rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                Pareto Frontier
              </h2>
              <span className="badge badge-blue">
                {optimizationData?.algorithm || 'NSGA-II'} Space
              </span>
              {portfolios.length > 0 && (
                <span className="badge badge-neutral tabular-nums">
                  {portfolios.length} non-dominated solutions
                </span>
              )}
            </div>
            <p style={{ fontSize: '0.77rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>
              Multi-objective trade-off frontier balancing Expected Return, Annualized Volatility, and Liquidity Score
            </p>
          </div>

          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Link to="/whatif" className="btn-secondary" style={{ padding: '0.38rem 0.75rem', fontSize: '0.77rem' }}>
              <SlidersHorizontal size={13} />
              <span>What-if Simulator</span>
            </Link>
            <Link to="/backtesting" className="btn-secondary" style={{ padding: '0.38rem 0.75rem', fontSize: '0.77rem' }}>
              <TrendingUp size={13} />
              <span>Backtest</span>
            </Link>
          </div>
        </div>

        {scatterPoints.length > 0 ? (
          <div className="pareto-split">
            {/* Wide Chart Canvas */}
            <div
              style={{
                background: 'var(--bg-main)',
                border: '1px solid var(--border-color)',
                borderRadius: 'var(--radius-md)',
                padding: '1rem 1rem 0.5rem 0.5rem',
                minHeight: '300px',
              }}
            >
              <ResponsiveContainer width="100%" height={290}>
                <ScatterChart margin={{ top: 12, right: 20, bottom: 18, left: 6 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
                  <XAxis
                    type="number"
                    dataKey="volatilityPct"
                    name="Volatility"
                    unit="%"
                    tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                    label={{
                      value: 'Annualized Volatility (%)',
                      position: 'insideBottom',
                      offset: -10,
                      style: { fontSize: 11, fill: 'var(--text-secondary)', fontWeight: 500 },
                    }}
                  />
                  <YAxis
                    type="number"
                    dataKey="returnPct"
                    name="Expected Return"
                    unit="%"
                    tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                    label={{
                      value: 'Expected Return (%)',
                      angle: -90,
                      position: 'insideLeft',
                      style: { fontSize: 11, fill: 'var(--text-secondary)', fontWeight: 500 },
                    }}
                  />
                  <ZAxis range={[65, 130]} />
                  <Tooltip
                    cursor={{ strokeDasharray: '3 3', stroke: 'var(--border-strong)' }}
                    content={({ active, payload }) => {
                      if (!active || !payload || payload.length === 0) return null;
                      const pt = payload[0].payload;
                      return (
                        <div
                          style={{
                            background: 'var(--bg-card)',
                            border: '1px solid var(--border-color)',
                            borderRadius: '10px',
                            padding: '0.65rem 0.8rem',
                            fontSize: '0.76rem',
                            boxShadow: 'var(--shadow-hover)',
                          }}
                        >
                          <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.3rem' }}>
                            Portfolio #{pt.portfolio_id}
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem' }}>
                            <span style={{ color: 'var(--text-muted)' }}>Expected Return</span>
                            <span
                              className="tabular-nums"
                              style={{
                                fontWeight: 600,
                                color: pt.returnPct >= 0 ? 'var(--accent-emerald)' : 'var(--accent-rose)',
                              }}
                            >
                              {pt.returnPct >= 0 ? '+' : ''}
                              {pt.returnPct}%
                            </span>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem' }}>
                            <span style={{ color: 'var(--text-muted)' }}>Volatility</span>
                            <span className="tabular-nums" style={{ fontWeight: 600 }}>{pt.volatilityPct}%</span>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem' }}>
                            <span style={{ color: 'var(--text-muted)' }}>Sharpe Ratio</span>
                            <span className="tabular-nums" style={{ fontWeight: 600, color: 'var(--primary)' }}>
                              {pt.sharpe.toFixed(2)}
                            </span>
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '0.76rem', paddingTop: '6px' }} />
                  <Scatter
                    name="Pareto Candidates"
                    data={otherPoints}
                    fill="#93C5FD"
                    stroke="#2563EB"
                    onClick={(point: any) => {
                      if (point?.portfolio_id != null) {
                        onSelectPortfolio(point.portfolio_id);
                      }
                    }}
                    style={{ cursor: 'pointer' }}
                  />
                  <Scatter
                    name="Selected Portfolio"
                    data={selectedPoints}
                    fill="#2563EB"
                    stroke="#1E3A8A"
                  />
                </ScatterChart>
              </ResponsiveContainer>
            </div>

            {/* Selected Solution Summary + Top Candidates */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {activePortfolio && (
                <div
                  style={{
                    padding: '0.9rem 1rem',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-main)',
                    border: '1px solid var(--border-color)',
                  }}
                >
                  <div style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '0.55rem' }}>
                    SELECTED SOLUTION • #{activePortfolio.portfolio_id}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
                    <div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Expected Return</div>
                      <div
                        className="tabular-nums"
                        style={{
                          fontSize: '1.1rem',
                          fontWeight: 700,
                          color:
                            activePortfolio.metrics.expected_return >= 0
                              ? 'var(--accent-emerald)'
                              : 'var(--accent-rose)',
                        }}
                      >
                        {activePortfolio.metrics.expected_return >= 0 ? '+' : ''}
                        {(activePortfolio.metrics.expected_return * 100).toFixed(2)}%
                      </div>
                    </div>
                    <div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Volatility</div>
                      <div className="tabular-nums" style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                        {(activePortfolio.metrics.volatility * 100).toFixed(2)}%
                      </div>
                    </div>
                    <div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Sharpe Ratio</div>
                      <div className="tabular-nums" style={{ fontSize: '0.98rem', fontWeight: 700, color: 'var(--primary)' }}>
                        {activePortfolio.metrics.sharpe_ratio.toFixed(2)}
                      </div>
                    </div>
                    <div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Liquidity Score</div>
                      <div className="tabular-nums" style={{ fontSize: '0.98rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                        {activePortfolio.metrics.liquidity_score != null
                          ? activePortfolio.metrics.liquidity_score.toFixed(3)
                          : '—'}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div
                style={{
                  border: '1px solid var(--border-color)',
                  borderRadius: 'var(--radius-md)',
                  overflow: 'hidden',
                  flex: 1,
                }}
              >
                <div
                  style={{
                    padding: '0.5rem 0.75rem',
                    background: 'var(--bg-table-head)',
                    borderBottom: '1px solid var(--border-color)',
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    color: 'var(--text-muted)',
                    textTransform: 'uppercase',
                    letterSpacing: '0.04em',
                  }}
                >
                  Top Pareto Candidates
                </div>
                <div style={{ maxHeight: '165px', overflowY: 'auto' }}>
                  {portfolios.slice(0, 6).map((p) => {
                    const selected = activePortfolio?.portfolio_id === p.portfolio_id;
                    return (
                      <button
                        type="button"
                        key={p.portfolio_id}
                        onClick={() => onSelectPortfolio(p.portfolio_id)}
                        style={{
                          width: '100%',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '0.5rem 0.75rem',
                          borderBottom: '1px solid var(--border-subtle)',
                          background: selected ? 'var(--primary-subtle)' : 'transparent',
                          fontSize: '0.77rem',
                          textAlign: 'left',
                        }}
                      >
                        <span className="font-mono" style={{ fontWeight: 600, color: selected ? 'var(--primary)' : 'var(--text-primary)' }}>
                          #{p.portfolio_id}
                        </span>
                        <span className="tabular-nums" style={{ color: 'var(--accent-emerald)', fontWeight: 600 }}>
                          {(p.metrics.expected_return * 100).toFixed(1)}% ret
                        </span>
                        <span className="tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                          {(p.metrics.volatility * 100).toFixed(1)}% vol
                        </span>
                        <span className="tabular-nums" style={{ color: 'var(--primary)', fontWeight: 600 }}>
                          SR {p.metrics.sharpe_ratio.toFixed(2)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div
            style={{
              minHeight: '250px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-main)',
              border: '1px dashed var(--border-strong)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.65rem',
              padding: '2rem',
              textAlign: 'center',
            }}
          >
            <div
              style={{
                width: '2.5rem',
                height: '2.5rem',
                borderRadius: 'var(--radius-md)',
                background: 'var(--primary-subtle)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Activity size={20} color="var(--primary)" />
            </div>
            <div style={{ fontSize: '0.92rem', fontWeight: 600, color: 'var(--text-primary)' }}>
              {isGenerating
                ? 'Evaluating NSGA-II Pareto Solutions...'
                : 'Multi-Objective Trade-off Scatter Plot'}
            </div>
            <p style={{ fontSize: '0.79rem', color: 'var(--text-muted)', maxWidth: '460px' }}>
              {isGenerating
                ? 'Optimizing non-dominated portfolios across Expected Return, Portfolio Volatility, and Liquidity.'
                : 'Interactive Pareto frontier balancing Expected Return vs. Annualized Volatility & Liquidity. Click "Generate Recommendation" in the header to run NSGA-II optimization.'}
            </p>
          </div>
        )}
      </div>
    </section>
  );
};
