import React, { useState } from 'react';
import {
  TrendingUp,
  Info,
  X,
  Server,
  AlertCircle,
} from 'lucide-react';
import { useProfileStore } from '../stores/useProfileStore';
import { useHealthStore } from '../stores/useHealthStore';
import { useMarketDataStore } from '../stores/useMarketDataStore';
import { useRecommendationStore } from '../stores/useRecommendationStore';
import { MarketDataPipelineView } from '../components/MarketDataPipelineView';
import {
  PortfolioAnalytics,
  OptimizationRunData,
} from '../components/PortfolioAnalytics';

const APP_VERSION = '0.1.0';

export const Dashboard: React.FC = () => {
  const { profile } = useProfileStore();
  const { health, loading: healthLoading } = useHealthStore();
  const { pipelineStatus } = useMarketDataStore();
  const {
    isSubmitting,
    isPolling,
    error: recError,
    status: recStatus,
    resultData,
    selectedPortfolioId,
    runOptimization,
    selectPortfolio,
  } = useRecommendationStore();

  const [bannerDismissed, setBannerDismissed] = useState(false);

  const isGenerating = isSubmitting || isPolling;

  const handleTriggerRecommendation = async () => {
    setBannerDismissed(false);

    const readySymbols = pipelineStatus?.instruments
      ?.filter((inst) => inst.is_yahoo_supported && inst.has_market_data)
      .map((inst) => inst.symbol);

    await runOptimization({
      risk_tolerance: profile.riskTolerance,
      investment_horizon: profile.investmentHorizon,
      ...(readySymbols && readySymbols.length >= 2
        ? { symbols: readySymbols }
        : {}),
    });
  };

  const optimizationData: OptimizationRunData | null =
    resultData && Array.isArray(resultData.pareto_portfolios)
      ? {
          algorithm: resultData.algorithm,
          population_size: resultData.population_size,
          generations: resultData.generations,
          num_solutions: resultData.num_solutions,
          pareto_portfolios: resultData.pareto_portfolios,
        }
      : null;

  const statusMessage: {
    type: 'info' | 'error';
    title: string;
    detail: string;
  } | null = !bannerDismissed
    ? recError
      ? {
          type: 'error',
          title: 'Optimization Request Failed',
          detail: recError,
        }
      : recStatus === 'COMPLETED' && optimizationData
      ? {
          type: 'info',
          title: 'Optimization Completed',
          detail: `Generated ${optimizationData.pareto_portfolios.length} Pareto-optimal portfolios using ${
            optimizationData.algorithm || 'NSGA-II'
          }.`,
        }
      : isGenerating
      ? {
          type: 'info',
          title: 'NSGA-II Optimization Running',
          detail: 'Evaluating Pareto-optimal allocations in background worker...',
        }
      : null
    : null;

  const isConnected = health?.status === 'ok';
  const appVersion = health?.version || APP_VERSION;

  return (
    <div
      className="animate-fade-in"
      style={{ display: 'flex', flexDirection: 'column', gap: '1.35rem' }}
    >
      {/* Compact Dashboard Header */}
      <div
        className="card"
        style={{
          padding: '1.15rem 1.5rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
            <h1
              style={{
                fontSize: '1.35rem',
                fontWeight: 700,
                letterSpacing: '-0.02em',
                color: 'var(--text-primary)',
              }}
            >
              Portfolio Overview
            </h1>
            <span className="badge badge-neutral font-mono">
              v{appVersion}
            </span>
            <span
              className={`badge ${
                isConnected
                  ? 'badge-emerald'
                  : healthLoading
                  ? 'badge-amber'
                  : 'badge-rose'
              }`}
            >
              <span
                className={`status-dot ${
                  isConnected ? 'online' : healthLoading ? 'pending' : 'offline'
                }`}
              />
              <span>
                Backend:{' '}
                {isConnected
                  ? 'Connected'
                  : healthLoading
                  ? 'Checking'
                  : 'Offline'}
              </span>
            </span>
          </div>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.84rem' }}>
            Multi-asset market data pipeline, technical feature engineering, and NSGA-II portfolio optimization.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <button
            type="button"
            onClick={handleTriggerRecommendation}
            disabled={isGenerating}
            className="btn-primary"
          >
            <TrendingUp size={15} />
            <span>
              {isGenerating ? 'Generating...' : 'Generate Recommendation'}
            </span>
          </button>
        </div>
      </div>

      {/* API Response / Status Banner */}
      {statusMessage && (
        <div
          className="card"
          style={{
            padding: '0.8rem 1.15rem',
            borderColor:
              statusMessage.type === 'error'
                ? 'var(--accent-rose-border)'
                : 'var(--primary-border)',
            background:
              statusMessage.type === 'error'
                ? 'var(--accent-rose-subtle)'
                : 'var(--primary-subtle)',
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem',
          }}
        >
          {statusMessage.type === 'error' ? (
            <AlertCircle size={18} color="var(--accent-rose)" style={{ flexShrink: 0 }} />
          ) : (
            <Info size={18} color="var(--primary)" style={{ flexShrink: 0 }} />
          )}
          <div style={{ flex: 1 }}>
            <div
              style={{
                fontSize: '0.82rem',
                fontWeight: 600,
                color:
                  statusMessage.type === 'error'
                    ? 'var(--accent-rose)'
                    : 'var(--primary)',
              }}
            >
              {statusMessage.title}
            </div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
              {statusMessage.detail}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setBannerDismissed(true)}
            aria-label="Dismiss notification"
            className="btn-ghost"
            style={{ padding: '0.25rem' }}
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* Live Market Data Acquisition & Feature Engineering Pipeline */}
      <MarketDataPipelineView />

      {/* Prominent Portfolio Analytics Section */}
      <PortfolioAnalytics
        profile={profile}
        optimizationData={optimizationData}
        selectedPortfolioId={selectedPortfolioId}
        onSelectPortfolio={selectPortfolio}
        isGenerating={isGenerating}
      />

      {/* Compact System Connectivity Strip */}
      <div className="card" style={{ padding: '1rem 1.35rem' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.5rem',
            marginBottom: '0.75rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Server size={14} color="var(--text-muted)" />
            <h3 style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              Platform Infrastructure
            </h3>
          </div>
          <span style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
            Environment: {health?.environment || 'unknown'}
          </span>
        </div>

        <div className="kpi-grid">
          <div
            style={{
              padding: '0.68rem 0.85rem',
              background: 'var(--bg-main)',
              border: '1px solid var(--border-color)',
              borderRadius: 'var(--radius-sm)',
            }}
          >
            <div style={{ fontSize: '0.71rem', color: 'var(--text-muted)' }}>Edge Gateway</div>
            <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)', marginTop: '0.12rem' }}>
              Nginx Reverse Proxy
            </div>
          </div>

          <div
            style={{
              padding: '0.68rem 0.85rem',
              background: 'var(--bg-main)',
              border: '1px solid var(--border-color)',
              borderRadius: 'var(--radius-sm)',
            }}
          >
            <div style={{ fontSize: '0.71rem', color: 'var(--text-muted)' }}>Application API</div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '0.12rem' }}>
              <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                FastAPI v1
              </span>
              <span
                style={{
                  fontSize: '0.71rem',
                  fontWeight: 600,
                  color: isConnected ? 'var(--accent-emerald)' : 'var(--accent-rose)',
                }}
              >
                {isConnected ? 'Online' : 'Offline'}
              </span>
            </div>
          </div>

          <div
            style={{
              padding: '0.68rem 0.85rem',
              background: 'var(--bg-main)',
              border: '1px solid var(--border-color)',
              borderRadius: 'var(--radius-sm)',
            }}
          >
            <div style={{ fontSize: '0.71rem', color: 'var(--text-muted)' }}>Async Broker</div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '0.12rem' }}>
              <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                Celery + Redis
              </span>
              <span
                style={{
                  fontSize: '0.71rem',
                  fontWeight: 600,
                  color:
                    health?.redis === 'connected'
                      ? 'var(--accent-emerald)'
                      : health?.redis === 'unreachable'
                      ? 'var(--accent-rose)'
                      : 'var(--text-muted)',
                  textTransform: 'capitalize',
                }}
              >
                {health?.redis || 'Unknown'}
              </span>
            </div>
          </div>

          <div
            style={{
              padding: '0.68rem 0.85rem',
              background: 'var(--bg-main)',
              border: '1px solid var(--border-color)',
              borderRadius: 'var(--radius-sm)',
            }}
          >
            <div style={{ fontSize: '0.71rem', color: 'var(--text-muted)' }}>Relational Store</div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '0.12rem' }}>
              <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                PostgreSQL 15
              </span>
              <span
                style={{
                  fontSize: '0.71rem',
                  fontWeight: 600,
                  color:
                    health?.database === 'connected'
                      ? 'var(--accent-emerald)'
                      : health?.database === 'unreachable'
                      ? 'var(--accent-rose)'
                      : 'var(--text-muted)',
                  textTransform: 'capitalize',
                }}
              >
                {health?.database || 'Unknown'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
