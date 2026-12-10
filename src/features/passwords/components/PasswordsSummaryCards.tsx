import React from 'react';
import type { VaultHealthSummary } from '../types/passwords.types';

interface PasswordsSummaryCardsProps {
  health: VaultHealthSummary;
  linkedCount: number;
  linked2FACount: number;
  linkedAliasCount: number;
  isCompact?: boolean;
}

export const PasswordsSummaryCards: React.FC<PasswordsSummaryCardsProps> = ({
  health,
  linkedCount,
  linked2FACount,
  linkedAliasCount,
  isCompact = false,
}) => {
  const total = health.total || 1;
  const strongPct = (health.strong / total) * 100;
  const reusedPct = (health.reused / total) * 100;
  const weakPct = (health.weak / total) * 100;

  const clampedHealth = Math.max(0, Math.min(100, health.healthPercent));
  const healthTone =
    clampedHealth < 50
      ? { text: 'text-error', stroke: '#EF4444' }
      : clampedHealth < 80
        ? { text: 'text-tertiary', stroke: '#F97316' }
        : { text: 'text-primary', stroke: 'var(--primary)' };

  const renderRing = (size: number, r: number, strokeWidth: number) => {
    const c = 2 * Math.PI * r;
    const filled = (clampedHealth / 100) * c;
    const center = size / 2;
    return (
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="shrink-0"
        aria-hidden="true"
      >
        <circle
          cx={center}
          cy={center}
          r={r}
          fill="none"
          stroke="var(--surface-highest)"
          strokeWidth={strokeWidth}
        />
        {clampedHealth > 0 && (
          <circle
            cx={center}
            cy={center}
            r={r}
            fill="none"
            stroke={healthTone.stroke}
            strokeWidth={strokeWidth}
            strokeLinecap="butt"
            strokeDasharray={`${filled} ${c}`}
            strokeDashoffset={0}
            transform={`rotate(-90 ${center} ${center})`}
          />
        )}
      </svg>
    );
  };

  if (isCompact) {
    return (
      <section
        aria-label="Password vault summary"
        className="grid grid-cols-3 gap-1.5 sm:gap-3 items-center shrink-0"
      >
        <article className="rounded-md border border-default bg-surface-low px-2.5 sm:px-3 py-1.5 flex items-center justify-between gap-2 min-w-0">
          <span className="font-sans text-xs font-semibold text-fg-secondary truncate">
            Logins
          </span>
          <div className="flex items-center gap-2 font-mono text-xs tabular-nums shrink-0">
            <span className="font-semibold text-fg-primary">{health.total}</span>
            <span className="hidden md:inline text-[11px]">
              <span className="text-primary">{health.strong}S</span>
              <span className="text-fg-muted">·</span>
              <span className="text-tertiary">{health.reused}R</span>
              <span className="text-fg-muted">·</span>
              <span className="text-error">{health.weak}W</span>
            </span>
          </div>
        </article>

        <article className="rounded-md border border-default bg-surface-low px-2.5 sm:px-3 py-1.5 flex items-center justify-between gap-2 min-w-0">
          <span className="font-sans text-xs font-semibold text-fg-secondary truncate">
            Health
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className={`font-mono text-xs font-semibold tabular-nums ${healthTone.text}`}>
              {clampedHealth}%
            </span>
            <span className="hidden sm:inline-flex">{renderRing(20, 7, 3)}</span>
          </div>
        </article>

        <article className="rounded-md border border-default bg-surface-low px-2.5 sm:px-3 py-1.5 flex items-center justify-between gap-2 min-w-0">
          <span className="font-sans text-xs font-semibold text-fg-secondary truncate">
            2FA &amp; Aliases
          </span>
          <span className="font-mono text-xs font-semibold text-secondary tabular-nums shrink-0">
            {linkedCount}
          </span>
        </article>
      </section>
    );
  }

  return (
    <section
      aria-label="Password vault summary"
      className="grid grid-cols-3 gap-1.5 sm:gap-3 items-stretch shrink-0"
    >
      {/* Card 1: Total Logins + Segmented Bar */}
      <article className="h-full rounded-md border border-default bg-surface-low p-2.5 sm:p-3 flex flex-col justify-between gap-1.5 min-w-0">
        <div className="flex flex-col gap-0.5 min-w-0">
          <span className="font-sans text-xs font-semibold text-fg-secondary truncate">
            Total Logins
          </span>
          <span className="font-mono text-base sm:text-xl font-semibold text-fg-primary tabular-nums leading-tight">
            {health.total}
          </span>
          <span className="font-mono text-xs tabular-nums truncate">
            <span className="sm:hidden">
              <span className="text-primary">{health.strong}S</span>
              <span className="text-fg-muted"> · </span>
              <span className="text-tertiary">{health.reused}R</span>
              <span className="text-fg-muted"> · </span>
              <span className="text-error">{health.weak}W</span>
            </span>
            <span className="hidden sm:inline">
              <span className="text-primary">{health.strong} Strong</span>
              <span className="text-fg-muted"> · </span>
              <span className="text-tertiary">{health.reused} Reused</span>
              <span className="text-fg-muted"> · </span>
              <span className="text-error">{health.weak} Weak</span>
            </span>
          </span>
        </div>

        <div
          className="h-1.5 w-full rounded-full overflow-hidden flex bg-surface-container"
          aria-label={`Strength breakdown: ${health.strong} strong, ${health.reused} reused, ${health.weak} weak`}
        >
          {health.strong > 0 && (
            <div
              className="h-full bg-primary transition-all duration-300"
              style={{ width: `${strongPct}%` }}
              title={`${health.strong} Strong`}
            />
          )}
          {health.reused > 0 && (
            <div
              className="h-full bg-tertiary transition-all duration-300"
              style={{ width: `${reusedPct}%` }}
              title={`${health.reused} Reused`}
            />
          )}
          {health.weak > 0 && (
            <div
              className="h-full bg-error transition-all duration-300"
              style={{ width: `${weakPct}%` }}
              title={`${health.weak} Weak`}
            />
          )}
        </div>
      </article>

      {/* Card 2: Vault Health + Progress Ring */}
      <article className="h-full rounded-md border border-default bg-surface-low p-2.5 sm:p-3 flex items-center justify-between gap-2 sm:gap-3 min-w-0">
        <div className="flex flex-col gap-0.5 min-w-0">
          <span className="font-sans text-xs font-semibold text-fg-secondary truncate">
            Vault Health
          </span>
          <span
            className={`font-mono text-base sm:text-xl font-semibold tabular-nums leading-tight ${healthTone.text}`}
          >
            {clampedHealth}%
          </span>
          <span className="font-mono text-xs text-fg-secondary tabular-nums truncate">
            <span className="sm:hidden">
              {health.actionableCount === 0
                ? '0 Weak'
                : `${health.actionableCount} Rotate`}
            </span>
            <span className="hidden sm:inline">
              {health.actionableCount === 0
                ? '0 Weak or Reused'
                : `${health.actionableCount} Need Rotation`}
            </span>
          </span>
        </div>

        <span className="hidden sm:inline-flex">{renderRing(44, 17, 5)}</span>
      </article>

      {/* Card 3: Linked 2FA & Aliases */}
      <article className="h-full rounded-md border border-default bg-surface-low p-2.5 sm:p-3 flex items-center justify-between gap-2 sm:gap-3 min-w-0">
        <div className="flex flex-col gap-0.5 min-w-0">
          <span className="font-sans text-xs font-semibold text-fg-secondary truncate">
            <span className="sm:hidden">2FA &amp; Alias</span>
            <span className="hidden sm:inline">Linked 2FA &amp; Aliases</span>
          </span>
          <span className="font-mono text-base sm:text-xl font-semibold text-secondary tabular-nums leading-tight">
            {linkedCount}
          </span>
          <span className="font-mono text-xs text-fg-secondary tabular-nums truncate">
            <span className="sm:hidden">
              {linked2FACount} 2FA · {linkedAliasCount} Alias
            </span>
            <span className="hidden sm:inline">
              {linked2FACount} 2FA · {linkedAliasCount} Mail Aliases
            </span>
          </span>
        </div>
      </article>
    </section>
  );
};
