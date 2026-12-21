import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  BarChart3,
  BookOpen,
  HelpCircle,
  ListOrdered,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useRecommendationStore } from '../stores/useRecommendationStore';

const formatFeatureValue = (feature: string, value: number): string => {
  if (
    feature === 'sma_ratio' ||
    feature === 'ema_ratio' ||
    feature === 'daily_return' ||
    feature === 'rolling_volatility'
  ) {
    return `${(value * 100).toFixed(2)}%`;
  }
  if (feature === 'rsi_14') {
    return value.toFixed(1);
  }
  return value.toFixed(4);
};

export const Explainability: React.FC = () => {
  const {
    recommendationId,
    status,
    resultData,
    selectedPortfolioId,
    selectPortfolio,
    explanation,
    isLoadingExplanation,
    explanationError,
    loadExplanation,
  } = useRecommendationStore();

  const paretoPortfolios = resultData?.pareto_portfolios ?? [];
  const activePortfolio =
    paretoPortfolios.find((p) => p.portfolio_id === selectedPortfolioId) ??
    paretoPortfolios.find((p) => p.portfolio_id === resultData?.recommended_portfolio_id) ??
    paretoPortfolios[0] ??
    null;

  const effectivePortfolioId = activePortfolio?.portfolio_id ?? selectedPortfolioId;

  useEffect(() => {
    if (!recommendationId || status !== 'COMPLETED') {
      return;
    }
    const alreadyLoaded =
      explanation &&
      explanation.recommendation_id === recommendationId &&
      (effectivePortfolioId == null ||
        String(explanation.selected_portfolio_id) === String(effectivePortfolioId));

    if (!alreadyLoaded && !isLoadingExplanation && !explanationError) {
      loadExplanation(recommendationId, effectivePortfolioId);
    }
  }, [
    recommendationId,
    status,
    effectivePortfolioId,
    explanation,
    isLoadingExplanation,
    explanationError,
    loadExplanation,
  ]);

  const contextMetrics =
    explanation?.selected_portfolio?.metrics ?? activePortfolio?.metrics ?? null;

  const chartData = (explanation?.feature_attributions ?? []).map((item) => ({
    ...item,
    label: item.display_name || item.feature,
  }));

  const maxAbsShap = chartData.reduce(
    (acc, item) => Math.max(acc, Math.abs(item.shap_value)),
    0.05
  );
  const domainBound = Number((maxAbsShap * 1.25).toFixed(3));

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '1.35rem' }}>
      {/* Header */}
      <div
        className="card"
        style={{
          padding: '1.15rem 1.5rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '1rem',
          flexWrap: 'wrap',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.35rem', flexWrap: 'wrap' }}>
            <span className="badge badge-indigo">XAI Module (UI-04)</span>
            <span className="badge badge-neutral">
              {explanation?.explainer_version ?? 'SHAP KernelExplainer'}
            </span>
          </div>
          <h1 style={{ fontSize: '1.35rem', fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--text-primary)' }}>
            Explainability &amp; Feature Contributions
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.84rem', marginTop: '0.2rem' }}>
            SHAP feature attributions and rule-based explanations for the selected Pareto-optimal portfolio.
          </p>
        </div>

        {recommendationId && status === 'COMPLETED' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
            {paretoPortfolios.length > 1 && (
              <select
                aria-label="Select Pareto Portfolio"
                value={effectivePortfolioId ?? ''}
                onChange={(e) => selectPortfolio(Number(e.target.value))}
                style={{
                  padding: '0.45rem 0.7rem',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border-color)',
                  background: 'var(--bg-main)',
                  color: 'var(--text-primary)',
                  fontSize: '0.82rem',
                }}
              >
                {paretoPortfolios.map((p) => (
                  <option key={p.portfolio_id} value={p.portfolio_id}>
                    Portfolio #{p.portfolio_id}
                    {p.portfolio_id === resultData?.recommended_portfolio_id ? ' (Recommended)' : ''}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              className="btn btn-secondary"
              disabled={isLoadingExplanation}
              onClick={() => loadExplanation(recommendationId, effectivePortfolioId)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.82rem' }}
            >
              <RefreshCw size={14} />
              Refresh Explanation
            </button>
          </div>
        )}
      </div>

      {/* Empty State */}
      {(!recommendationId || status !== 'COMPLETED') && (
        <div className="card" style={{ padding: '2rem 1.5rem', textAlign: 'center' }}>
          <Sparkles size={28} color="var(--primary)" style={{ margin: '0 auto 0.65rem' }} />
          <h2 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.35rem' }}>
            No Completed Portfolio Recommendation Selected
          </h2>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', maxWidth: 520, margin: '0 auto 1rem' }}>
            Run an NSGA-II portfolio optimization on the Dashboard first to inspect SHAP feature attributions and natural-language explanations for your selected portfolio.
          </p>
          <Link to="/" className="btn btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
            Go to Dashboard
          </Link>
        </div>
      )}

      {/* Loading State */}
      {recommendationId && status === 'COMPLETED' && isLoadingExplanation && (
        <div className="card" role="status" style={{ padding: '2rem 1.5rem', textAlign: 'center' }}>
          <p style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-primary)' }}>
            Computing SHAP attributions and rule-based explanations...
          </p>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.3rem' }}>
            Evaluating engineered market features against the historical background baseline.
          </p>
        </div>
      )}

      {/* Error State */}
      {recommendationId && status === 'COMPLETED' && !isLoadingExplanation && explanationError && (
        <div
          className="card"
          role="alert"
          style={{
            padding: '1.25rem 1.5rem',
            borderColor: 'var(--accent-rose)',
            background: 'var(--bg-card)',
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: '1rem',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.65rem' }}>
            <AlertCircle size={18} color="var(--accent-rose)" style={{ marginTop: 2, flexShrink: 0 }} />
            <div>
              <h2 style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                Unable to Load Explanation
              </h2>
              <p style={{ fontSize: '0.83rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
                {explanationError}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => loadExplanation(recommendationId, effectivePortfolioId)}
          >
            Retry
          </button>
        </div>
      )}

      {/* Loaded Explanation Content */}
      {explanation && !isLoadingExplanation && !explanationError && (
        <>
          {/* E. Recommendation Context */}
          <div className="card" style={{ padding: '1.15rem 1.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
              <h2 style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                Recommendation Context
              </h2>
              <span className="font-mono" style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                Recommendation ID: {explanation.recommendation_id}
              </span>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                gap: '0.75rem',
              }}
            >
              <div style={{ padding: '0.7rem 0.85rem', background: 'var(--bg-main)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)' }}>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Selected Portfolio</div>
                <div className="font-mono" style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  #{explanation.selected_portfolio_id}
                </div>
              </div>
              <div style={{ padding: '0.7rem 0.85rem', background: 'var(--bg-main)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)' }}>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Expected Return</div>
                <div className="font-mono" style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--accent-emerald)' }}>
                  {contextMetrics ? `${(contextMetrics.expected_return * 100).toFixed(2)}%` : 'N/A'}
                </div>
              </div>
              <div style={{ padding: '0.7rem 0.85rem', background: 'var(--bg-main)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)' }}>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Portfolio Volatility</div>
                <div className="font-mono" style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  {contextMetrics ? `${(contextMetrics.volatility * 100).toFixed(2)}%` : 'N/A'}
                </div>
              </div>
              <div style={{ padding: '0.7rem 0.85rem', background: 'var(--bg-main)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)' }}>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Liquidity Metric</div>
                <div className="font-mono" style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  {contextMetrics ? contextMetrics.liquidity_score.toFixed(2) : 'N/A'}
                </div>
              </div>
              <div style={{ padding: '0.7rem 0.85rem', background: 'var(--bg-main)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)' }}>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Evaluated Score (Baseline)</div>
                <div className="font-mono" style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--primary)' }}>
                  {explanation.evaluated_score.toFixed(4)} ({explanation.baseline_value.toFixed(4)})
                </div>
              </div>
            </div>
          </div>

          {/* Main Grid */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
              gap: '1.25rem',
            }}
          >
            {/* A. Feature Attribution */}
            <div className="card" style={{ padding: '1.35rem 1.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <BarChart3 size={18} color="var(--primary)" />
                  <h2 style={{ fontSize: '1rem', fontWeight: 700 }}>SHAP Feature Attributions</h2>
                </div>
                <span className="badge badge-neutral">
                  {explanation.feature_attributions.length} features
                </span>
              </div>

              <div
                style={{
                  height: 230,
                  padding: '0.5rem 0.75rem 0.25rem 0',
                  background: 'var(--bg-main)',
                  border: '1px solid var(--border-color)',
                  borderRadius: 'var(--radius-md)',
                  marginBottom: '1rem',
                }}
              >
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} layout="vertical" margin={{ top: 6, right: 18, left: 8, bottom: 6 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" horizontal={false} />
                    <XAxis
                      type="number"
                      domain={[-domainBound, domainBound]}
                      tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                    />
                    <YAxis
                      type="category"
                      dataKey="label"
                      width={155}
                      tick={{ fontSize: 11, fill: 'var(--text-secondary)' }}
                    />
                    <ReferenceLine x={0} stroke="var(--border-strong)" />
                    <Tooltip
                      formatter={(value) => {
                        const num = Number(value ?? 0);
                        return [num >= 0 ? `+${num.toFixed(4)}` : num.toFixed(4), 'SHAP Contribution'];
                      }}
                      contentStyle={{
                        backgroundColor: 'var(--bg-card)',
                        borderColor: 'var(--border-color)',
                        borderRadius: '10px',
                        fontSize: '0.78rem',
                      }}
                    />
                    <Bar dataKey="shap_value" radius={[4, 4, 4, 4]}>
                      {chartData.map((entry, idx) => (
                        <Cell
                          key={idx}
                          fill={
                            entry.direction === 'positive'
                              ? 'var(--accent-emerald)'
                              : entry.direction === 'negative'
                              ? 'var(--accent-rose)'
                              : 'var(--text-muted)'
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {explanation.feature_attributions.map((item) => (
                  <div
                    key={item.feature}
                    style={{
                      padding: '0.55rem 0.75rem',
                      background: 'var(--bg-main)',
                      borderRadius: 'var(--radius-sm)',
                      border: '1px solid var(--border-color)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.5rem',
                    }}
                  >
                    <div>
                      <div style={{ fontSize: '0.81rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                        {item.display_name}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                        Observed: {formatFeatureValue(item.feature, item.feature_value)} · {item.direction}
                      </div>
                    </div>
                    <div
                      className="font-mono"
                      style={{
                        fontSize: '0.84rem',
                        fontWeight: 700,
                        color:
                          item.direction === 'positive'
                            ? 'var(--accent-emerald)'
                            : item.direction === 'negative'
                            ? 'var(--accent-rose)'
                            : 'var(--text-muted)',
                      }}
                    >
                      {item.shap_value >= 0 ? `+${item.shap_value.toFixed(4)}` : item.shap_value.toFixed(4)}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Right Column: Importance Ranking + Rule-Based Explanations */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              {/* B. Feature Importance */}
              <div className="card" style={{ padding: '1.25rem 1.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
                  <ListOrdered size={18} color="var(--primary)" />
                  <h2 style={{ fontSize: '1rem', fontWeight: 700 }}>Feature Importance Ranking</h2>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                  {explanation.feature_importance_ranking.map((item) => (
                    <div
                      key={item.feature}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '0.45rem 0.65rem',
                        background: 'var(--bg-main)',
                        borderRadius: 'var(--radius-sm)',
                        border: '1px solid var(--border-color)',
                        fontSize: '0.8rem',
                      }}
                    >
                      <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
                        #{item.rank} {item.display_name}
                      </span>
                      <span className="font-mono" style={{ color: 'var(--text-secondary)' }}>
                        |SHAP| = {item.importance.toFixed(4)} ({item.direction})
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* C & D. Technical & Investor-Friendly Explanations */}
              <div className="card" style={{ padding: '1.35rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <BookOpen size={18} color="var(--primary)" />
                  <h2 style={{ fontSize: '1rem', fontWeight: 700 }}>Rule-Based Explanations</h2>
                </div>

                {/* D. Investor-Friendly Explanation */}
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
                  <p style={{ marginBottom: '0.4rem', fontWeight: 700, color: 'var(--primary)' }}>
                    Investor-Friendly Summary
                  </p>
                  <p style={{ color: 'var(--text-secondary)' }}>{explanation.investor_explanation}</p>
                </div>

                {/* C. Technical Explanation */}
                <div
                  style={{
                    padding: '0.95rem 1.05rem',
                    background: 'var(--bg-main)',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border-color)',
                    lineHeight: 1.6,
                    fontSize: '0.81rem',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.35rem' }}>
                    <HelpCircle size={15} color="var(--text-muted)" />
                    <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                      Technical Attribution Interpretation
                    </span>
                  </div>
                  <p style={{ color: 'var(--text-secondary)' }}>{explanation.technical_explanation}</p>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
