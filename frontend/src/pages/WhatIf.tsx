import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, GitCompare, RefreshCw, Trash2 } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useRecommendationStore } from '../stores/useRecommendationStore';
import { useWhatIfStore } from '../stores/useWhatIfStore';

export const WhatIf: React.FC = () => {
  const {
    recommendationId,
    status: recStatus,
    resultData,
  } = useRecommendationStore();

  const {
    isSubmitting,
    isPolling,
    error,
    activeScenario,
    scenarios,
    runScenario,
    loadScenarios,
    selectScenario,
    removeScenario,
    reset: resetWhatIf,
  } = useWhatIfStore();

  const [scenarioName, setScenarioName] = useState('Aggressive Growth Test');
  const [risk, setRisk] = useState<'Conservative' | 'Moderate' | 'Aggressive'>('Moderate');
  const [horizon, setHorizon] = useState(5);
  const [amount, setAmount] = useState(100000);
  const [liquidityPref, setLiquidityPref] = useState<'Low' | 'Medium' | 'High'>('Medium');
  const [minWeight, setMinWeight] = useState(0.0);
  const [maxWeight, setMaxWeight] = useState(0.6);
  const [inflationRate, setInflationRate] = useState(0.06);
  const [riskFreeRate, setRiskFreeRate] = useState(0.05);

  useEffect(() => {
    if (recommendationId && recStatus === 'COMPLETED') {
      if (activeScenario && activeScenario.parent_recommendation_id !== recommendationId) {
        resetWhatIf();
      }
      loadScenarios(recommendationId);
    }
  }, [recommendationId, recStatus, activeScenario, resetWhatIf, loadScenarios]);

  const handleSimulate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recommendationId) return;
    await runScenario(recommendationId, {
      scenario_name: scenarioName.trim() || 'Scenario Run',
      modified_parameters: {
        risk_tolerance: risk,
        investment_horizon: Number(horizon),
        investment_amount: Number(amount),
        liquidity_preference: liquidityPref,
        min_weight: Number(minWeight),
        max_weight: Number(maxWeight),
        inflation_rate: Number(inflationRate),
        risk_free_rate: Number(riskFreeRate),
      },
    });
  };

  const hasCompletedRec = Boolean(recommendationId && recStatus === 'COMPLETED');
  const comparison = activeScenario?.comparison;
  const origCandidates = resultData?.pareto_portfolios ?? [];
  const origSelected =
    origCandidates.find((c) => c.portfolio_id === resultData?.recommended_portfolio_id) ??
    origCandidates[0] ??
    null;

  const allocationChartData = (comparison?.allocation_diffs ?? []).map((item) => ({
    symbol: item.symbol,
    Original: Number((item.original_weight * 100).toFixed(2)),
    Scenario: Number((item.scenario_weight * 100).toFixed(2)),
  }));

  const metricChartData = comparison
    ? ['expected_return', 'real_return', 'volatility', 'liquidity_score'].map((key) => ({
        metric: key.replace('_', ' '),
        Original: Number(((comparison.metric_diffs[key]?.original ?? 0) * 100).toFixed(2)),
        Scenario: Number(((comparison.metric_diffs[key]?.scenario ?? 0) * 100).toFixed(2)),
      }))
    : [];

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '1.35rem' }}>
      {/* Header */}
      <div className="card" style={{ padding: '1.15rem 1.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.35rem', flexWrap: 'wrap' }}>
          <span className="badge badge-blue">Scenario Analysis (UI-05)</span>
          {activeScenario && (
            <span
              className={`badge ${
                activeScenario.status === 'COMPLETED'
                  ? 'badge-emerald'
                  : activeScenario.status === 'FAILED'
                  ? 'badge-rose'
                  : 'badge-indigo'
              }`}
            >
              Scenario: {activeScenario.status}
            </span>
          )}
        </div>
        <h1 style={{ fontSize: '1.35rem', fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--text-primary)' }}>
          What-if Scenario Simulator
        </h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.84rem', marginTop: '0.2rem' }}>
          Modify investment parameters and re-run NSGA-II optimization in an isolated scenario without altering your original recommendation.
        </p>
      </div>

      {!hasCompletedRec && (
        <div className="card" style={{ padding: '2rem 1.5rem', textAlign: 'center' }}>
          <GitCompare size={28} color="var(--primary)" style={{ margin: '0 auto 0.65rem' }} />
          <h2 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.35rem' }}>
            No Completed Portfolio Recommendation Selected
          </h2>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', maxWidth: 520, margin: '0 auto 1rem' }}>
            Generate a baseline portfolio recommendation on the Dashboard first, then compare isolated What-If scenarios here.
          </p>
          <Link to="/" className="btn btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
            Go to Dashboard
          </Link>
        </div>
      )}

      {hasCompletedRec && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(330px, 1fr))', gap: '1.25rem' }}>
          {/* Scenario Controls */}
          <form onSubmit={handleSimulate} className="card" style={{ padding: '1.35rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
            <h2 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              Scenario Parameters
            </h2>

            <div>
              <label htmlFor="wi-name" style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                Scenario Name
              </label>
              <input
                id="wi-name"
                type="text"
                value={scenarioName}
                onChange={(e) => setScenarioName(e.target.value)}
                required
                style={{ width: '100%', padding: '0.45rem 0.6rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)', background: 'var(--bg-main)', color: 'var(--text-primary)' }}
              />
            </div>

            <div>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '0.35rem' }}>
                Risk Tolerance
              </span>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.45rem' }}>
                {(['Conservative', 'Moderate', 'Aggressive'] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setRisk(lvl)}
                    style={{
                      padding: '0.48rem',
                      borderRadius: 'var(--radius-sm)',
                      background: risk === lvl ? 'var(--primary)' : 'var(--bg-main)',
                      border: risk === lvl ? '1px solid var(--primary)' : '1px solid var(--border-color)',
                      color: risk === lvl ? '#FFFFFF' : 'var(--text-secondary)',
                      fontSize: '0.78rem',
                      fontWeight: 600,
                    }}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              <div>
                <label htmlFor="wi-amount" style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '0.2rem' }}>
                  Investment Amount (₹)
                </label>
                <input
                  id="wi-amount"
                  type="number"
                  min={1000}
                  step={1000}
                  value={amount}
                  onChange={(e) => setAmount(Number(e.target.value))}
                  style={{ width: '100%', padding: '0.42rem 0.55rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)', background: 'var(--bg-main)', color: 'var(--text-primary)' }}
                />
              </div>
              <div>
                <label htmlFor="wi-horizon" style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '0.2rem' }}>
                  Horizon (Years)
                </label>
                <input
                  id="wi-horizon"
                  type="number"
                  min={1}
                  max={50}
                  value={horizon}
                  onChange={(e) => setHorizon(Number(e.target.value))}
                  style={{ width: '100%', padding: '0.42rem 0.55rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)', background: 'var(--bg-main)', color: 'var(--text-primary)' }}
                />
              </div>
              <div>
                <label htmlFor="wi-liquidity" style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '0.2rem' }}>
                  Liquidity Preference
                </label>
                <select
                  id="wi-liquidity"
                  value={liquidityPref}
                  onChange={(e) => setLiquidityPref(e.target.value as 'Low' | 'Medium' | 'High')}
                  style={{ width: '100%', padding: '0.42rem 0.55rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)', background: 'var(--bg-main)', color: 'var(--text-primary)' }}
                >
                  <option value="Low">Low</option>
                  <option value="Medium">Medium</option>
                  <option value="High">High</option>
                </select>
              </div>
              <div>
                <label htmlFor="wi-min-w" style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '0.2rem' }}>
                  Min Weight (0–0.5)
                </label>
                <input
                  id="wi-min-w"
                  type="number"
                  min={0}
                  max={0.5}
                  step={0.05}
                  value={minWeight}
                  onChange={(e) => setMinWeight(Number(e.target.value))}
                  style={{ width: '100%', padding: '0.42rem 0.55rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)', background: 'var(--bg-main)', color: 'var(--text-primary)' }}
                />
              </div>
              <div>
                <label htmlFor="wi-max-w" style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '0.2rem' }}>
                  Max Weight (0.1–1.0)
                </label>
                <input
                  id="wi-max-w"
                  type="number"
                  min={0.1}
                  max={1.0}
                  step={0.05}
                  value={maxWeight}
                  onChange={(e) => setMaxWeight(Number(e.target.value))}
                  style={{ width: '100%', padding: '0.42rem 0.55rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)', background: 'var(--bg-main)', color: 'var(--text-primary)' }}
                />
              </div>
              <div>
                <label htmlFor="wi-inflation" style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '0.2rem' }}>
                  Inflation Rate
                </label>
                <input
                  id="wi-inflation"
                  type="number"
                  min={0}
                  max={0.3}
                  step={0.005}
                  value={inflationRate}
                  onChange={(e) => setInflationRate(Number(e.target.value))}
                  style={{ width: '100%', padding: '0.42rem 0.55rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)', background: 'var(--bg-main)', color: 'var(--text-primary)' }}
                />
              </div>
              <div>
                <label htmlFor="wi-rf" style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '0.2rem' }}>
                  Risk-Free Rate
                </label>
                <input
                  id="wi-rf"
                  type="number"
                  min={0}
                  max={0.3}
                  step={0.005}
                  value={riskFreeRate}
                  onChange={(e) => setRiskFreeRate(Number(e.target.value))}
                  style={{ width: '100%', padding: '0.42rem 0.55rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)', background: 'var(--bg-main)', color: 'var(--text-primary)' }}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting || isPolling}
              className="btn-primary"
              style={{ marginTop: '0.25rem', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.45rem' }}
            >
              <RefreshCw size={15} className={isSubmitting || isPolling ? 'spin' : ''} />
              <span>{isSubmitting || isPolling ? 'Re-optimizing NSGA-II...' : 'Run What-If Simulation'}</span>
            </button>
          </form>

          {/* Original vs Scenario Summary */}
          <div className="card" style={{ padding: '1.35rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <h2 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              Original vs. Scenario Comparison
            </h2>

            {error && (
              <div role="alert" style={{ padding: '0.75rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--accent-rose)', display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.81rem' }}>
                <AlertCircle size={16} color="var(--accent-rose)" />
                <span>{error}</span>
              </div>
            )}

            {!comparison && !error && (
              <div style={{ padding: '1.5rem', borderRadius: 'var(--radius-md)', border: '1px dashed var(--border-strong)', background: 'var(--bg-main)', textAlign: 'center', fontSize: '0.83rem', color: 'var(--text-muted)' }}>
                {origSelected
                  ? `Baseline Portfolio #${origSelected.portfolio_id} loaded (Return: ${(origSelected.metrics.expected_return * 100).toFixed(2)}%, Volatility: ${(origSelected.metrics.volatility * 100).toFixed(2)}%). Submit a scenario to compare.`
                  : 'Submit a scenario to generate an isolated NSGA-II comparison.'}
              </div>
            )}

            {comparison && (
              <>
                {activeScenario?.original_parameters && (
                  <div
                    style={{
                      padding: '0.55rem 0.7rem',
                      background: 'var(--bg-main)',
                      borderRadius: 'var(--radius-sm)',
                      border: '1px solid var(--border-color)',
                      fontSize: '0.76rem',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <strong>Original Parameters:</strong>{' '}
                    {String(activeScenario.original_parameters.risk_tolerance ?? 'Moderate')} ·{' '}
                    {String(activeScenario.original_parameters.investment_horizon ?? 5)} yrs · ₹
                    {Number(activeScenario.original_parameters.investment_amount ?? 100000).toLocaleString()}
                  </div>
                )}

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                  {Object.entries(comparison.metric_diffs).map(([key, diff]) => (
                    <div
                      key={key}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        padding: '0.45rem 0.65rem',
                        background: 'var(--bg-main)',
                        borderRadius: 'var(--radius-sm)',
                        border: '1px solid var(--border-color)',
                        fontSize: '0.8rem',
                      }}
                    >
                      <span style={{ fontWeight: 600, color: 'var(--text-primary)', textTransform: 'capitalize' }}>
                        {key.replace('_', ' ')}
                      </span>
                      <span className="font-mono" style={{ color: 'var(--text-secondary)' }}>
                        {key === 'sharpe_ratio'
                          ? `${diff.original.toFixed(2)} → ${diff.scenario.toFixed(2)} (${diff.absolute_diff >= 0 ? '+' : ''}${diff.absolute_diff.toFixed(2)})`
                          : `${(diff.original * 100).toFixed(2)}% → ${(diff.scenario * 100).toFixed(2)}% (${diff.absolute_diff >= 0 ? '+' : ''}${(diff.absolute_diff * 100).toFixed(2)}%)`}
                      </span>
                    </div>
                  ))}
                </div>

                <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                  {comparison.tradeoff_note}
                </p>
              </>
            )}
          </div>
        </div>
      )}

      {/* Comparison Charts */}
      {comparison && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '1.25rem' }}>
          <div className="card" style={{ padding: '1.25rem 1.4rem' }}>
            <h2 style={{ fontSize: '0.95rem', fontWeight: 700, marginBottom: '0.75rem' }}>
              Allocation Weights: Original vs. Scenario (%)
            </h2>
            <div style={{ height: 240 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={allocationChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
                  <XAxis dataKey="symbol" tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} />
                  <YAxis tick={{ fontSize: 11, fill: 'var(--text-muted)' }} unit="%" />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="Original" fill="var(--text-muted)" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Scenario" fill="var(--primary)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="card" style={{ padding: '1.25rem 1.4rem' }}>
            <h2 style={{ fontSize: '0.95rem', fontWeight: 700, marginBottom: '0.75rem' }}>
              Portfolio Metrics Comparison (%)
            </h2>
            <div style={{ height: 240 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={metricChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
                  <XAxis dataKey="metric" tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} />
                  <YAxis tick={{ fontSize: 11, fill: 'var(--text-muted)' }} unit="%" />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="Original" fill="var(--text-muted)" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Scenario" fill="var(--accent-emerald)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Saved Scenarios History */}
      {scenarios.length > 0 && (
        <div className="card" style={{ padding: '1.15rem 1.4rem' }}>
          <h2 style={{ fontSize: '0.95rem', fontWeight: 700, marginBottom: '0.65rem' }}>
            Scenario History ({scenarios.length})
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
            {scenarios.map((scen) => (
              <div
                key={scen.scenario_id}
                style={{
                  padding: '0.55rem 0.75rem',
                  borderRadius: 'var(--radius-sm)',
                  border: activeScenario?.scenario_id === scen.scenario_id ? '1px solid var(--primary)' : '1px solid var(--border-color)',
                  background: 'var(--bg-main)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '0.75rem',
                }}
              >
                <button
                  type="button"
                  onClick={() => selectScenario(scen)}
                  style={{ background: 'none', border: 'none', textAlign: 'left', flex: 1, fontSize: '0.82rem', color: 'var(--text-primary)', fontWeight: 600 }}
                >
                  {scen.scenario_name} · {scen.status}
                </button>
                {recommendationId && (
                  <button
                    type="button"
                    aria-label={`Delete ${scen.scenario_name}`}
                    onClick={() => removeScenario(recommendationId, scen.scenario_id)}
                    style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
                  >
                    <Trash2 size={15} />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
