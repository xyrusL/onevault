import React from 'react';
import { HEALTH_STATES, type HealthStateKey } from './api-health-status.utils';

interface HealthStatusBadgeProps {
  state: HealthStateKey;
  variant?: 'chip' | 'inline';
  labelOverride?: string;
  prefixCount?: number;
  suffixText?: string;
  dimmed?: boolean;
  className?: string;
}

/**
 * Shared flat, matte status indicator across API Health & Edge Monitor.
 * - `chip`: fixed 84x22px neutral surface pill with 6px state dot + centered uppercase monospace label.
 * - `inline`: 6px state dot + neutral text (no box) for headers, legends, and tables.
 */
export const HealthStatusBadge: React.FC<HealthStatusBadgeProps> = ({
  state,
  variant = 'chip',
  labelOverride,
  prefixCount,
  suffixText,
  dimmed = false,
  className = '',
}) => {
  const meta = HEALTH_STATES[state];
  const label = labelOverride ?? meta.label;

  if (variant === 'inline') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 font-mono text-[10px] tabular-nums leading-none whitespace-nowrap ${
          dimmed ? 'opacity-40 text-fg-muted' : 'text-fg-secondary'
        } ${className}`}
      >
        <span
          className="h-1.5 w-1.5 rounded-full shrink-0"
          style={{ backgroundColor: meta.hex }}
          aria-hidden="true"
        />
        {prefixCount !== undefined && (
          <span className={dimmed ? 'text-fg-muted' : 'text-fg-primary font-semibold'}>
            {prefixCount}
          </span>
        )}
        <span>{label}</span>
        {suffixText && <span className="text-fg-muted">{suffixText}</span>}
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center justify-center gap-1.5 w-[84px] h-[22px] rounded-[4px] border border-subtle bg-surface-container hover:bg-surface-high focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus px-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.04em] text-fg-primary whitespace-nowrap shrink-0 transition-colors duration-100 ${className}`}
    >
      <span
        className="h-1.5 w-1.5 rounded-full shrink-0"
        style={{ backgroundColor: meta.hex }}
        aria-hidden="true"
      />
      <span className="truncate">{label}</span>
    </span>
  );
};
