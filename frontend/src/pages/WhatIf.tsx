import React, { useState } from 'react';
import { RefreshCw, Info } from 'lucide-react';
import { request, ApiError } from '../services/apiClient';

export const WhatIf: React.FC = () => {
  const [amount, setAmount] = useState(100000);
  const [horizon, setHorizon] = useState(5);
  const [risk, setRisk] = useState<'Conservative' | 'Moderate' | 'Aggressive'>('Moderate');
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleSimulate = async () => {
    setLoading(true);
    setFeedback(null);
    try {
      await request('/whatif', {
        method: 'POST',
        body: JSON.stringify({
          recommendation_id: 'rec_foundation_sample_01',
          modified_parameters: {
            investment_amount: amount,
            investment_horizon: horizon,
            risk_tolerance: risk,
          },
        }),
      });
    } catch (err: any) {
      if (err instanceof ApiError) {
        setFeedback(
          `[Status ${err.status}] ${err.message}${
            err.data?.stage_scheduled ? ` (${err.data.stage_scheduled})` : ''
          }`
        );
      } else {
        setFeedback(`Error: ${err.message}`);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '1.35rem' }}>
      <div className="card" style={{ padding: '1.15rem 1.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.35rem', flexWrap: 'wrap' }}>
          <span className="badge badge-blue">Scenario Analysis (UI-05)</span>
          <span className="badge badge-neutral">Stage 9 Target</span>
        </div>
        <h1 style={{ fontSize: '1.35rem', fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--text-primary)' }}>
          What-if Scenario Simulator
        </h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.84rem', marginTop: '0.2rem' }}>
          Modify investment parameters to test hypothetical allocations and observe sensitivity trade-offs without altering your primary recommendation.
        </p>
      </div>

      {feedback && (
        <div
          className="card"
          style={{
            padding: '0.85rem 1.15rem',
            borderColor: 'var(--primary-border)',
            background: 'var(--primary-subtle)',
            display: 'flex',
            alignItems: 'center',
            gap: '0.65rem',
          }}
        >
          <Info size={17} color="var(--primary)" style={{ flexShrink: 0 }} />
          <div style={{ flex: 1, fontSize: '0.81rem', color: 'var(--text-primary)' }}>
            {feedback}
          </div>
        </div>
      )}

      {/* Grid: Controls and Comparison */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
          gap: '1.25rem',
        }}
      >
        {/* Scenario Controls Panel */}
        <div className="card" style={{ padding: '1.35rem 1.5rem' }}>
          <h2 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: '1.1rem', color: 'var(--text-primary)' }}>
            Adjust Scenario Parameters
          </h2>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', marginBottom: '0.4rem' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Investment Capital</span>
                <span className="tabular-nums" style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                  ₹{amount.toLocaleString()}
                </span>
              </div>
              <input
                type="range"
                min="10000"
                max="1000000"
                step="10000"
                value={amount}
                onChange={(e) => setAmount(Number(e.target.value))}
                style={{ width: '100%' }}
              />
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', marginBottom: '0.4rem' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Time Horizon</span>
                <span className="tabular-nums" style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                  {horizon} Years
                </span>
              </div>
              <input
                type="range"
                min="1"
                max="25"
                value={horizon}
                onChange={(e) => setHorizon(Number(e.target.value))}
                style={{ width: '100%' }}
              />
            </div>

            <div>
              <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '0.45rem' }}>
                Scenario Risk Tolerance
              </span>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem' }}>
                {(['Conservative', 'Moderate', 'Aggressive'] as const).map((lvl) => {
                  const active = risk === lvl;
                  return (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setRisk(lvl)}
                      style={{
                        padding: '0.52rem',
                        borderRadius: 'var(--radius-sm)',
                        background: active ? 'var(--primary)' : 'var(--bg-main)',
                        border: active ? '1px solid var(--primary)' : '1px solid var(--border-color)',
                        color: active ? '#FFFFFF' : 'var(--text-secondary)',
                        fontSize: '0.8rem',
                        fontWeight: 600,
                        transition: 'all 0.15s ease',
                      }}
                    >
                      {lvl}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={handleSimulate}
              disabled={loading}
              className="btn-primary"
              style={{ marginTop: '0.25rem' }}
            >
              <RefreshCw size={15} className={loading ? 'spin' : ''} />
              <span>{loading ? 'Re-optimizing...' : 'Simulate Scenario (Celery)'}</span>
            </button>
          </div>
        </div>

        {/* Side-by-Side Comparison Container */}
        <div className="card" style={{ padding: '1.35rem 1.5rem' }}>
          <h2 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: '1.1rem', color: 'var(--text-primary)' }}>
            Side-by-Side Comparison
          </h2>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '0.85rem',
              minHeight: '220px',
            }}
          >
            <div
              style={{
                border: '1px dashed var(--border-strong)',
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-main)',
                padding: '1rem',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                textAlign: 'center',
              }}
            >
              <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                Baseline Allocation
              </div>
              <div style={{ fontSize: '1.15rem', fontWeight: 700, marginTop: '0.45rem', color: 'var(--text-primary)' }}>
                Moderate
              </div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                Awaiting recommendation baseline
              </div>
            </div>

            <div
              style={{
                border: '1px dashed var(--primary-border)',
                borderRadius: 'var(--radius-md)',
                padding: '1rem',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                textAlign: 'center',
                background: 'var(--primary-subtle)',
              }}
            >
              <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--primary)' }}>
                Simulated Allocation
              </div>
              <div style={{ fontSize: '1.15rem', fontWeight: 700, marginTop: '0.45rem', color: 'var(--primary)' }}>
                {risk}
              </div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                ₹{amount.toLocaleString()} • {horizon} yrs
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
