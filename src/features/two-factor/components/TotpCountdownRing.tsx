import React from 'react';

interface TotpCountdownRingProps {
  remainingSeconds: number;
  progressPercent: number;
  size?: 'sm' | 'md';
}

export const TotpCountdownRing: React.FC<TotpCountdownRingProps> = ({
  remainingSeconds,
  progressPercent,
  size = 'md',
}) => {
  const isCritical = remainingSeconds <= 5;
  const isWarning = !isCritical && remainingSeconds <= 10;

  const toneClass = isCritical
    ? 'text-error'
    : isWarning
    ? 'text-amber-500 dark:text-amber-400'
    : 'text-primary';

  const radius = size === 'sm' ? 7 : 8.5;
  const viewBox = size === 'sm' ? '0 0 18 18' : '0 0 22 22';
  const center = size === 'sm' ? 9 : 11;
  const svgSizeClass = size === 'sm' ? 'h-4 w-4' : 'h-[18px] w-[18px]';
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, progressPercent));
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  return (
    <div
      className="inline-flex items-center gap-1.5 font-mono text-xs tabular-nums shrink-0"
      title={`Refreshes in ${remainingSeconds}s`}
    >
      <svg className={`${svgSizeClass} -rotate-90`} viewBox={viewBox} aria-hidden="true">
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          className="text-fg-muted opacity-20"
        />
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
          className={`transition-all duration-300 ${toneClass}`}
        />
      </svg>
      <span className={`font-semibold leading-none ${toneClass}`}>
        {remainingSeconds}s
      </span>
    </div>
  );
};
