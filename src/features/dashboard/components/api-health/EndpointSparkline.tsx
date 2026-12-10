import React from 'react';
import {
  HEALTH_STATES,
  type HealthStateKey,
} from './api-health-status.utils';

interface EndpointSparklineProps {
  values: number[];
  state: HealthStateKey;
}

/**
 * Clean inline sparkline (no cramped text labels on the table row).
 * Handles 0, 1, identical, and very large values safely.
 */
export const EndpointSparkline: React.FC<EndpointSparklineProps> = ({ values, state }) => {
  if (values.length === 0 || state === 'no-data') {
    return (
      <span className="font-mono text-[10px] text-fg-muted">
        —
      </span>
    );
  }

  const color = HEALTH_STATES[state].hex;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const w = 56;
  const h = 16;
  const pad = 2;

  let points = '';
  let singleDot = false;

  if (values.length === 1) {
    singleDot = true;
    points = `${pad},${h / 2} ${w - pad},${h / 2}`;
  } else {
    const span = max - min;
    points = values
      .map((v, i) => {
        const x = pad + (i / (values.length - 1)) * (w - pad * 2);
        const y = span === 0 ? h / 2 : h - pad - ((v - min) / span) * (h - pad * 2);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" className="shrink-0">
      <polyline
        fill="none"
        stroke={color}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
      {singleDot && <circle cx={w / 2} cy={h / 2} r={2} fill={color} />}
    </svg>
  );
};
