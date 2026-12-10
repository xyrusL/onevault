import React, { useState } from 'react';
import { Pulse } from '@phosphor-icons/react';
import {
  HEALTH_STATES,
  classifyLatencyState,
  computeSummaryStats,
  fmtMsFull,
  type EdgePingSample,
  type LatencyThresholds,
} from './api-health-status.utils';
import { HealthStatusBadge } from './HealthStatusBadge';

interface YourConnectionPanelProps {
  samples: EdgePingSample[];
  thresholds: LatencyThresholds;
  isPinging: boolean;
  autoPing: boolean;
  onPingEdge: () => void;
  onToggleAutoPing: () => void;
}

const TOTAL_SLOTS = 20;

export const YourConnectionPanel: React.FC<YourConnectionPanelProps> = ({
  samples,
  thresholds,
  isPinging,
  autoPing,
  onPingEdge,
  onToggleAutoPing,
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const recent = samples.slice(-TOTAL_SLOTS);
  const latest = recent.length > 0 ? recent[recent.length - 1] : null;
  const stats = computeSummaryStats(recent.map((s) => s.latencyMs));

  const latestState = latest
    ? classifyLatencyState(latest.latencyMs, latest.status === 'ok', thresholds)
    : null;

  const maxBar = Math.max(
    thresholds.slowMaxMs * 1.15,
    ...recent.map((s) => s.latencyMs)
  );
  const fastPct = Math.min(100, (thresholds.fastMaxMs / maxBar) * 100);
  const normalPct = Math.min(100, (thresholds.normalMaxMs / maxBar) * 100);
  const slowPct = Math.min(100, (thresholds.slowMaxMs / maxBar) * 100);

  const emptyCount = Math.max(0, TOTAL_SLOTS - recent.length);
  const hovered = hoverIdx !== null && hoverIdx >= emptyCount ? recent[hoverIdx - emptyCount] : null;

  return (
    <div className="h-full rounded-md border border-default bg-surface-lowest p-3 flex flex-col gap-2.5">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 min-h-[20px]">
        <span className="font-sans text-xs font-semibold text-fg-primary">
          Your connection
        </span>

        <div className="flex items-center gap-2">
          <label className="inline-flex items-center gap-1 font-mono text-[10px] text-fg-secondary cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoPing}
              onChange={onToggleAutoPing}
              className="accent-zinc-400 cursor-pointer"
            />
            <span>Auto</span>
          </label>

          <button
            type="button"
            onClick={onPingEdge}
            disabled={isPinging}
            className="inline-flex items-center gap-1 rounded border border-default bg-surface-low hover:bg-surface-container px-2 py-0.5 text-[11px] font-medium text-fg-primary cursor-pointer disabled:opacity-50"
          >
            <Pulse size={12} weight="bold" className="text-fg-secondary" />
            <span>{isPinging ? 'Pinging...' : 'Ping Edge'}</span>
          </button>
        </div>
      </div>

      {/* Large value + state chip (always full structure even when empty) */}
      <div className="flex items-baseline justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={`font-mono text-2xl font-semibold tabular-nums ${
              latest ? 'text-fg-primary' : 'text-fg-muted'
            }`}
          >
            {latest ? `${latest.latencyMs} ms` : '-- ms'}
          </span>

          <HealthStatusBadge state={latestState ?? 'no-data'} variant="chip" />
        </div>

        <span className="font-mono text-[10px] text-fg-muted tabular-nums">
          {recent.length}/{TOTAL_SLOTS}
        </span>
      </div>

      {/* Min / Avg / Max */}
      <div className="grid grid-cols-3 gap-2 font-mono text-[11px] tabular-nums">
        <div className="rounded border border-default bg-surface-low/40 px-2 py-1">
          <div className="font-sans text-[10px] text-fg-muted">Min</div>
          <div className="text-fg-primary">{stats ? fmtMsFull(stats.min) : '--'}</div>
        </div>
        <div className="rounded border border-default bg-surface-low/40 px-2 py-1">
          <div className="font-sans text-[10px] text-fg-muted">Avg</div>
          <div className="text-fg-primary">{stats ? fmtMsFull(stats.avg) : '--'}</div>
        </div>
        <div className="rounded border border-default bg-surface-low/40 px-2 py-1">
          <div className="font-sans text-[10px] text-fg-muted">Max</div>
          <div className="text-fg-primary">{stats ? fmtMsFull(stats.max) : '--'}</div>
        </div>
      </div>

      {/* 20-bar ping strip (always 20 slots; empty slots as faint outlines) */}
      <div className="flex-1 flex flex-col justify-end gap-1">
        <div className="flex items-center justify-between font-mono text-[10px] text-fg-muted">
          <span>Last {TOTAL_SLOTS} pings</span>
          <span className="tabular-nums text-fg-secondary">
            {hovered ? `${hovered.time}: ${hovered.latencyMs} ms` : 'Hover bar for ms'}
          </span>
        </div>

        <div
          className="relative h-7 border-b border-default flex items-end gap-1 pt-1"
          onMouseLeave={() => setHoverIdx(null)}
        >
          <div
            className="pointer-events-none absolute inset-x-0 border-t border-dashed border-fg-muted/25"
            style={{ bottom: `${fastPct}%` }}
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute inset-x-0 border-t border-dashed border-fg-muted/25"
            style={{ bottom: `${normalPct}%` }}
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute inset-x-0 border-t border-dashed border-fg-muted/25"
            style={{ bottom: `${slowPct}%` }}
            aria-hidden="true"
          />

          {Array.from({ length: TOTAL_SLOTS }).map((_, slotIdx) => {
            const sample = slotIdx >= emptyCount ? recent[slotIdx - emptyCount] : null;
            if (!sample) {
              return (
                <div key={`empty-${slotIdx}`} className="flex-1 h-full flex items-end justify-center">
                  <div className="w-full h-2 rounded-[1px] border border-subtle bg-transparent" />
                </div>
              );
            }
            const pct = Math.max(12, Math.min(100, (sample.latencyMs / maxBar) * 100));
            const st = classifyLatencyState(
              sample.latencyMs,
              sample.status === 'ok',
              thresholds
            );
            const isLatest = slotIdx === TOTAL_SLOTS - 1;
            const barOpacity =
              hoverIdx === null ? (isLatest ? 1 : 0.78) : hoverIdx === slotIdx ? 1 : 0.45;
            return (
              <div
                key={`${sample.ts}-${slotIdx}`}
                onMouseEnter={() => setHoverIdx(slotIdx)}
                title={`${sample.time}: ${sample.latencyMs} ms (${HEALTH_STATES[st].label})`}
                className="flex-1 h-full flex items-end justify-center cursor-crosshair"
              >
                <div
                  className="w-full rounded-t-[1px]"
                  style={{
                    height: `${pct}%`,
                    backgroundColor: HEALTH_STATES[st].hex,
                    opacity: barOpacity,
                  }}
                />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
