import React from 'react';
import { FrameCorners } from '@phosphor-icons/react';
import { EndpointSparkline } from './EndpointSparkline';
import { HealthStatusBadge } from './HealthStatusBadge';
import {
  HEALTH_STATES,
  fmtMsFull,
  fmtRelativeAgo,
  getNeutralEndpointIcon,
  isDegradedState,
  type EndpointRowItem,
  type LatencyThresholds,
} from './api-health-status.utils';

interface EndpointStatusRowProps {
  item: EndpointRowItem;
  barScaleMax: number;
  thresholds: LatencyThresholds;
  selected: boolean;
  nowMs: number;
  rowRef: (el: HTMLDivElement | null) => void;
  onWarmRow: () => void;
  onOpenModal: () => void;
}

export const TABLE_GRID_COLS =
  'md:grid md:grid-cols-[92px_minmax(130px,1.2fr)_72px_minmax(92px,1fr)_56px_74px_56px_28px] md:items-center md:gap-2.5';

export const EndpointStatusRow: React.FC<EndpointStatusRowProps> = ({
  item,
  barScaleMax,
  thresholds,
  selected,
  nowMs,
  rowRef,
  onWarmRow,
  onOpenModal,
}) => {
  const { endpoint, hasData, state, latencyMs, uptimePct, lastCheckedTs, checks } = item;
  const meta = HEALTH_STATES[state];
  const showAttentionBar = isDegradedState(state);

  const fastPct = Math.min(100, (thresholds.fastMaxMs / Math.max(1, barScaleMax)) * 100);
  const normalPct = Math.min(100, (thresholds.normalMaxMs / Math.max(1, barScaleMax)) * 100);
  const slowPct = Math.min(100, (thresholds.slowMaxMs / Math.max(1, barScaleMax)) * 100);
  const valPct =
    hasData && latencyMs !== null
      ? Math.max(3, Math.min(100, (latencyMs / Math.max(1, barScaleMax)) * 100))
      : 0;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onOpenModal();
    }
  };

  return (
    <div
      ref={rowRef}
      role="button"
      tabIndex={0}
      aria-label={`Inspect ${endpoint.name} details (${meta.label})`}
      onMouseEnter={onWarmRow}
      onFocus={onWarmRow}
      onClick={onOpenModal}
      onKeyDown={handleKeyDown}
      style={{ borderLeftColor: showAttentionBar ? meta.hex : 'transparent' }}
      className={`flex-1 min-h-[44px] max-h-[60px] flex flex-col justify-center border-b border-default last:border-b-0 border-l-2 px-3 py-2 cursor-pointer transition-colors duration-100 focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus ${
        selected ? 'bg-surface-high/60' : 'hover:bg-surface-container/50'
      }`}
    >
      {/* Desktop fixed-width aligned row */}
      <div className={`hidden ${TABLE_GRID_COLS}`}>
        {/* 1. Status chip (fixed width, neutral surface, 6px dot + centered label) */}
        <div className="flex items-center">
          <HealthStatusBadge state={state} variant="chip" />
        </div>

        {/* 2. Endpoint icon + name */}
        <div className="flex items-center gap-2 min-w-0">
          {getNeutralEndpointIcon(endpoint.category)}
          <span className="font-sans text-xs font-medium text-fg-primary truncate">
            {endpoint.name}
          </span>
        </div>

        {/* 3. Latency (always neutral, right aligned) */}
        <div className="text-right font-mono text-xs tabular-nums whitespace-nowrap">
          {hasData && latencyMs !== null ? (
            <span className="text-fg-primary">{fmtMsFull(latencyMs)}</span>
          ) : (
            <span className="text-fg-muted">No data</span>
          )}
        </div>

        {/* 4. Latency bar vs thresholds (neutral track, soft state fill, faint boundary ticks) */}
        <div className="flex items-center">
          <div className="relative w-full h-1.5 rounded bg-surface-container overflow-hidden">
            {hasData && (
              <div
                className="absolute inset-y-0 left-0"
                style={{ width: `${valPct}%`, backgroundColor: meta.hex }}
              />
            )}
            <span className="absolute inset-y-0 w-px bg-fg-muted/35" style={{ left: `${fastPct}%` }} aria-hidden="true" />
            <span className="absolute inset-y-0 w-px bg-fg-muted/35" style={{ left: `${normalPct}%` }} aria-hidden="true" />
            <span className="absolute inset-y-0 w-px bg-fg-muted/35" style={{ left: `${slowPct}%` }} aria-hidden="true" />
          </div>
        </div>

        {/* 5. Uptime (right aligned, neutral) */}
        <div className="text-right font-mono text-xs tabular-nums text-fg-secondary">
          {uptimePct !== null ? `${uptimePct.toFixed(1)}%` : '—'}
        </div>

        {/* 6. Trend sparkline (1.5px soft state color) */}
        <div className="flex justify-end px-1.5">
          <EndpointSparkline
            values={checks.slice(-16).map((c) => c.latencyMs)}
            state={state}
          />
        </div>

        {/* 7. Checked (right aligned) */}
        <div className="text-right font-mono text-[10px] text-fg-muted tabular-nums whitespace-nowrap">
          {lastCheckedTs ? fmtRelativeAgo(lastCheckedTs, nowMs) : '—'}
        </div>

        {/* 8. Open details button */}
        <div className="flex justify-end">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenModal();
            }}
            title="Open details"
            aria-label={`Open details for ${endpoint.name}`}
            className="inline-flex items-center justify-center w-6 h-6 rounded text-fg-secondary hover:text-fg-primary hover:bg-surface-high cursor-pointer shrink-0 transition-colors duration-100"
          >
            <FrameCorners size={13} weight="bold" />
          </button>
        </div>
      </div>

      {/* Mobile compact two-line row (< 768px) */}
      <div className="md:hidden space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {getNeutralEndpointIcon(endpoint.category)}
            <span className="font-sans text-xs font-medium text-fg-primary truncate">
              {endpoint.name}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <HealthStatusBadge state={state} variant="chip" />
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenModal();
              }}
              title="Open details"
              aria-label={`Open details for ${endpoint.name}`}
              className="inline-flex items-center justify-center w-6 h-6 rounded text-fg-secondary hover:text-fg-primary"
            >
              <FrameCorners size={13} weight="bold" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2.5 font-mono text-[11px] tabular-nums">
          <span className={`w-16 shrink-0 ${hasData ? 'text-fg-primary' : 'text-fg-muted'}`}>
            {hasData && latencyMs !== null ? fmtMsFull(latencyMs) : 'No data'}
          </span>
          <div className="relative flex-1 h-1.5 rounded bg-surface-container overflow-hidden">
            {hasData && (
              <div
                className="absolute inset-y-0 left-0"
                style={{ width: `${valPct}%`, backgroundColor: meta.hex }}
              />
            )}
            <span className="absolute inset-y-0 w-px bg-fg-muted/35" style={{ left: `${fastPct}%` }} />
            <span className="absolute inset-y-0 w-px bg-fg-muted/35" style={{ left: `${normalPct}%` }} />
            <span className="absolute inset-y-0 w-px bg-fg-muted/35" style={{ left: `${slowPct}%` }} />
          </div>
          <span className="text-[10px] text-fg-muted shrink-0">
            {lastCheckedTs ? fmtRelativeAgo(lastCheckedTs, nowMs) : '—'}
          </span>
        </div>
      </div>
    </div>
  );
};
