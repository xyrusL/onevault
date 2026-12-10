import React, { useMemo, useState } from 'react';
import type { DashboardTimeRange } from '../../types/dashboard.types';
import {
  HEALTH_STATES,
  classifyLatencyState,
  fmtClock,
  fmtMsFull,
  type EndpointRowItem,
  type HealthStateKey,
  type LatencyThresholds,
} from './api-health-status.utils';

interface CheckHistoryGridCardProps {
  items: EndpointRowItem[];
  timeRange: DashboardTimeRange;
  fromTs: number;
  toTs: number;
  thresholds: LatencyThresholds;
  onSelectEndpoint: (key: string) => void;
}

interface HistoryBucket {
  ts: number;
  ms: number | null;
  ok: boolean;
  state: HealthStateKey;
}

function resolveBucketCount(timeRange: DashboardTimeRange): { count: number; label: string; spanMs?: number } {
  switch (timeRange) {
    case 'live':
    case '1h':
      return { count: 60, label: 'Last 60 min', spanMs: 60 * 60_000 };
    case '24h':
      return { count: 48, label: 'Last 24 hours', spanMs: 24 * 3600_000 };
    case '7d':
      return { count: 56, label: 'Last 7 days', spanMs: 7 * 86400_000 };
    case '30d':
      return { count: 60, label: 'Last 30 days', spanMs: 30 * 86400_000 };
    default:
      return { count: 48, label: 'Selected range' };
  }
}

export const CheckHistoryGridCard: React.FC<CheckHistoryGridCardProps> = ({
  items,
  timeRange,
  fromTs,
  toTs,
  thresholds,
  onSelectEndpoint,
}) => {
  const [hovered, setHovered] = useState<{
    name: string;
    bucket: HistoryBucket;
  } | null>(null);

  const spec = resolveBucketCount(timeRange);
  const windowEnd = toTs > 0 ? toTs : Date.now();
  const windowStart =
    spec.spanMs !== undefined && (timeRange === 'live' || timeRange === '1h')
      ? windowEnd - spec.spanMs
      : fromTs > 0
        ? fromTs
        : windowEnd - (spec.spanMs ?? 3600_000);
  const bucketMs = Math.max(1000, (windowEnd - windowStart) / spec.count);

  const rows = useMemo(() => {
    return items.map((item) => {
      const buckets: HistoryBucket[] = Array.from({ length: spec.count }, (_, idx) => ({
        ts: Math.round(windowStart + (idx + 0.5) * bucketMs),
        ms: null,
        ok: true,
        state: 'no-data',
      }));

      for (const chk of item.checks) {
        const idx = Math.floor((chk.ts - windowStart) / bucketMs);
        if (idx < 0 || idx >= spec.count) continue;
        const st = classifyLatencyState(chk.latencyMs, chk.ok, thresholds);
        const cur = buckets[idx];
        // Worst state in bucket wins so failures / spikes never vanish
        if (cur.ms === null || HEALTH_STATES[st].rank < HEALTH_STATES[cur.state].rank) {
          buckets[idx] = { ts: chk.ts, ms: chk.latencyMs, ok: chk.ok, state: st };
        }
      }

      return { item, buckets };
    });
  }, [items, spec.count, windowStart, bucketMs, thresholds]);

  return (
    <div className="h-full rounded-md border border-default bg-surface-lowest p-3 flex flex-col justify-between gap-2.5">
      <div className="space-y-2.5">
        {/* Header with range label + legend dot colors on one line */}
        <div className="flex flex-wrap items-center justify-between gap-2 min-h-[20px]">
          <div className="flex items-center gap-2">
            <span className="font-sans text-xs font-semibold text-fg-primary">
              Check history
            </span>
            <span className="font-mono text-[10px] text-fg-muted">
              {spec.label}
            </span>
          </div>

          <div className="flex items-center gap-2.5 font-mono text-[10px] text-fg-muted">
            {hovered ? (
              <span className="text-fg-secondary tabular-nums truncate max-w-[260px]">
                {hovered.name} · {fmtClock(hovered.bucket.ts)} ·{' '}
                {hovered.bucket.ms !== null ? fmtMsFull(hovered.bucket.ms) : 'No check'} ·{' '}
                {HEALTH_STATES[hovered.bucket.state].label}
              </span>
            ) : (
              <span className="inline-flex items-center gap-2.5">
                {(['fast', 'normal', 'slow', 'very-slow', 'down'] as HealthStateKey[]).map((k) => (
                  <span key={k} className="inline-flex items-center gap-1.5 font-sans text-[10px] text-fg-secondary">
                    <span
                      className="h-1.5 w-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: HEALTH_STATES[k].hex }}
                      aria-hidden="true"
                    />
                    <span className="hidden sm:inline">{HEALTH_STATES[k].label}</span>
                  </span>
                ))}
              </span>
            )}
          </div>
        </div>

        {/* Grid rows */}
        <div className="space-y-1.5" onMouseLeave={() => setHovered(null)}>
          {rows.map(({ item, buckets }) => (
            <div key={item.key} className="flex items-center gap-2.5">
              <button
                type="button"
                title={item.endpoint.name}
                onClick={() => onSelectEndpoint(item.key)}
                className="w-28 sm:w-36 shrink-0 text-left font-sans text-[11px] text-fg-secondary hover:text-fg-primary truncate cursor-pointer"
              >
                {item.endpoint.name}
              </button>

              <div
                className="flex-1 grid gap-[1px]"
                style={{ gridTemplateColumns: `repeat(${spec.count}, minmax(0, 1fr))` }}
              >
                {buckets.map((b, idx) => {
                  const hasCheck = b.ms !== null;
                  const meta = HEALTH_STATES[b.state];
                  return (
                    <span
                      key={idx}
                      onMouseEnter={() => setHovered({ name: item.endpoint.name, bucket: b })}
                      title={`${item.endpoint.name} · ${fmtClock(b.ts)} · ${
                        b.ms !== null ? fmtMsFull(b.ms) : 'No check'
                      } (${meta.label})`}
                      className={
                        hasCheck
                          ? 'h-3.5 rounded-[2px] cursor-crosshair'
                          : 'h-3.5 rounded-[2px] border border-subtle bg-transparent cursor-crosshair'
                      }
                      style={hasCheck ? { backgroundColor: meta.hex } : undefined}
                    />
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Start and end timestamps aligned directly under first and last block columns */}
      <div className="flex items-center gap-2.5">
        <span className="w-28 sm:w-36 shrink-0" />
        <div className="flex-1 flex items-center justify-between font-mono text-[9px] text-fg-muted tabular-nums">
          <span>{fmtClock(windowStart)}</span>
          <span>{fmtClock(windowEnd)}</span>
        </div>
      </div>
    </div>
  );
};
