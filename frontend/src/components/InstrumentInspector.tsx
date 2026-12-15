import React, { useMemo, useState } from 'react';
import { TrendingUp, X, BarChart3, Table2 } from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { EngineeredFeatureRecord, MarketDataRecord } from '../types';

interface InstrumentInspectorProps {
  symbol: string;
  instrumentName?: string;
  assetClass?: string;
  marketData: MarketDataRecord[] | null;
  features: EngineeredFeatureRecord[] | null;
  onClose: () => void;
}

const formatShortDate = (dateStr: string): string => {
  if (!dateStr) return '';
  return dateStr.slice(0, 10);
};

export const InstrumentInspector: React.FC<InstrumentInspectorProps> = ({
  symbol,
  instrumentName,
  assetClass,
  marketData,
  features,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'market' | 'features'>('market');
  const isLoading = marketData === null || features === null;

  const ohlcvChartData = useMemo(() => {
    if (!marketData || marketData.length === 0) return [];
    return [...marketData]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((m) => ({
        date: formatShortDate(m.date),
        close: m.close ?? null,
        high: m.high ?? null,
        low: m.low ?? null,
      }));
  }, [marketData]);

  const featureChartData = useMemo(() => {
    if (!features || features.length === 0) return [];
    return [...features]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((f) => ({
        date: formatShortDate(f.date),
        sma_20: f.sma_20 ?? null,
        sma_50: f.sma_50 ?? null,
        ema_20: f.ema_20 ?? null,
        rsi_14: f.rsi_14 ?? null,
      }));
  }, [features]);

  return (
    <div
      className="card animate-fade-in"
      style={{ padding: '1.25rem 1.5rem', borderColor: 'var(--primary-border)' }}
    >
      {/* Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: '1rem',
          marginBottom: '1rem',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          <div
            style={{
              width: '2rem',
              height: '2rem',
              borderRadius: 'var(--radius-sm)',
              background: 'var(--primary-subtle)',
              border: '1px solid var(--primary-border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <TrendingUp size={16} color="var(--primary)" />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                Inspect Instrument:{' '}
                <span className="font-mono" style={{ color: 'var(--primary)' }}>
                  {symbol}
                </span>
              </h3>
              {assetClass && (
                <span className="badge badge-neutral" style={{ textTransform: 'capitalize' }}>
                  {assetClass.replace('_', ' ')}
                </span>
              )}
            </div>
            {instrumentName && (
              <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                {instrumentName}
              </div>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close instrument inspector"
          className="btn-ghost"
          style={{ padding: '0.35rem', borderRadius: 'var(--radius-sm)' }}
        >
          <X size={18} />
        </button>
      </div>

      {/* Tabs */}
      <div
        style={{
          display: 'flex',
          gap: '0.35rem',
          marginBottom: '1rem',
          borderBottom: '1px solid var(--border-color)',
          paddingBottom: '0.6rem',
          flexWrap: 'wrap',
        }}
      >
        <button
          type="button"
          onClick={() => setActiveTab('market')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.4rem',
            padding: '0.4rem 0.8rem',
            borderRadius: 'var(--radius-sm)',
            background: activeTab === 'market' ? 'var(--primary-subtle)' : 'transparent',
            border: activeTab === 'market' ? '1px solid var(--primary-border)' : '1px solid transparent',
            color: activeTab === 'market' ? 'var(--primary)' : 'var(--text-secondary)',
            fontWeight: 600,
            fontSize: '0.8rem',
          }}
        >
          <Table2 size={14} />
          <span>Recent Raw OHLCV Data</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('features')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.4rem',
            padding: '0.4rem 0.8rem',
            borderRadius: 'var(--radius-sm)',
            background: activeTab === 'features' ? 'var(--primary-subtle)' : 'transparent',
            border: activeTab === 'features' ? '1px solid var(--primary-border)' : '1px solid transparent',
            color: activeTab === 'features' ? 'var(--primary)' : 'var(--text-secondary)',
            fontWeight: 600,
            fontSize: '0.8rem',
          }}
        >
          <BarChart3 size={14} />
          <span>Engineered Features (SMA, EMA, RSI, MACD)</span>
        </button>
      </div>

      {isLoading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', padding: '1rem 0' }}>
          <div className="skeleton" style={{ height: '140px', width: '100%' }} />
          <div className="skeleton" style={{ height: '24px', width: '100%' }} />
          <div className="skeleton" style={{ height: '24px', width: '85%' }} />
        </div>
      ) : activeTab === 'market' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {ohlcvChartData.length > 1 && (
            <div
              style={{
                padding: '0.85rem 1rem 0.5rem',
                background: 'var(--bg-main)',
                border: '1px solid var(--border-color)',
                borderRadius: 'var(--radius-md)',
              }}
            >
              <div style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '0.5rem' }}>
                Recent Close Price Trajectory ({ohlcvChartData.length} bars)
              </div>
              <div style={{ width: '100%', height: 170 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={ohlcvChartData} margin={{ top: 6, right: 12, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="xportCloseFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#2563EB" stopOpacity={0.18} />
                        <stop offset="95%" stopColor="#2563EB" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" vertical={false} />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} tickLine={false} axisLine={false} />
                    <YAxis
                      domain={['auto', 'auto']}
                      tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                      tickLine={false}
                      axisLine={false}
                      width={56}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--bg-card)',
                        borderColor: 'var(--border-color)',
                        borderRadius: '10px',
                        fontSize: '0.78rem',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="close"
                      name="Close"
                      stroke="#2563EB"
                      strokeWidth={2}
                      fill="url(#xportCloseFill)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          <div style={{ overflowX: 'auto', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)' }}>
            <table className="data-table" style={{ minWidth: '640px' }}>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Open</th>
                  <th>High</th>
                  <th>Low</th>
                  <th>Close</th>
                  <th>Adj Close</th>
                  <th style={{ textAlign: 'right' }}>Volume</th>
                </tr>
              </thead>
              <tbody>
                {marketData && marketData.length > 0 ? (
                  marketData.map((m) => (
                    <tr key={m.id}>
                      <td className="font-mono" style={{ fontWeight: 600 }}>
                        {formatShortDate(m.date)}
                      </td>
                      <td className="tabular-nums">{m.open?.toFixed(2) ?? '—'}</td>
                      <td className="tabular-nums">{m.high?.toFixed(2) ?? '—'}</td>
                      <td className="tabular-nums">{m.low?.toFixed(2) ?? '—'}</td>
                      <td className="tabular-nums" style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                        {m.close?.toFixed(2) ?? '—'}
                      </td>
                      <td className="tabular-nums">{m.adj_close?.toFixed(2) ?? '—'}</td>
                      <td className="tabular-nums" style={{ textAlign: 'right' }}>
                        {m.volume != null ? m.volume.toLocaleString() : '—'}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7} style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                      No raw market data bars found. Click &ldquo;Refresh Market Pipeline&rdquo; to sync.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {featureChartData.length > 1 && (
            <div
              style={{
                padding: '0.85rem 1rem 0.5rem',
                background: 'var(--bg-main)',
                border: '1px solid var(--border-color)',
                borderRadius: 'var(--radius-md)',
              }}
            >
              <div style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '0.5rem' }}>
                Moving Averages Overlay (SMA-20, SMA-50, EMA-20)
              </div>
              <div style={{ width: '100%', height: 170 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={featureChartData} margin={{ top: 6, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" vertical={false} />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} tickLine={false} axisLine={false} />
                    <YAxis
                      domain={['auto', 'auto']}
                      tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                      tickLine={false}
                      axisLine={false}
                      width={56}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--bg-card)',
                        borderColor: 'var(--border-color)',
                        borderRadius: '10px',
                        fontSize: '0.78rem',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '0.75rem' }} />
                    <Line type="monotone" dataKey="sma_20" name="SMA 20" stroke="#2563EB" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="sma_50" name="SMA 50" stroke="#64748B" strokeWidth={1.75} dot={false} />
                    <Line type="monotone" dataKey="ema_20" name="EMA 20" stroke="#0284C7" strokeWidth={1.75} strokeDasharray="4 3" dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          <div style={{ overflowX: 'auto', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)' }}>
            <table className="data-table" style={{ minWidth: '720px' }}>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>SMA (20)</th>
                  <th>SMA (50)</th>
                  <th>EMA (20)</th>
                  <th>EMA (50)</th>
                  <th>RSI (14)</th>
                  <th>MACD</th>
                  <th>Signal</th>
                  <th style={{ textAlign: 'right' }}>Daily Ret</th>
                </tr>
              </thead>
              <tbody>
                {features && features.length > 0 ? (
                  features.map((f) => (
                    <tr key={f.id}>
                      <td className="font-mono" style={{ fontWeight: 600 }}>
                        {formatShortDate(f.date)}
                      </td>
                      <td className="tabular-nums">{f.sma_20?.toFixed(2) ?? '—'}</td>
                      <td className="tabular-nums">{f.sma_50?.toFixed(2) ?? '—'}</td>
                      <td className="tabular-nums">{f.ema_20?.toFixed(2) ?? '—'}</td>
                      <td className="tabular-nums">{f.ema_50?.toFixed(2) ?? '—'}</td>
                      <td
                        className="tabular-nums"
                        style={{
                          fontWeight: 600,
                          color:
                            f.rsi_14 == null
                              ? 'var(--text-muted)'
                              : f.rsi_14 > 70
                              ? 'var(--accent-rose)'
                              : f.rsi_14 < 30
                              ? 'var(--accent-emerald)'
                              : 'var(--text-primary)',
                        }}
                      >
                        {f.rsi_14?.toFixed(1) ?? '—'}
                      </td>
                      <td className="tabular-nums">{f.macd?.toFixed(3) ?? '—'}</td>
                      <td className="tabular-nums">{f.macd_signal?.toFixed(3) ?? '—'}</td>
                      <td
                        className="tabular-nums"
                        style={{
                          textAlign: 'right',
                          fontWeight: 600,
                          color:
                            f.daily_return == null
                              ? 'var(--text-muted)'
                              : f.daily_return >= 0
                              ? 'var(--accent-emerald)'
                              : 'var(--accent-rose)',
                        }}
                      >
                        {f.daily_return != null ? `${f.daily_return >= 0 ? '+' : ''}${(f.daily_return * 100).toFixed(2)}%` : '—'}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={9} style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                      No engineered features found for this instrument. Click &ldquo;Refresh Market Pipeline&rdquo; to compute.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
