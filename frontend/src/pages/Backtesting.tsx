import React from 'react';
import { BarChart2 } from 'lucide-react';

export const Backtesting: React.FC = () => {
  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '1.35rem' }}>
      <div className="card" style={{ padding: '1.15rem 1.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.35rem', flexWrap: 'wrap' }}>
          <span className="badge badge-blue">Simulation (UI-05)</span>
          <span className="badge badge-neutral">Stage 9 Target</span>
        </div>
        <h1 style={{ fontSize: '1.35rem', fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--text-primary)' }}>
          Historical Backtesting
        </h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.84rem', marginTop: '0.2rem' }}>
          Evaluate how recommended portfolio allocations perform across historical market cycles.
        </p>
      </div>

      {/* Summary Metrics (Stage 9 Target Preview) */}
      <div className="kpi-grid">
        <div className="card" style={{ padding: '1rem 1.15rem' }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)' }}>Annualized Return</div>
          <div className="tabular-nums" style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--text-muted)', marginTop: '0.25rem' }}>
            —
          </div>
          <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
            Pending Stage 9 simulation
          </div>
        </div>

        <div className="card" style={{ padding: '1rem 1.15rem' }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)' }}>Max Drawdown</div>
          <div className="tabular-nums" style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--text-muted)', marginTop: '0.25rem' }}>
            —
          </div>
          <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
            Pending Stage 9 simulation
          </div>
        </div>

        <div className="card" style={{ padding: '1rem 1.15rem' }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)' }}>Sharpe Ratio</div>
          <div className="tabular-nums" style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--text-muted)', marginTop: '0.25rem' }}>
            —
          </div>
          <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
            Risk-adjusted performance
          </div>
        </div>

        <div className="card" style={{ padding: '1rem 1.15rem' }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)' }}>Lookback Period</div>
          <div className="tabular-nums" style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '0.25rem' }}>
            5 Years
          </div>
          <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
            Configured OHLCV window
          </div>
        </div>
      </div>

      {/* Main Chart Canvas Placeholder */}
      <div className="card" style={{ padding: '1.5rem' }}>
        <div
          style={{
            width: '100%',
            minHeight: '260px',
            borderRadius: 'var(--radius-md)',
            border: '1px dashed var(--border-strong)',
            background: 'var(--bg-main)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.75rem',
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
            <BarChart2 size={20} color="var(--primary)" />
          </div>
          <div>
            <div style={{ fontSize: '0.94rem', fontWeight: 600, color: 'var(--text-primary)' }}>
              Historical Cumulative Return Trajectory
            </div>
            <p style={{ fontSize: '0.79rem', color: 'var(--text-muted)', marginTop: '0.25rem', maxWidth: '420px' }}>
              Time-series equity curve visualization and benchmark comparison scheduled for Stage 9 implementation.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
