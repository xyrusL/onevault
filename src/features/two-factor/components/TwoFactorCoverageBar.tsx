import React from 'react';
import { ArrowRight, ShieldCheck } from '@phosphor-icons/react';

interface TwoFactorCoverageBarProps {
  protectedCount: number;
  totalLogins: number;
  onFindLoginsClick: () => void;
}

export const TwoFactorCoverageBar: React.FC<TwoFactorCoverageBarProps> = ({
  protectedCount,
  totalLogins,
  onFindLoginsClick,
}) => {
  if (totalLogins <= 0) return null;

  const percent = Math.round((protectedCount / totalLogins) * 100);
  const segments = 10;
  const filledSegments =
    protectedCount === 0
      ? 0
      : Math.max(1, Math.min(segments, Math.round((protectedCount / totalLogins) * segments)));

  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 rounded-lg border border-default bg-surface-low px-3.5 py-2.5">
      <div className="flex items-center gap-3 min-w-0 flex-wrap">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-fg-secondary shrink-0">
          <ShieldCheck size={14} weight="duotone" className="text-primary" />
          <span>Coverage</span>
        </span>

        <div
          className="inline-flex items-center gap-1"
          aria-label={`${percent}% of logins protected`}
          title={`${protectedCount} of ${totalLogins} logins (${percent}%)`}
        >
          {Array.from({ length: segments }).map((_, idx) => (
            <span
              key={idx}
              className={`h-2.5 w-2 rounded-[2px] transition-colors ${
                idx < filledSegments ? 'bg-primary' : 'bg-surface-high'
              }`}
            />
          ))}
        </div>

        <span className="text-xs text-fg-primary font-medium tabular-nums">
          <strong className="font-semibold">{protectedCount}</strong> of{' '}
          <strong className="font-semibold">{totalLogins}</strong>{' '}
          {totalLogins === 1 ? 'login' : 'logins'} protected
        </span>
      </div>

      {protectedCount < totalLogins && (
        <button
          type="button"
          onClick={onFindLoginsClick}
          className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline cursor-pointer self-start sm:self-auto shrink-0"
        >
          <span>Find logins to protect</span>
          <ArrowRight size={12} weight="bold" />
        </button>
      )}
    </div>
  );
};
