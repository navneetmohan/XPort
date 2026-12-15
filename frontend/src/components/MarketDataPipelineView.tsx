import React, { useEffect, useMemo, useState } from 'react';
import {
  Database,
  RefreshCw,
  CheckCircle2,
  Clock,
  ChevronRight,
  AlertCircle,
  Search,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Layers,
  Activity,
  Cpu,
  HardDrive,
  FilterX,
} from 'lucide-react';
import { useMarketDataStore } from '../stores/useMarketDataStore';
import { PipelineInstrumentStatus } from '../types';
import { InstrumentInspector } from './InstrumentInspector';

type SortField =
  | 'symbol'
  | 'asset_class'
  | 'market_data_records'
  | 'market_latest_date'
  | 'features_records';
type SortDirection = 'asc' | 'desc';

const ASSET_CLASS_META: Record<string, { label: string; className: string }> = {
  stocks: { label: 'Stock', className: 'badge badge-blue' },
  mutual_funds: { label: 'Mutual Fund', className: 'badge badge-indigo' },
  gold: { label: 'Gold', className: 'badge badge-amber' },
  bonds: { label: 'Bond / Gilt', className: 'badge badge-neutral' },
  cash: { label: 'Cash', className: 'badge badge-neutral' },
};

const formatAssetClassBadge = (ac: string) => {
  const key = ac.toLowerCase();
  const meta = ASSET_CLASS_META[key];
  if (meta) {
    return <span className={meta.className}>{meta.label}</span>;
  }
  return <span className="badge badge-neutral">{ac}</span>;
};

const formatTimestamp = (iso?: string): string | null => {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export const MarketDataPipelineView: React.FC = () => {
  const {
    pipelineStatus,
    activeTask,
    isLoading,
    isRefreshing,
    error,
    selectedSymbol,
    symbolMarketData,
    symbolFeatures,
    loadPipelineStatus,
    triggerRefresh,
    pollTask,
    selectSymbol,
    clearSelectedSymbol,
  } = useMarketDataStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [assetFilter, setAssetFilter] = useState<string>('all');
  const [sortField, setSortField] = useState<SortField>('symbol');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');

  useEffect(() => {
    loadPipelineStatus();
  }, [loadPipelineStatus]);

  // Poll active task if in progress
  useEffect(() => {
    if (!activeTask || activeTask.ready) return;

    const interval = setInterval(async () => {
      await pollTask(activeTask.task_id);
    }, 2000);

    return () => clearInterval(interval);
  }, [activeTask, pollTask]);

  const handleRefresh = async () => {
    await triggerRefresh();
  };

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection(field === 'symbol' || field === 'asset_class' ? 'asc' : 'desc');
    }
  };

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) {
      return <ArrowUpDown size={12} style={{ opacity: 0.45 }} />;
    }
    return sortDirection === 'asc' ? (
      <ArrowUp size={12} color="var(--primary)" />
    ) : (
      <ArrowDown size={12} color="var(--primary)" />
    );
  };

  const instruments = pipelineStatus?.instruments ?? [];

  const assetClassOptions = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const inst of instruments) {
      const key = inst.asset_class.toLowerCase();
      counts[key] = (counts[key] || 0) + 1;
    }
    return Object.entries(counts).map(([key, count]) => ({
      key,
      label: ASSET_CLASS_META[key]?.label ?? key.replace('_', ' '),
      count,
    }));
  }, [instruments]);

  const filteredAndSortedInstruments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = instruments.filter((inst) => {
      const matchesAsset =
        assetFilter === 'all' || inst.asset_class.toLowerCase() === assetFilter;
      const matchesSearch =
        !q ||
        inst.symbol.toLowerCase().includes(q) ||
        inst.name.toLowerCase().includes(q);
      return matchesAsset && matchesSearch;
    });

    const compare = (a: PipelineInstrumentStatus, b: PipelineInstrumentStatus) => {
      let result = 0;
      switch (sortField) {
        case 'symbol':
          result = a.symbol.localeCompare(b.symbol);
          break;
        case 'asset_class':
          result = a.asset_class.localeCompare(b.asset_class);
          break;
        case 'market_data_records':
          result = a.market_data_records - b.market_data_records;
          break;
        case 'market_latest_date':
          result = (a.market_latest_date || '').localeCompare(b.market_latest_date || '');
          break;
        case 'features_records':
          result = a.features_records - b.features_records;
          break;
      }
      return sortDirection === 'asc' ? result : -result;
    };

    return [...filtered].sort(compare);
  }, [instruments, searchQuery, assetFilter, sortField, sortDirection]);

  const selectedInstrumentMeta = useMemo(
    () => instruments.find((i) => i.symbol === selectedSymbol),
    [instruments, selectedSymbol]
  );

  const isSyncing = Boolean(isRefreshing || (activeTask && !activeTask.ready));
  const totalUniverse = pipelineStatus?.total_universe_instruments ?? 0;
  const marketReady = pipelineStatus?.instruments_with_market_data ?? 0;
  const featuresReady = pipelineStatus?.instruments_with_features ?? 0;
  const marketPct = totalUniverse > 0 ? Math.round((marketReady / totalUniverse) * 100) : 0;
  const featuresPct = totalUniverse > 0 ? Math.round((featuresReady / totalUniverse) * 100) : 0;
  const lastSyncLabel = formatTimestamp(pipelineStatus?.timestamp);

  const getPipelineOperationalBadge = () => {
    if (isSyncing) {
      return <span className="badge badge-blue">Syncing</span>;
    }
    if (error && !pipelineStatus) {
      return <span className="badge badge-rose">Error</span>;
    }
    if (!pipelineStatus) {
      return (
        <span className="badge badge-neutral">
          {isLoading ? 'Loading' : 'Unavailable'}
        </span>
      );
    }
    const statusLower = pipelineStatus.status.toLowerCase();
    if (statusLower === 'operational' || statusLower === 'ok') {
      return <span className="badge badge-emerald">Operational</span>;
    }
    return <span className="badge badge-amber">{pipelineStatus.status}</span>;
  };

  const renderMetricState = (
    value: React.ReactNode,
    subtext: string,
    progressPct?: number,
    progressColor: string = 'var(--primary)'
  ) => {
    if (isLoading && !pipelineStatus) {
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', marginTop: '0.4rem' }}>
          <div className="skeleton" style={{ height: '1.65rem', width: '48%' }} />
          <div className="skeleton" style={{ height: '0.75rem', width: '75%' }} />
        </div>
      );
    }

    if (!pipelineStatus) {
      return (
        <>
          <div
            className="tabular-nums"
            style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--text-muted)', marginTop: '0.25rem' }}
          >
            —
          </div>
          <div style={{ fontSize: '0.73rem', color: error ? 'var(--accent-rose)' : 'var(--text-muted)', marginTop: '0.2rem' }}>
            {error ? 'Error loading metric' : 'Unavailable'}
          </div>
        </>
      );
    }

    return (
      <>
        <div
          className="tabular-nums"
          style={{ fontSize: '1.4rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '0.25rem', lineHeight: 1.2 }}
        >
          {value}
        </div>
        <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
          {subtext}
        </div>
        {typeof progressPct === 'number' && (
          <div
            style={{
              marginTop: '0.55rem',
              height: '4px',
              width: '100%',
              background: 'var(--bg-subtle)',
              borderRadius: 'var(--radius-full)',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                height: '100%',
                width: `${Math.min(100, Math.max(0, progressPct))}%`,
                background: progressColor,
                borderRadius: 'var(--radius-full)',
                transition: 'width 0.3s ease',
              }}
            />
          </div>
        )}
      </>
    );
  };

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Compact Pipeline Control + 4 Metric Cards */}
      <div className="card" style={{ padding: '1.25rem 1.5rem' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.85rem',
            marginBottom: '1rem',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
              <Database size={17} strokeWidth={2} color="var(--primary)" />
              <h2 style={{ fontSize: '1.02rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                Market Data &amp; Feature Engineering Pipeline
              </h2>
              {getPipelineOperationalBadge()}
            </div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.85rem',
                flexWrap: 'wrap',
                fontSize: '0.78rem',
                color: 'var(--text-secondary)',
              }}
            >
              <span>
                Last sync:{' '}
                <strong style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
                  {lastSyncLabel ?? (isLoading ? 'Checking...' : 'Unavailable')}
                </strong>
              </span>
              {pipelineStatus && (
                <span>
                  Readiness:{' '}
                  <strong style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
                    {featuresReady}/{totalUniverse} instruments ready
                  </strong>
                </span>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <button
              type="button"
              onClick={handleRefresh}
              disabled={isSyncing}
              className="btn-primary"
              style={{ padding: '0.48rem 0.9rem', fontSize: '0.81rem' }}
            >
              <RefreshCw size={14} className={isSyncing ? 'spin' : ''} />
              <span>
                {isRefreshing
                  ? 'Dispatching...'
                  : activeTask && !activeTask.ready
                  ? 'Syncing Pipeline...'
                  : 'Refresh Market Pipeline'}
              </span>
            </button>
          </div>
        </div>

        {/* Error Indicator */}
        {error && (
          <div
            style={{
              padding: '0.65rem 0.9rem',
              borderRadius: 'var(--radius-sm)',
              background: 'var(--accent-rose-subtle)',
              border: '1px solid var(--accent-rose-border)',
              color: 'var(--accent-rose)',
              fontSize: '0.8rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.75rem',
              marginBottom: '1rem',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <AlertCircle size={15} />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => loadPipelineStatus()}
              className="btn-secondary"
              style={{ padding: '0.28rem 0.65rem', fontSize: '0.74rem' }}
            >
              Retry
            </button>
          </div>
        )}

        {/* Active Celery Task Progress / Result */}
        {activeTask && (
          <div
            style={{
              marginBottom: '1rem',
              padding: '0.7rem 0.95rem',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--border-color)',
              background: 'var(--bg-main)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '0.6rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.79rem' }}>
              <Clock size={14} color="var(--primary)" className={!activeTask.ready ? 'spin' : ''} />
              <span style={{ color: 'var(--text-secondary)' }}>Pipeline Task</span>
              <code className="font-mono" style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
                {activeTask.task_id}
              </code>
              <span
                className={`badge ${
                  activeTask.status === 'SUCCESS'
                    ? 'badge-emerald'
                    : activeTask.status === 'FAILURE'
                    ? 'badge-rose'
                    : 'badge-blue'
                }`}
              >
                {activeTask.status}
              </span>
            </div>

            {activeTask.result && (
              <div className="tabular-nums" style={{ fontSize: '0.77rem', color: 'var(--text-secondary)' }}>
                Fetched:{' '}
                <strong style={{ color: 'var(--text-primary)' }}>
                  {activeTask.result.rows_fetched ?? activeTask.result.market_data?.rows_fetched ?? 0}
                </strong>{' '}
                • Persisted:{' '}
                <strong style={{ color: 'var(--text-primary)' }}>
                  {activeTask.result.rows_inserted_updated ??
                    activeTask.result.market_data?.rows_inserted_updated ??
                    0}
                </strong>
              </div>
            )}

            {activeTask.error && (
              <div style={{ fontSize: '0.77rem', color: 'var(--accent-rose)' }}>
                {activeTask.error}
              </div>
            )}
          </div>
        )}

        {/* Four Compact Pipeline Metric Cards */}
        <div className="kpi-grid">
          <div
            style={{
              padding: '0.9rem 1rem',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-main)',
              border: '1px solid var(--border-color)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '0.73rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                Universe Tickers
              </span>
              <Layers size={14} color="var(--primary)" />
            </div>
            {renderMetricState(
              pipelineStatus?.total_universe_instruments,
              'Configured multi-asset universe'
            )}
          </div>

          <div
            style={{
              padding: '0.9rem 1rem',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-main)',
              border: '1px solid var(--border-color)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '0.73rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                Market Data Ready
              </span>
              <Activity size={14} color="var(--accent-emerald)" />
            </div>
            {renderMetricState(
              <span>
                {marketReady}
                <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                  /{totalUniverse}
                </span>
              </span>,
              `${marketPct}% OHLCV coverage`,
              marketPct,
              'var(--accent-emerald)'
            )}
          </div>

          <div
            style={{
              padding: '0.9rem 1rem',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-main)',
              border: '1px solid var(--border-color)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '0.73rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                Features Ready
              </span>
              <Cpu size={14} color="var(--primary)" />
            </div>
            {renderMetricState(
              <span>
                {featuresReady}
                <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                  /{totalUniverse}
                </span>
              </span>,
              `${featuresPct}% SMA, EMA, RSI, MACD`,
              featuresPct,
              'var(--primary)'
            )}
          </div>

          <div
            style={{
              padding: '0.9rem 1rem',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-main)',
              border: '1px solid var(--border-color)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '0.73rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                Total Stored Records
              </span>
              <HardDrive size={14} color="var(--text-secondary)" />
            </div>
            {renderMetricState(
              pipelineStatus ? pipelineStatus.total_market_records.toLocaleString() : null,
              pipelineStatus
                ? `${pipelineStatus.total_feature_records.toLocaleString()} engineered rows`
                : 'PostgreSQL time-series bars'
            )}
          </div>
        </div>
      </div>

      {/* Instrument Universe Table */}
      <div className="card" style={{ padding: '1.25rem 1.5rem' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.85rem',
            marginBottom: '0.9rem',
          }}
        >
          <div>
            <h3 style={{ fontSize: '0.98rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              Configured Instrument Universe &amp; Feature Availability
            </h3>
            <p style={{ fontSize: '0.77rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>
              {pipelineStatus
                ? `Showing ${filteredAndSortedInstruments.length} of ${instruments.length} configured instruments`
                : 'Inspect raw OHLCV records and technical indicators per instrument'}
            </p>
          </div>

          {/* Search Input */}
          <div style={{ position: 'relative', minWidth: '220px', flex: '0 1 260px' }}>
            <Search
              size={14}
              color="var(--text-muted)"
              style={{
                position: 'absolute',
                left: '0.7rem',
                top: '50%',
                transform: 'translateY(-50%)',
                pointerEvents: 'none',
              }}
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search symbol or name..."
              aria-label="Search instruments"
              style={{ width: '100%', paddingLeft: '2rem', fontSize: '0.8rem' }}
            />
          </div>
        </div>

        {/* Asset Class Filter Pills */}
        {assetClassOptions.length > 0 && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              flexWrap: 'wrap',
              marginBottom: '0.9rem',
            }}
          >
            <button
              type="button"
              onClick={() => setAssetFilter('all')}
              style={{
                padding: '0.28rem 0.65rem',
                borderRadius: 'var(--radius-full)',
                fontSize: '0.74rem',
                fontWeight: 600,
                border: assetFilter === 'all' ? '1px solid var(--primary-border)' : '1px solid var(--border-color)',
                background: assetFilter === 'all' ? 'var(--primary-subtle)' : 'var(--bg-main)',
                color: assetFilter === 'all' ? 'var(--primary)' : 'var(--text-secondary)',
              }}
            >
              All ({instruments.length})
            </button>
            {assetClassOptions.map((opt) => {
              const active = assetFilter === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setAssetFilter(opt.key)}
                  style={{
                    padding: '0.28rem 0.65rem',
                    borderRadius: 'var(--radius-full)',
                    fontSize: '0.74rem',
                    fontWeight: 600,
                    border: active ? '1px solid var(--primary-border)' : '1px solid var(--border-color)',
                    background: active ? 'var(--primary-subtle)' : 'var(--bg-main)',
                    color: active ? 'var(--primary)' : 'var(--text-secondary)',
                  }}
                >
                  {opt.label} ({opt.count})
                </button>
              );
            })}
          </div>
        )}

        {/* Table Container with Responsive Horizontal Scroll */}
        <div
          style={{
            overflowX: 'auto',
            border: '1px solid var(--border-color)',
            borderRadius: 'var(--radius-md)',
          }}
        >
          <table className="data-table" style={{ minWidth: '760px' }}>
            <thead>
              <tr>
                <th>
                  <button
                    type="button"
                    onClick={() => handleSort('symbol')}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', color: 'inherit', fontWeight: 'inherit', fontSize: 'inherit', textTransform: 'inherit' }}
                  >
                    <span>Symbol</span>
                    {renderSortIcon('symbol')}
                  </button>
                </th>
                <th>
                  <button
                    type="button"
                    onClick={() => handleSort('asset_class')}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', color: 'inherit', fontWeight: 'inherit', fontSize: 'inherit', textTransform: 'inherit' }}
                  >
                    <span>Asset Class</span>
                    {renderSortIcon('asset_class')}
                  </button>
                </th>
                <th>Provider</th>
                <th>
                  <button
                    type="button"
                    onClick={() => handleSort('market_data_records')}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', color: 'inherit', fontWeight: 'inherit', fontSize: 'inherit', textTransform: 'inherit' }}
                  >
                    <span>Market Data</span>
                    {renderSortIcon('market_data_records')}
                  </button>
                </th>
                <th>
                  <button
                    type="button"
                    onClick={() => handleSort('market_latest_date')}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', color: 'inherit', fontWeight: 'inherit', fontSize: 'inherit', textTransform: 'inherit' }}
                  >
                    <span>Date Coverage</span>
                    {renderSortIcon('market_latest_date')}
                  </button>
                </th>
                <th>
                  <button
                    type="button"
                    onClick={() => handleSort('features_records')}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', color: 'inherit', fontWeight: 'inherit', fontSize: 'inherit', textTransform: 'inherit' }}
                  >
                    <span>Features</span>
                    {renderSortIcon('features_records')}
                  </button>
                </th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && !pipelineStatus ? (
                Array.from({ length: 4 }).map((_, idx) => (
                  <tr key={idx}>
                    <td>
                      <div className="skeleton" style={{ height: '14px', width: '90px', marginBottom: '4px' }} />
                      <div className="skeleton" style={{ height: '10px', width: '130px' }} />
                    </td>
                    <td><div className="skeleton" style={{ height: '20px', width: '70px' }} /></td>
                    <td><div className="skeleton" style={{ height: '14px', width: '85px' }} /></td>
                    <td><div className="skeleton" style={{ height: '14px', width: '65px' }} /></td>
                    <td><div className="skeleton" style={{ height: '14px', width: '140px' }} /></td>
                    <td><div className="skeleton" style={{ height: '20px', width: '80px' }} /></td>
                    <td style={{ textAlign: 'right' }}><div className="skeleton" style={{ height: '26px', width: '74px', marginLeft: 'auto' }} /></td>
                  </tr>
                ))
              ) : filteredAndSortedInstruments.length > 0 ? (
                filteredAndSortedInstruments.map((inst) => {
                  const isSelected = selectedSymbol === inst.symbol;
                  return (
                    <tr
                      key={inst.symbol}
                      style={{
                        background: isSelected ? 'var(--primary-subtle)' : undefined,
                      }}
                    >
                      <td>
                        <div className="font-mono" style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.82rem' }}>
                          {inst.symbol}
                        </div>
                        <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                          {inst.name}
                        </div>
                      </td>
                      <td>{formatAssetClassBadge(inst.asset_class)}</td>
                      <td style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                        {inst.is_yahoo_supported ? 'Yahoo Finance' : 'Fixed Benchmark'}
                      </td>
                      <td className="tabular-nums">
                        {inst.has_market_data ? (
                          <span style={{ color: 'var(--accent-emerald)', fontWeight: 600, fontSize: '0.81rem' }}>
                            {inst.market_data_records.toLocaleString()} bars
                          </span>
                        ) : (
                          <span className="badge badge-neutral">Pending Sync</span>
                        )}
                      </td>
                      <td className="font-mono" style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                        {inst.market_earliest_date && inst.market_latest_date
                          ? `${inst.market_earliest_date} → ${inst.market_latest_date}`
                          : inst.market_latest_date || '—'}
                      </td>
                      <td>
                        {inst.has_features ? (
                          <span className="badge badge-emerald">
                            <CheckCircle2 size={11} />
                            <span className="tabular-nums">{inst.features_records.toLocaleString()} rows</span>
                          </span>
                        ) : (
                          <span className="badge badge-neutral">Not Computed</span>
                        )}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          onClick={() =>
                            isSelected ? clearSelectedSymbol() : selectSymbol(inst.symbol)
                          }
                          className={isSelected ? 'btn-primary' : 'btn-secondary'}
                          style={{
                            padding: '0.32rem 0.68rem',
                            fontSize: '0.75rem',
                            borderRadius: 'var(--radius-sm)',
                          }}
                        >
                          <span>{isSelected ? 'Viewing' : 'Inspect'}</span>
                          <ChevronRight size={13} />
                        </button>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7} style={{ padding: '2.25rem 1rem', textAlign: 'center' }}>
                    {instruments.length > 0 ? (
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.55rem' }}>
                        <FilterX size={22} color="var(--text-muted)" />
                        <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                          No instruments match your filter
                        </div>
                        <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                          Adjust your search term or clear the asset-class filter.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setSearchQuery('');
                            setAssetFilter('all');
                          }}
                          className="btn-secondary"
                          style={{ padding: '0.35rem 0.75rem', fontSize: '0.76rem', marginTop: '0.2rem' }}
                        >
                          Clear filters
                        </button>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem' }}>
                        <Database size={22} color="var(--text-muted)" />
                        <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                          {error ? 'Unable to load instrument universe' : 'No instruments available'}
                        </div>
                        <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                          {error
                            ? 'Check backend API connectivity and retry.'
                            : 'Refresh the market pipeline once the backend is connected.'}
                        </p>
                      </div>
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Selected Instrument Inspection Panel */}
      {selectedSymbol && (
        <InstrumentInspector
          symbol={selectedSymbol}
          instrumentName={selectedInstrumentMeta?.name}
          assetClass={selectedInstrumentMeta?.asset_class}
          marketData={symbolMarketData}
          features={symbolFeatures}
          onClose={clearSelectedSymbol}
        />
      )}
    </section>
  );
};

export default MarketDataPipelineView;
