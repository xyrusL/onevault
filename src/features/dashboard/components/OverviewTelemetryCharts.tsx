import React, { useMemo, useState } from 'react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight } from '@phosphor-icons/react';
import type { PortalSectionId } from '../../../shared/layouts/portal-layout';
import type {
  ApiEndpointHealth,
  CloudflareDailyMetric,
} from '../types/dashboard.types';

interface OverviewTelemetryChartsProps {
  dailyMetrics: CloudflareDailyMetric[];
  endpoints: ApiEndpointHealth[];
  vaultDistribution: Array<{
    name: string;
    count: number;
    percentage: number;
    color: string;
  }>;
  onOpenInfrastructure: () => void;
  onNavigate?: (section: PortalSectionId) => void;
}

type TrafficSeriesFilter = 'both' | 'requests' | 'threats';

export const OverviewTelemetryCharts: React.FC<OverviewTelemetryChartsProps> = ({
  dailyMetrics,
  endpoints,
  vaultDistribution,
  onOpenInfrastructure,
  onNavigate,
}) => {
  const hasTraffic = dailyMetrics.length > 0;
  const [chartMode, setChartMode] = useState<'traffic' | 'latency'>(
    hasTraffic ? 'traffic' : 'latency'
  );
  const [seriesFilter, setSeriesFilter] = useState<TrafficSeriesFilter>('both');

  const effectiveMode = !hasTraffic && chartMode === 'traffic' ? 'latency' : chartMode;

  const trafficData = useMemo(
    () =>
      dailyMetrics.map((d) => ({
        date: d.date.slice(5), // MM-DD
        requests: d.requests,
        threats: d.threats,
      })),
    [dailyMetrics]
  );

  const latencyData = useMemo(
    () =>
      endpoints.map((ep) => ({
        name: ep.name.replace(' API', '').replace(' & 2FA', ''),
        latencyMs: ep.latencyMs,
        status: ep.status,
        uptimePct: ep.uptimePct,
        color:
          ep.status === 'down'
            ? '#EF4444'
            : ep.status === 'degraded'
              ? '#F97316'
              : '#5AF0B3',
      })),
    [endpoints]
  );

  return (
    <section className="h-full rounded-lg border border-default bg-surface-low p-3.5 flex flex-col justify-between gap-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-sans text-sm font-semibold text-fg-primary">
          {effectiveMode === 'traffic'
            ? 'Edge Traffic & Threats'
            : 'Subsystem Latency (ms)'}
        </h2>

        <div className="flex flex-wrap items-center gap-1.5">
          {effectiveMode === 'traffic' && (
            <div className="inline-flex items-center rounded bg-surface-lowest border border-default p-0.5">
              {(
                [
                  { id: 'both', label: 'Both' },
                  { id: 'requests', label: 'Reqs' },
                  { id: 'threats', label: 'Threats' },
                ] as const
              ).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSeriesFilter(s.id)}
                  className={`px-1.5 py-0.5 rounded-sm font-mono text-[10px] font-semibold cursor-pointer ${
                    seriesFilter === s.id
                      ? 'bg-fg-primary text-canvas'
                      : 'text-fg-secondary hover:text-fg-primary'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          )}

          <div className="inline-flex items-center rounded bg-surface-lowest border border-default p-0.5">
            {hasTraffic && (
              <button
                type="button"
                onClick={() => setChartMode('traffic')}
                className={`px-2 py-0.5 rounded-sm font-mono text-[11px] font-semibold cursor-pointer ${
                  effectiveMode === 'traffic'
                    ? 'bg-fg-primary text-canvas'
                    : 'text-fg-secondary hover:text-fg-primary'
                }`}
              >
                Traffic
              </button>
            )}
            <button
              type="button"
              onClick={() => setChartMode('latency')}
              className={`px-2 py-0.5 rounded-sm font-mono text-[11px] font-semibold cursor-pointer ${
                effectiveMode === 'latency'
                  ? 'bg-fg-primary text-canvas'
                  : 'text-fg-secondary hover:text-fg-primary'
              }`}
            >
              Latency
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenInfrastructure}
            className="inline-flex items-center gap-1 font-sans text-xs font-semibold text-fg-secondary hover:text-primary cursor-pointer ml-0.5"
          >
            <span className="hidden sm:inline">Details</span>
            <ArrowRight size={12} />
          </button>
        </div>
      </div>

      {/* Real Data Chart */}
      <div className="h-44 w-full rounded-md bg-surface-lowest border border-default p-2">
        <ResponsiveContainer width="100%" height="100%">
          {effectiveMode === 'traffic' ? (
            <ComposedChart
              data={trafficData}
              margin={{ top: 6, right: 6, left: -14, bottom: 0 }}
            >
              <defs>
                <linearGradient id="ovTrafficGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#7BD0FF" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#7BD0FF" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--surface-high)" vertical={false} />
              <XAxis
                dataKey="date"
                tick={{ fontSize: 10, fill: 'var(--fg-muted)', fontFamily: 'Roboto Mono, monospace' }}
                axisLine={{ stroke: 'var(--border-default)' }}
                tickLine={false}
              />
              <YAxis
                yAxisId="left"
                hide={seriesFilter === 'threats'}
                tick={{ fontSize: 10, fill: 'var(--fg-muted)', fontFamily: 'Roboto Mono, monospace' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                hide={seriesFilter === 'requests'}
                tick={{ fontSize: 10, fill: '#EF4444', fontFamily: 'Roboto Mono, monospace' }}
                axisLine={false}
                tickLine={false}
                width={32}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'var(--surface-low)',
                  border: '1px solid var(--border-default)',
                  borderRadius: '8px',
                  fontSize: '11px',
                  fontFamily: 'Roboto Mono, monospace',
                }}
              />
              {seriesFilter !== 'threats' && (
                <Area
                  yAxisId="left"
                  type="monotone"
                  dataKey="requests"
                  name="Requests"
                  stroke="#7BD0FF"
                  strokeWidth={2}
                  fill="url(#ovTrafficGrad)"
                  isAnimationActive={false}
                />
              )}
              {seriesFilter !== 'requests' && (
                <Bar
                  yAxisId="right"
                  dataKey="threats"
                  name="Threats"
                  fill="#EF4444"
                  radius={[3, 3, 0, 0]}
                  barSize={12}
                  isAnimationActive={false}
                />
              )}
            </ComposedChart>
          ) : (
            <BarChart
              data={latencyData}
              margin={{ top: 6, right: 6, left: -16, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="var(--surface-high)" vertical={false} />
              <XAxis
                dataKey="name"
                tick={{ fontSize: 10, fill: 'var(--fg-muted)', fontFamily: 'Roboto Mono, monospace' }}
                axisLine={{ stroke: 'var(--border-default)' }}
                tickLine={false}
              />
              <YAxis
                unit="ms"
                tick={{ fontSize: 10, fill: 'var(--fg-muted)', fontFamily: 'Roboto Mono, monospace' }}
                axisLine={false}
                tickLine={false}
              />
              <ReferenceLine
                y={100}
                stroke="var(--tertiary)"
                strokeDasharray="4 4"
                label={{
                  value: '100ms',
                  position: 'insideTopRight',
                  fill: 'var(--tertiary)',
                  fontSize: 10,
                  fontFamily: 'Roboto Mono, monospace',
                }}
              />
              <Tooltip
                cursor={{ fill: 'var(--surface-container)' }}
                contentStyle={{
                  backgroundColor: 'var(--surface-low)',
                  border: '1px solid var(--border-default)',
                  borderRadius: '8px',
                  fontSize: '11px',
                  fontFamily: 'Roboto Mono, monospace',
                }}
                formatter={(value) => [`${value} ms`, 'Probe Latency']}
              />
              <Bar dataKey="latencyMs" radius={[4, 4, 0, 0]} barSize={26} isAnimationActive={false}>
                {latencyData.map((entry, idx) => (
                  <Cell key={`cell-${idx}`} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>

      {/* Vault Composition Horizontal Breakdown */}
      {vaultDistribution.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-mono text-fg-muted">
            <span>Vault Composition</span>
            <span>
              {vaultDistribution.reduce((acc, item) => acc + item.count, 0).toLocaleString()} records
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full overflow-hidden flex bg-surface-container">
            {vaultDistribution.map((item) => (
              <div
                key={item.name}
                style={{
                  width: `${Math.max(2, item.percentage)}%`,
                  backgroundColor: item.color,
                }}
                title={`${item.name}: ${item.count} (${item.percentage}%)`}
              />
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono text-fg-secondary">
            {vaultDistribution.map((item) => {
              const target: PortalSectionId = item.name.includes('Mail')
                ? 'mail'
                : item.name.includes('Notes')
                  ? 'notes'
                  : 'passwords';
              return (
                <button
                  key={item.name}
                  type="button"
                  onClick={() => onNavigate?.(target)}
                  className="inline-flex items-center gap-1.5 hover:text-fg-primary cursor-pointer"
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: item.color }}
                  />
                  <span>{item.name}:</span>
                  <span className="font-semibold text-fg-primary tabular-nums">
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};
