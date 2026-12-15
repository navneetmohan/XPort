import React from 'react';
import { HelpCircle, BarChart3, BookOpen } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
  ReferenceLine,
} from 'recharts';

export const Explainability: React.FC = () => {
  const sampleFeatures = [
    { indicator: 'Momentum (RSI)', asset: 'Equities Basket', numericValue: 0.34, value: '+0.34', impact: 'positive' },
    { indicator: 'Trend (EMA 50/200)', asset: 'Growth Sector', numericValue: 0.22, value: '+0.22', impact: 'positive' },
    { indicator: 'Trend (SMA 20)', asset: 'Fixed Income', numericValue: 0.15, value: '+0.15', impact: 'positive' },
    { indicator: 'MACD Signal Divergence', asset: 'Commodities', numericValue: -0.10, value: '-0.10', impact: 'negative' },
    { indicator: 'Short-term Volatility', asset: 'Small Cap', numericValue: -0.24, value: '-0.24', impact: 'negative' },
    { indicator: 'Asset Diversification Penalty', asset: 'Portfolio', numericValue: 0.08, value: '+0.08', impact: 'positive' },
  ];

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '1.35rem' }}>
      {/* Compact Header */}
      <div className="card" style={{ padding: '1.15rem 1.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.35rem', flexWrap: 'wrap' }}>
          <span className="badge badge-indigo">XAI Module (UI-04)</span>
          <span className="badge badge-neutral">Stage 8 Target</span>
        </div>
        <h1 style={{ fontSize: '1.35rem', fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--text-primary)' }}>
          Explainability &amp; Feature Contributions
        </h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.84rem', marginTop: '0.2rem' }}>
          Deconstruct recommendation weights into understandable market indicator attributions using SHAP and rule-based explanations.
        </p>
      </div>

      {/* Grid: SHAP Chart and Rule-Based Explanation */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
          gap: '1.25rem',
        }}
      >
        {/* SHAP Feature Contributions Panel */}
        <div className="card" style={{ padding: '1.35rem 1.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <BarChart3 size={18} color="var(--primary)" />
              <h2 style={{ fontSize: '1rem', fontWeight: 700 }}>SHAP Feature Attributions</h2>
            </div>
            <span className="badge badge-neutral">Wireframe Spec 7.3</span>
          </div>

          <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
            Illustrative attribution of technical indicators (SMA, EMA, RSI, MACD) to the optimization objective score.
          </p>

          <div
            style={{
              height: 220,
              padding: '0.5rem 0.75rem 0.25rem 0',
              background: 'var(--bg-main)',
              border: '1px solid var(--border-color)',
              borderRadius: 'var(--radius-md)',
              marginBottom: '1rem',
            }}
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sampleFeatures} layout="vertical" margin={{ top: 6, right: 18, left: 8, bottom: 6 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" horizontal={false} />
                <XAxis type="number" domain={[-0.35, 0.45]} tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
                <YAxis
                  type="category"
                  dataKey="indicator"
                  width={135}
                  tick={{ fontSize: 11, fill: 'var(--text-secondary)' }}
                />
                <ReferenceLine x={0} stroke="var(--border-strong)" />
                <Tooltip
                  formatter={(value) => {
                    const num = Number(value ?? 0);
                    return [num >= 0 ? `+${num.toFixed(2)}` : num.toFixed(2), 'SHAP Impact'];
                  }}
                  contentStyle={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-color)',
                    borderRadius: '10px',
                    fontSize: '0.78rem',
                  }}
                />
                <Bar dataKey="numericValue" radius={[4, 4, 4, 4]}>
                  {sampleFeatures.map((entry, idx) => (
                    <Cell
                      key={idx}
                      fill={entry.impact === 'positive' ? 'var(--accent-emerald)' : 'var(--accent-rose)'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {sampleFeatures.map((item, idx) => (
              <div
                key={idx}
                style={{
                  padding: '0.55rem 0.75rem',
                  background: 'var(--bg-main)',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border-color)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <div>
                  <div style={{ fontSize: '0.81rem', fontWeight: 600, color: 'var(--text-primary)' }}>{item.indicator}</div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{item.asset}</div>
                </div>
                <div
                  className="font-mono"
                  style={{
                    fontSize: '0.84rem',
                    fontWeight: 700,
                    color: item.impact === 'positive' ? 'var(--accent-emerald)' : 'var(--accent-rose)',
                  }}
                >
                  {item.value}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Rule-Based Human-Readable Summary */}
        <div className="card" style={{ padding: '1.35rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <BookOpen size={18} color="var(--primary)" />
            <h2 style={{ fontSize: '1rem', fontWeight: 700 }}>Natural Language Justification</h2>
          </div>

          <div
            style={{
              padding: '1rem 1.1rem',
              background: 'var(--primary-subtle)',
              border: '1px solid var(--primary-border)',
              borderRadius: 'var(--radius-md)',
              lineHeight: 1.6,
              fontSize: '0.84rem',
              color: 'var(--text-primary)',
            }}
          >
            <p style={{ marginBottom: '0.6rem', fontWeight: 600, color: 'var(--primary)' }}>
              Rule-Based Explanation Engine (Stage 8 Preview)
            </p>
            <ul style={{ paddingLeft: '1.2rem', display: 'flex', flexDirection: 'column', gap: '0.45rem', color: 'var(--text-secondary)' }}>
              <li>Momentum (RSI) and long-term trend indicators are positive across large-cap holdings, supporting higher equity weight.</li>
              <li>Short-term volatility dampens exposure to high-beta instruments in alignment with a Moderate risk profile.</li>
              <li>Fixed-income and cash allocations provide liquidity coverage for medium-term needs.</li>
            </ul>
          </div>

          <div
            style={{
              padding: '0.95rem 1.05rem',
              background: 'var(--bg-main)',
              borderRadius: 'var(--radius-md)',
              border: '1px dashed var(--border-strong)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.4rem' }}>
              <HelpCircle size={15} color="var(--text-muted)" />
              <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                How Explainability Works in XPort
              </span>
            </div>
            <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)', lineHeight: 1.55 }}>
              NSGA-II optimizes allocations across return, risk, liquidity, and inflation. SHAP evaluates the contribution of market features toward objective scores, and a rule-based engine translates those scores into human-readable rationale.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
