import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  PieChart,
  TrendingUp,
  Sliders,
  Sparkles,
  Activity,
  Info,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { useProfileStore } from '../stores/useProfileStore';
import { useMarketDataStore } from '../stores/useMarketDataStore';
import { useRecommendationStore } from '../stores/useRecommendationStore';
import { MarketDataPipelineView } from '../components/MarketDataPipelineView';
import { ParetoPortfolioCandidate } from '../types';

const DEFAULT_NSE_SYMBOLS = [
  'RELIANCE.NS',
  'TCS.NS',
  'HDFCBANK.NS',
  'INFY.NS',
  'ICICIBANK.NS',
];

export const Dashboard: React.FC = () => {
  const { profile } = useProfileStore();
  const { pipelineStatus } = useMarketDataStore();
  const {
    isSubmitting,
    isPolling,
    error,
    taskId,
    status,
    resultData,
    selectedPortfolioId,
    runOptimization,
    selectPortfolio,
  } = useRecommendationStore();

  const isOptimizing = isSubmitting || isPolling;
  const paretoPortfolios: ParetoPortfolioCandidate[] =
    resultData?.pareto_portfolios ?? [];

  const activePortfolio = useMemo(() => {
    if (paretoPortfolios.length === 0) return null;
    return (
      paretoPortfolios.find((p) => p.portfolio_id === selectedPortfolioId) ||
      paretoPortfolios.find(
        (p) => p.portfolio_id === resultData?.recommended_portfolio_id
      ) ||
      paretoPortfolios[0]
    );
  }, [paretoPortfolios, selectedPortfolioId, resultData]);

  const handleTriggerRecommendation = async () => {
    const syncedSymbols =
      pipelineStatus?.instruments
        ?.filter((inst) => inst.has_features && inst.is_yahoo_supported)
        .map((inst) => inst.symbol) ?? [];

    const symbolsToOptimize =
      syncedSymbols.length >= 2 ? syncedSymbols : DEFAULT_NSE_SYMBOLS;

    await runOptimization({
      symbols: symbolsToOptimize,
      pop_size: 40,
      generations: 40,
      risk_tolerance: profile.riskTolerance,
      investment_horizon: profile.investmentHorizon,
      investment_amount: 100000,
      liquidity_preference:
        (profile.liquidityRequirements as 'Low' | 'Medium' | 'High') || 'Medium',
    });
  };

  // Compute SVG scatter plot coordinates for Pareto Frontier
  const scatterPoints = useMemo(() => {
    if (paretoPortfolios.length === 0) return [];
    const vols = paretoPortfolios.map((p) => p.metrics.volatility);
    const rets = paretoPortfolios.map((p) => p.metrics.expected_return);
    const minVol = Math.min(...vols);
    const maxVol = Math.max(...vols);
    const minRet = Math.min(...rets);
    const maxRet = Math.max(...rets);
    const volSpan = Math.max(maxVol - minVol, 1e-4);
    const retSpan = Math.max(maxRet - minRet, 1e-4);

    return paretoPortfolios.map((p) => {
      const cx = 36 + ((p.metrics.volatility - minVol) / volSpan) * 248;
      const cy = 148 - ((p.metrics.expected_return - minRet) / retSpan) * 116;
      return { candidate: p, cx, cy };
    });
  }, [paretoPortfolios]);

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      {/* Top Banner */}
      <div
        className="glass-panel"
        style={{
          padding: '1.75rem 2rem',
          background: 'var(--bg-banner)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
            <span className="badge badge-blue">Stage 7: NSGA-II Optimization</span>
            <span className="badge badge-emerald">Operational</span>
          </div>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 800, letterSpacing: '-0.02em', color: 'var(--text-primary)' }}>
            Portfolio Intelligence & Data Pipeline
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '0.25rem' }}>
            Automated multi-asset data engineering, technical indicator calculation, and NSGA-II multi-objective portfolio optimization.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
          <button
            onClick={handleTriggerRecommendation}
            disabled={isOptimizing}
            className="btn-primary"
          >
            <TrendingUp size={16} />
            <span>
              {isSubmitting
                ? 'Submitting...'
                : isPolling
                ? 'Optimizing (NSGA-II)...'
                : 'Generate Portfolio'}
            </span>
          </button>
        </div>
      </div>

      {/* Optimization Status / Error Banner */}
      {(status || error) && (
        <div
          className="glass-panel"
          style={{
            padding: '1rem 1.5rem',
            borderLeft: `4px solid ${error ? 'var(--accent-rose)' : 'var(--accent-cyan)'}`,
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem',
            background: error ? 'rgba(244, 63, 94, 0.08)' : 'var(--accent-cyan-subtle)',
          }}
        >
          {error ? (
            <AlertCircle size={20} color="var(--accent-rose)" />
          ) : (
            <Info size={20} color="var(--accent-cyan)" />
          )}
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: '0.85rem', fontWeight: 600, color: error ? 'var(--accent-rose)' : 'var(--accent-cyan)' }}>
              {error
                ? 'Optimization Error'
                : `NSGA-II Task Status: ${status}${taskId ? ` (${taskId})` : ''}`}
            </div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              {error
                ? error
                : resultData
                ? `Generated ${resultData.num_solutions ?? paretoPortfolios.length} Pareto-optimal candidates across ${resultData.symbols?.length ?? 0} assets.`
                : 'Running multi-objective evolutionary optimization in background worker...'}
            </div>
          </div>
        </div>
      )}

      {/* Live Market Data Acquisition & Feature Engineering Pipeline View */}
      <MarketDataPipelineView />

      {/* Main Grid: Investment Summary, Allocation, Pareto Frontier */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
          gap: '1.5rem',
        }}
      >
        {/* Card 1: Investment Summary */}
        <div className="glass-panel" style={{ padding: '1.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
            <h2 style={{ fontSize: '1.1rem', fontWeight: 700 }}>Investment Profile</h2>
            <Link to="/profile" style={{ fontSize: '0.8rem', color: 'var(--primary)', fontWeight: 600 }}>
              Edit Profile &rarr;
            </Link>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                padding: '0.75rem',
                background: 'var(--bg-subtle)',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--border-color)',
              }}
            >
              <span style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>Risk Tolerance</span>
              <span className="badge badge-amber">{profile.riskTolerance}</span>
            </div>

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                padding: '0.75rem',
                background: 'var(--bg-subtle)',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--border-color)',
              }}
            >
              <span style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>Time Horizon</span>
              <span style={{ fontWeight: 600, fontSize: '0.85rem' }}>{profile.investmentHorizon} Years</span>
            </div>

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                padding: '0.75rem',
                background: 'var(--bg-subtle)',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--border-color)',
              }}
            >
              <span style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>Active Universe</span>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                {(resultData?.symbols || DEFAULT_NSE_SYMBOLS).slice(0, 3).join(', ')}
              </span>
            </div>

            <div
              style={{
                marginTop: '0.5rem',
                padding: '0.75rem',
                background: 'var(--accent-emerald-subtle)',
                border: '1px solid rgba(5, 150, 105, 0.25)',
                borderRadius: 'var(--radius-sm)',
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
              }}
            >
              <CheckCircle2 size={16} color="var(--accent-emerald)" />
              <span style={{ fontSize: '0.8rem', color: 'var(--accent-emerald)', fontWeight: 600 }}>
                Profile Bound to Optimizer
              </span>
            </div>
          </div>
        </div>

        {/* Card 2: Recommended Portfolio Allocation */}
        <div className="glass-panel" style={{ padding: '1.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
            <h2 style={{ fontSize: '1.1rem', fontWeight: 700 }}>
              Portfolio Allocation
              {activePortfolio ? ` (#${activePortfolio.portfolio_id})` : ''}
            </h2>
            <span className="badge badge-purple">
              {activePortfolio
                ? activePortfolio.portfolio_id === resultData?.recommended_portfolio_id
                  ? 'Recommended'
                  : 'Alternative'
                : 'NSGA-II'}
            </span>
          </div>

          {activePortfolio ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem' }}>
                <div style={{ padding: '0.5rem', background: 'var(--bg-subtle)', borderRadius: 'var(--radius-sm)' }}>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Exp. Return</div>
                  <div style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--accent-emerald)' }}>
                    {(activePortfolio.metrics.expected_return * 100).toFixed(2)}%
                  </div>
                </div>
                <div style={{ padding: '0.5rem', background: 'var(--bg-subtle)', borderRadius: 'var(--radius-sm)' }}>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Volatility</div>
                  <div style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--accent-amber)' }}>
                    {(activePortfolio.metrics.volatility * 100).toFixed(2)}%
                  </div>
                </div>
                <div style={{ padding: '0.5rem', background: 'var(--bg-subtle)', borderRadius: 'var(--radius-sm)' }}>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Sharpe</div>
                  <div style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--primary)' }}>
                    {activePortfolio.metrics.sharpe_ratio.toFixed(2)}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginTop: '0.25rem' }}>
                {Object.entries(activePortfolio.weights)
                  .sort(([, a], [, b]) => b - a)
                  .map(([sym, weight]) => (
                    <div key={sym} style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem' }}>
                        <span style={{ fontWeight: 600 }}>{sym}</span>
                        <span style={{ color: 'var(--text-secondary)' }}>
                          {(weight * 100).toFixed(1)}%
                        </span>
                      </div>
                      <div style={{ width: '100%', height: '6px', background: 'var(--bg-subtle)', borderRadius: '999px', overflow: 'hidden' }}>
                        <div
                          style={{
                            width: `${Math.min(100, Math.max(0, weight * 100))}%`,
                            height: '100%',
                            background: 'var(--primary)',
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
                height: '180px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-subtle)',
                border: '1px dashed var(--border-color)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.75rem',
                padding: '1rem',
                textAlign: 'center',
              }}
            >
              <PieChart size={36} color="var(--primary)" />
              <div style={{ fontSize: '0.85rem', fontWeight: 600 }}>
                No Portfolio Generated Yet
              </div>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', maxWidth: '280px' }}>
                Click &ldquo;Generate Portfolio&rdquo; above to run NSGA-II optimization on synced market features.
              </p>
            </div>
          )}

          <div style={{ marginTop: '1.25rem', display: 'flex', justifyContent: 'space-between' }}>
            <Link to="/explainability" className="btn-secondary" style={{ flex: 1, fontSize: '0.8rem' }}>
              <Sparkles size={14} />
              <span>View Explanation</span>
            </Link>
          </div>
        </div>

        {/* Card 3: Interactive Pareto Frontier */}
        <div className="glass-panel" style={{ padding: '1.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
            <h2 style={{ fontSize: '1.1rem', fontWeight: 700 }}>Pareto Frontier</h2>
            <span className="badge badge-blue">
              {paretoPortfolios.length > 0
                ? `${paretoPortfolios.length} Candidates`
                : 'NSGA-II Space'}
            </span>
          </div>

          {scatterPoints.length > 0 ? (
            <div>
              <svg
                viewBox="0 0 320 180"
                role="img"
                aria-label="Pareto Frontier Scatter Plot"
                style={{
                  width: '100%',
                  height: '180px',
                  background: 'var(--bg-subtle)',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border-color)',
                }}
              >
                <line x1="32" y1="154" x2="296" y2="154" stroke="var(--border-color)" strokeWidth="1" />
                <line x1="32" y1="20" x2="32" y2="154" stroke="var(--border-color)" strokeWidth="1" />
                <text x="160" y="172" textAnchor="middle" fontSize="9" fill="var(--text-muted)">
                  Annualized Volatility (Risk)
                </text>
                <text
                  x="12"
                  y="90"
                  textAnchor="middle"
                  fontSize="9"
                  fill="var(--text-muted)"
                  transform="rotate(-90 12 90)"
                >
                  Expected Return
                </text>
                {scatterPoints.map(({ candidate, cx, cy }) => {
                  const isSelected = candidate.portfolio_id === activePortfolio?.portfolio_id;
                  const isRecommended =
                    candidate.portfolio_id === resultData?.recommended_portfolio_id;
                  return (
                    <circle
                      key={candidate.portfolio_id}
                      cx={cx}
                      cy={cy}
                      r={isSelected ? 7 : isRecommended ? 6 : 4.5}
                      fill={
                        isSelected
                          ? 'var(--primary)'
                          : isRecommended
                          ? 'var(--accent-emerald)'
                          : 'var(--accent-cyan)'
                      }
                      stroke="#ffffff"
                      strokeWidth={isSelected ? 2 : 1}
                      style={{ cursor: 'pointer' }}
                      onClick={() => selectPortfolio(candidate.portfolio_id)}
                    >
                      <title>
                        {`#${candidate.portfolio_id}: Return ${(candidate.metrics.expected_return * 100).toFixed(2)}%, Vol ${(candidate.metrics.volatility * 100).toFixed(2)}%, Sharpe ${candidate.metrics.sharpe_ratio.toFixed(2)}`}
                      </title>
                    </circle>
                  );
                })}
              </svg>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginTop: '0.75rem' }}>
                {paretoPortfolios.slice(0, 6).map((p) => {
                  const isSelected = p.portfolio_id === activePortfolio?.portfolio_id;
                  return (
                    <button
                      key={p.portfolio_id}
                      type="button"
                      onClick={() => selectPortfolio(p.portfolio_id)}
                      className={isSelected ? 'btn-primary' : 'btn-secondary'}
                      style={{ fontSize: '0.72rem', padding: '0.25rem 0.55rem' }}
                    >
                      #{p.portfolio_id} ({(p.metrics.expected_return * 100).toFixed(1)}% / {(p.metrics.volatility * 100).toFixed(1)}%)
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div
              style={{
                height: '180px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-subtle)',
                border: '1px dashed var(--border-color)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.75rem',
                padding: '1rem',
                textAlign: 'center',
              }}
            >
              <Activity size={36} color="var(--accent-cyan)" />
              <div style={{ fontSize: '0.85rem', fontWeight: 600 }}>
                Multi-Objective Trade-off Scatter Plot
              </div>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', maxWidth: '280px' }}>
                Interactive non-dominated solutions balancing Expected Return vs. Volatility & Liquidity.
              </p>
            </div>
          )}

          <div style={{ marginTop: '1.25rem', display: 'flex', gap: '0.5rem' }}>
            <Link to="/whatif" className="btn-secondary" style={{ flex: 1, fontSize: '0.8rem' }}>
              <Sliders size={14} />
              <span>What-if Simulator</span>
            </Link>
            <Link to="/backtesting" className="btn-secondary" style={{ flex: 1, fontSize: '0.8rem' }}>
              <TrendingUp size={14} />
              <span>Backtest</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Architecture Verification Footer Card */}
      <div className="glass-panel" style={{ padding: '1.5rem' }}>
        <h3 style={{ fontSize: '0.95rem', fontWeight: 700, marginBottom: '1rem', color: 'var(--text-primary)' }}>
          Foundation Infrastructure Pipeline
        </h3>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: '1rem',
          }}
        >
          <div style={{ padding: '0.75rem', background: 'var(--bg-subtle)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)' }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Edge Gateway</div>
            <div style={{ fontSize: '0.85rem', fontWeight: 600, marginTop: '0.2rem' }}>Nginx Reverse Proxy</div>
            <div style={{ fontSize: '0.7rem', color: 'var(--accent-emerald)', marginTop: '0.2rem', fontWeight: 600 }}>Port 80 (Gateway)</div>
          </div>
          <div style={{ padding: '0.75rem', background: 'var(--bg-subtle)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)' }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Application Tier</div>
            <div style={{ fontSize: '0.85rem', fontWeight: 600, marginTop: '0.2rem' }}>FastAPI REST Service</div>
            <div style={{ fontSize: '0.7rem', color: 'var(--accent-emerald)', marginTop: '0.2rem', fontWeight: 600 }}>Port 8000 (API v1)</div>
          </div>
          <div style={{ padding: '0.75rem', background: 'var(--bg-subtle)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)' }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Asynchronous Tasks</div>
            <div style={{ fontSize: '0.85rem', fontWeight: 600, marginTop: '0.2rem' }}>Celery Worker + Redis</div>
            <div style={{ fontSize: '0.7rem', color: 'var(--accent-cyan)', marginTop: '0.2rem', fontWeight: 600 }}>Port 6379 (Broker)</div>
          </div>
          <div style={{ padding: '0.75rem', background: 'var(--bg-subtle)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)' }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Relational Storage</div>
            <div style={{ fontSize: '0.85rem', fontWeight: 600, marginTop: '0.2rem' }}>PostgreSQL 15 + Alembic</div>
            <div style={{ fontSize: '0.7rem', color: 'var(--accent-purple)', marginTop: '0.2rem', fontWeight: 600 }}>Port 5432 (Database)</div>
          </div>
        </div>
      </div>
    </div>
  );
};
