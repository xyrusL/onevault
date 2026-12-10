import React, { useState } from 'react';
import {
  HEALTH_STATES,
  classifyLatencyState,
  fmtClock,
  fmtMsFull,
  type LatencyThresholds,
  type ProbeCheckRow,
} from './api-health-status.utils';

interface EndpointModalChartProps {
  checks: ProbeCheckRow[];
  thresholds: LatencyThresholds;
  loading: boolean;
}

/**
 * Flat matte SVG line chart (~260px height) for the Endpoint Details Modal.
 * Renders final state on frame 1 (zero draw-in animation) with top-left "ms" unit
 * above the axis and right-edge threshold zone labels.
 */
export const EndpointModalChart: React.FC<EndpointModalChartProps> = ({
  checks,
  thresholds,
  loading,
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (loading && checks.length === 0) {
    return (
      <div className="h-[260px] rounded border border-default bg-surface-lowest p-3 flex flex-col justify-between">
        <div className="h-3 w-32 rounded bg-zinc-800" />
        <div className="h-44 w-full rounded bg-zinc-900" />
        <div className="h-3 w-full rounded bg-zinc-800" />
      </div>
    );
  }

  if (checks.length === 0) {
    return (
      <div className="h-[260px] rounded border border-default bg-surface-lowest flex items-center justify-center font-mono text-xs text-fg-muted">
        No probe checks recorded in this range.
      </div>
    );
  }

  const width = 760;
  const height = 260;
  const padL = 40;
  const padR = 56;
  const padT = 22;
  const padB = 24;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const maxData = Math.max(...checks.map((c) => c.latencyMs));
  const yMax = Math.max(
    thresholds.slowMaxMs * 1.15,
    Math.ceil((maxData * 1.15) / 50) * 50
  );

  const toX = (i: number) =>
    checks.length <= 1 ? padL + plotW / 2 : padL + (i / (checks.length - 1)) * plotW;
  const toY = (ms: number) =>
    padT + plotH - Math.min(1, Math.max(0, ms / yMax)) * plotH;

  const y0 = toY(0);
  const yFast = toY(thresholds.fastMaxMs);
  const yNorm = toY(thresholds.normalMaxMs);
  const ySlow = toY(thresholds.slowMaxMs);
  const yTop = padT;

  const poly = checks
    .map((c, i) => `${toX(i).toFixed(1)},${toY(c.latencyMs).toFixed(1)}`)
    .join(' ');

  const hovered = hoverIdx !== null ? checks[hoverIdx] : null;
  const hoverState = hovered
    ? classifyLatencyState(hovered.latencyMs, hovered.ok, thresholds)
    : null;

  const yTicks = [0, Math.round(yMax / 2), yMax];
  const xTickIndices = [0, Math.floor((checks.length - 1) / 2), checks.length - 1].filter(
    (idx, pos, arr) => idx >= 0 && arr.indexOf(idx) === pos
  );

  return (
    <div className="relative rounded border border-default bg-surface-lowest p-2">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-[260px] block"
        role="img"
        aria-label="Endpoint probe latency over time"
        onMouseLeave={() => setHoverIdx(null)}
      >
        {/* Horizontal zone bands */}
        <rect
          x={padL}
          y={yFast}
          width={plotW}
          height={Math.max(0, y0 - yFast)}
          fill={HEALTH_STATES.fast.hex}
          fillOpacity={0.04}
        />
        <rect
          x={padL}
          y={yNorm}
          width={plotW}
          height={Math.max(0, yFast - yNorm)}
          fill={HEALTH_STATES.normal.hex}
          fillOpacity={0.04}
        />
        <rect
          x={padL}
          y={ySlow}
          width={plotW}
          height={Math.max(0, yNorm - ySlow)}
          fill={HEALTH_STATES.slow.hex}
          fillOpacity={0.04}
        />
        <rect
          x={padL}
          y={yTop}
          width={plotW}
          height={Math.max(0, ySlow - yTop)}
          fill={HEALTH_STATES['very-slow'].hex}
          fillOpacity={0.04}
        />

        {/* Unit placed cleanly above the Y-axis at top-left (never overlaps top tick) */}
        <text
          x={padL - 6}
          y={11}
          textAnchor="end"
          fill="#71717a"
          fontSize={9}
          fontFamily="Roboto Mono, monospace"
        >
          ms
        </text>

        {/* Y-axis ticks */}
        {yTicks.map((tick) => {
          const y = toY(tick);
          return (
            <g key={tick}>
              <line
                x1={padL}
                y1={y}
                x2={padL + plotW}
                y2={y}
                stroke="rgba(161, 161, 170, 0.14)"
                strokeWidth={1}
              />
              <text
                x={padL - 6}
                y={y + 3}
                textAnchor="end"
                fill="#a1a1aa"
                fontSize={10}
                fontFamily="Roboto Mono, monospace"
              >
                {tick}
              </text>
            </g>
          );
        })}

        {/* Threshold dashed lines + right-edge labels */}
        {[
          { y: yFast, label: `Fast ${thresholds.fastMaxMs}`, color: HEALTH_STATES.fast.hex },
          { y: yNorm, label: `Norm ${thresholds.normalMaxMs}`, color: HEALTH_STATES.normal.hex },
          { y: ySlow, label: `Slow ${thresholds.slowMaxMs}`, color: HEALTH_STATES.slow.hex },
        ].map((b) => (
          <g key={b.label}>
            <line
              x1={padL}
              y1={b.y}
              x2={padL + plotW}
              y2={b.y}
              stroke={b.color}
              strokeOpacity={0.35}
              strokeDasharray="4 3"
              strokeWidth={1}
            />
            <text
              x={padL + plotW + 5}
              y={b.y + 3}
              fill="#a1a1aa"
              fontSize={9}
              fontFamily="Roboto Mono, monospace"
            >
              {b.label}
            </text>
          </g>
        ))}

        {/* Data polyline */}
        {checks.length >= 2 && (
          <polyline
            fill="none"
            stroke="#e4e4e7"
            strokeWidth={1.6}
            strokeLinejoin="round"
            strokeLinecap="round"
            points={poly}
          />
        )}

        {/* Single-point marker, baseline failure marks, and hover hit targets */}
        {checks.map((c, i) => {
          const cx = toX(i);
          const cy = toY(c.latencyMs);
          const st = classifyLatencyState(c.latencyMs, c.ok, thresholds);
          const hitW = Math.max(6, plotW / Math.max(1, checks.length));
          return (
            <g key={`${c.id}-${i}`}>
              {!c.ok && (
                <g>
                  <line
                    x1={cx - 3}
                    y1={y0 - 3}
                    x2={cx + 3}
                    y2={y0 + 3}
                    stroke={HEALTH_STATES.down.hex}
                    strokeWidth={1.6}
                  />
                  <line
                    x1={cx + 3}
                    y1={y0 - 3}
                    x2={cx - 3}
                    y2={y0 + 3}
                    stroke={HEALTH_STATES.down.hex}
                    strokeWidth={1.6}
                  />
                </g>
              )}
              {(checks.length === 1 || hoverIdx === i) && (
                <circle
                  cx={cx}
                  cy={cy}
                  r={3.5}
                  fill={HEALTH_STATES[st].hex}
                  stroke="#09090b"
                  strokeWidth={1}
                />
              )}
              <rect
                x={cx - hitW / 2}
                y={padT}
                width={hitW}
                height={plotH}
                fill="transparent"
                onMouseEnter={() => setHoverIdx(i)}
              />
            </g>
          );
        })}

        {/* Hover crosshair */}
        {hoverIdx !== null && (
          <line
            x1={toX(hoverIdx)}
            y1={padT}
            x2={toX(hoverIdx)}
            y2={y0}
            stroke="rgba(228, 228, 231, 0.35)"
            strokeDasharray="2 2"
            strokeWidth={1}
            pointerEvents="none"
          />
        )}

        {/* X axis time labels */}
        {xTickIndices.map((idx) => (
          <text
            key={idx}
            x={toX(idx)}
            y={height - 6}
            textAnchor={
              idx === 0 ? 'start' : idx === checks.length - 1 ? 'end' : 'middle'
            }
            fill="#a1a1aa"
            fontSize={9}
            fontFamily="Roboto Mono, monospace"
          >
            {fmtClock(checks[idx].ts)}
          </text>
        ))}
      </svg>

      {/* Hover Tooltip */}
      {hovered && hoverState && (
        <div className="pointer-events-none absolute top-2 left-12 rounded border border-default bg-surface-low px-2.5 py-1 font-mono text-[11px] flex items-center gap-2.5 tabular-nums">
          <span className="text-fg-secondary">{fmtClock(hovered.ts)}</span>
          <span className="inline-flex items-center gap-1.5 text-fg-primary">
            <span
              className="h-1.5 w-1.5 rounded-full shrink-0"
              style={{ backgroundColor: HEALTH_STATES[hoverState].hex }}
              aria-hidden="true"
            />
            <span>{fmtMsFull(hovered.latencyMs)}</span>
          </span>
          <span className="text-fg-secondary">{HEALTH_STATES[hoverState].label}</span>
          {hovered.d1Ms !== null && hovered.workerMs !== null && (
            <span className="text-fg-muted">
              Worker {Math.round(hovered.workerMs)}ms · D1 {Math.round(hovered.d1Ms)}ms
            </span>
          )}
        </div>
      )}
    </div>
  );
};
