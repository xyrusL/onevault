import React, { useMemo, useState } from 'react';
import { ArrowsDownUp } from '@phosphor-icons/react';
import { EndpointStatusRow, TABLE_GRID_COLS } from './EndpointStatusRow';
import { HealthStatusBadge } from './HealthStatusBadge';
import {
  HEALTH_STATES,
  type EndpointRowItem,
  type LatencyThresholds,
} from './api-health-status.utils';

interface EndpointStatusTableProps {
  items: EndpointRowItem[];
  thresholds: LatencyThresholds;
  selectedKey: string | null;
  nowMs: number;
  registerRowRef: (key: string, el: HTMLDivElement | null) => void;
  onWarmRow: () => void;
  onSelectEndpoint: (key: string) => void;
}

export const EndpointStatusTable: React.FC<EndpointStatusTableProps> = ({
  items,
  thresholds,
  selectedKey,
  nowMs,
  registerRowRef,
  onWarmRow,
  onSelectEndpoint,
}) => {
  const [sortBy, setSortBy] = useState<'severity' | 'name'>('severity');

  const sorted = useMemo(() => {
    if (sortBy === 'name') {
      return [...items].sort((a, b) => a.endpoint.name.localeCompare(b.endpoint.name));
    }
    return [...items].sort((a, b) => {
      const rankDiff = HEALTH_STATES[a.state].rank - HEALTH_STATES[b.state].rank;
      if (rankDiff !== 0) return rankDiff;
      return (b.latencyMs ?? -1) - (a.latencyMs ?? -1);
    });
  }, [items, sortBy]);

  const latencies = items
    .filter((i) => i.hasData && i.latencyMs !== null)
    .map((i) => i.latencyMs as number);
  const nearlyIdentical =
    latencies.length >= 4 && Math.max(...latencies) - Math.min(...latencies) <= 10;

  const barScaleMax = Math.max(
    thresholds.slowMaxMs * 1.25,
    ...latencies.map((v) => Math.ceil(v * 1.15))
  );

  return (
    <div className="h-full rounded-md border border-default bg-surface-lowest overflow-hidden flex flex-col">
      {/* Desktop Header */}
      <div className={`hidden ${TABLE_GRID_COLS} px-3 py-2 border-b border-default text-[10px] font-mono uppercase tracking-wider text-fg-muted shrink-0`}>
        <div>Status</div>
        <div className="flex items-center gap-1.5">
          <span>Endpoint</span>
          <button
            type="button"
            onClick={() => setSortBy((prev) => (prev === 'severity' ? 'name' : 'severity'))}
            title={
              sortBy === 'severity'
                ? 'Sorted by worst state first — click to sort by name'
                : 'Sorted by name — click to sort by state'
            }
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] normal-case tracking-normal text-fg-secondary hover:text-fg-primary hover:bg-surface-container cursor-pointer transition-colors duration-100"
          >
            <ArrowsDownUp size={10} />
            <span>{sortBy === 'severity' ? 'State' : 'Name'}</span>
          </button>
        </div>
        <div className="text-right">Latency</div>
        <div>vs thresholds</div>
        <div className="text-right">Uptime</div>
        <div className="text-right px-1.5">Trend</div>
        <div className="text-right">Checked</div>
        <div />
      </div>

      {/* Mobile Header */}
      <div className="flex md:hidden items-center justify-between px-3 py-2 border-b border-default text-[10px] font-mono uppercase tracking-wider text-fg-muted shrink-0">
        <span>Endpoints ({items.length})</span>
        <button
          type="button"
          onClick={() => setSortBy((prev) => (prev === 'severity' ? 'name' : 'severity'))}
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] normal-case text-fg-secondary hover:bg-surface-container"
        >
          <ArrowsDownUp size={10} />
          <span>{sortBy === 'severity' ? 'State' : 'Name'}</span>
        </button>
      </div>

      {/* Rows evenly fill available table card height (up to 60px each) */}
      <div className="flex-1 flex flex-col">
        {sorted.map((item) => (
          <EndpointStatusRow
            key={item.key}
            item={item}
            barScaleMax={barScaleMax}
            thresholds={thresholds}
            selected={selectedKey === item.key}
            nowMs={nowMs}
            rowRef={(el) => registerRowRef(item.key, el)}
            onWarmRow={onWarmRow}
            onOpenModal={() => onSelectEndpoint(item.key)}
          />
        ))}
      </div>

      {/* Footer row flush at bottom of table card: inline threshold legend */}
      <div className="mt-auto shrink-0 border-t border-default px-3 py-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] text-fg-muted tabular-nums">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <HealthStatusBadge state="fast" variant="inline" suffixText={`<${thresholds.fastMaxMs}ms`} />
          <HealthStatusBadge state="normal" variant="inline" suffixText={`${thresholds.fastMaxMs}–${thresholds.normalMaxMs}ms`} />
          <HealthStatusBadge state="slow" variant="inline" suffixText={`${thresholds.normalMaxMs}–${thresholds.slowMaxMs}ms`} />
          <HealthStatusBadge state="very-slow" variant="inline" suffixText={`>${thresholds.slowMaxMs}ms`} />
          <HealthStatusBadge state="down" variant="inline" />
          <HealthStatusBadge state="no-data" variant="inline" />
        </div>

        {nearlyIdentical && (
          <span className="text-fg-muted">
            Values within 10 ms (idle cache or prior batch)
          </span>
        )}
      </div>
    </div>
  );
};
