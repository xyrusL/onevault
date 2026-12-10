import React from 'react';
import {
  HEALTH_STATES,
  HEALTH_STATE_ORDER,
  fmtMsFull,
  type EndpointRowItem,
  type HealthStateKey,
} from './api-health-status.utils';
import { HealthStatusBadge } from './HealthStatusBadge';

interface StatusOverviewCardProps {
  items: EndpointRowItem[];
}

export const StatusOverviewCard: React.FC<StatusOverviewCardProps> = ({ items }) => {
  const counts: Record<HealthStateKey, number> = {
    fast: 0,
    normal: 0,
    slow: 0,
    'very-slow': 0,
    down: 0,
    'no-data': 0,
  };

  let latSum = 0;
  let latCount = 0;
  let slowestItem: EndpointRowItem | null = null;
  let totalChecks = 0;

  for (const item of items) {
    counts[item.state] += 1;
    totalChecks += item.summary?.totalCount ?? (item.hasData ? 1 : 0);
    if (item.hasData && item.latencyMs !== null) {
      latSum += item.latencyMs;
      latCount += 1;
      if (!slowestItem || (slowestItem.latencyMs ?? 0) < item.latencyMs) {
        slowestItem = item;
      }
    }
  }

  const total = Math.max(1, items.length);
  const avgLatency = latCount > 0 ? Math.round(latSum / latCount) : null;
  const slowestShortName = slowestItem
    ? slowestItem.endpoint.name.replace(' API', '').replace(' & 2FA', '')
    : null;

  return (
    <div className="h-full rounded-md border border-default bg-surface-lowest p-3 flex flex-col gap-2.5">
      <div className="flex items-center justify-between min-h-[20px]">
        <span className="font-sans text-xs font-semibold text-fg-primary">
          Status overview
        </span>
        <span className="font-mono text-[10px] text-fg-muted tabular-nums">
          {items.length} endpoints
        </span>
      </div>

      {/* Segmented bar */}
      <div className="flex h-1.5 w-full rounded-[3px] overflow-hidden bg-surface-container gap-[2px]">
        {HEALTH_STATE_ORDER.filter((k) => counts[k] > 0).map((key) => {
          const pct = (counts[key] / total) * 100;
          return (
            <div
              key={key}
              style={{ width: `${pct}%`, backgroundColor: HEALTH_STATES[key].hex }}
              title={`${HEALTH_STATES[key].label}: ${counts[key]}`}
            />
          );
        })}
      </div>

      {/* All 6 states always shown in legend row (zero counts dimmed) */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px] tabular-nums">
        {HEALTH_STATE_ORDER.map((key) => {
          const count = counts[key];
          return (
            <HealthStatusBadge
              key={key}
              state={key}
              variant="inline"
              dimmed={count === 0}
              suffixText={String(count)}
            />
          );
        })}
      </div>

      {/* Three real-data summary stat blocks */}
      <div className="mt-auto grid grid-cols-[minmax(0,0.85fr)_minmax(0,1.45fr)_minmax(0,0.85fr)] gap-2 font-mono text-[11px] tabular-nums">
        <div className="rounded border border-default bg-surface-low/40 px-2 py-1.5 min-w-0">
          <div className="font-sans text-[10px] text-fg-muted truncate">Avg latency</div>
          <div className="text-fg-primary truncate">{fmtMsFull(avgLatency)}</div>
        </div>
        <div className="rounded border border-default bg-surface-low/40 px-2 py-1.5 min-w-0">
          <div className="font-sans text-[10px] text-fg-muted truncate">Slowest</div>
          <div
            className="text-fg-primary leading-tight break-words"
            title={
              slowestItem && slowestItem.latencyMs !== null
                ? `${slowestItem.endpoint.name} · ${fmtMsFull(slowestItem.latencyMs)}`
                : undefined
            }
          >
            {slowestItem && slowestShortName && slowestItem.latencyMs !== null
              ? `${slowestShortName} ${Math.round(slowestItem.latencyMs)}ms`
              : '—'}
          </div>
        </div>
        <div className="rounded border border-default bg-surface-low/40 px-2 py-1.5 min-w-0">
          <div className="font-sans text-[10px] text-fg-muted truncate">Range checks</div>
          <div className="text-fg-primary truncate">{totalChecks.toLocaleString()}</div>
        </div>
      </div>
    </div>
  );
};
