import React from 'react';
import { Link, Password, ShieldCheck } from '@phosphor-icons/react';
import type { VaultHealthSummary } from '../types/passwords.types';

interface PasswordsSummaryCardsProps {
  health: VaultHealthSummary;
  linkedCount: number;
}

export const PasswordsSummaryCards: React.FC<PasswordsSummaryCardsProps> = ({
  health,
  linkedCount,
}) => {
  return (
    <section
      aria-label="Password vault summary"
      className="grid grid-cols-1 md:grid-cols-3 gap-3 items-stretch"
    >
      <article className="h-full rounded-md border border-default bg-surface-low p-3.5 flex items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5 min-w-0">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-fg-muted">
            Total Logins
          </span>
          <span className="font-display text-xl font-semibold text-fg-primary tabular-nums leading-tight">
            {health.total}
          </span>
          <span className="font-mono text-[11px] text-primary tabular-nums truncate">
            {health.strong} Strong · {health.reused} Reused · {health.weak} Weak
          </span>
        </div>
        <span className="w-9 h-9 rounded-md bg-surface-container border border-default flex items-center justify-center text-primary shrink-0">
          <Password size={18} weight="duotone" />
        </span>
      </article>

      <article className="h-full rounded-md border border-default bg-surface-low p-3.5 flex items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5 min-w-0">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-fg-muted">
            Vault Health
          </span>
          <span className="font-display text-xl font-semibold text-primary tabular-nums leading-tight">
            {health.healthPercent}%
          </span>
          <span className="font-mono text-[11px] text-fg-secondary tabular-nums truncate">
            {health.actionableCount === 0
              ? '0 Weak or Reused Credentials'
              : `${health.actionableCount} Credentials Need Rotation`}
          </span>
        </div>
        <span className="w-9 h-9 rounded-md bg-surface-container border border-default flex items-center justify-center text-secondary shrink-0">
          <ShieldCheck size={18} weight="duotone" />
        </span>
      </article>

      <article className="h-full rounded-md border border-default bg-surface-low p-3.5 flex items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5 min-w-0">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-fg-muted">
            Linked 2FA &amp; Aliases
          </span>
          <span className="font-display text-xl font-semibold text-secondary tabular-nums leading-tight">
            {linkedCount}
          </span>
          <span className="font-mono text-[11px] text-fg-secondary truncate">
            Synced with Mail &amp; TOTP
          </span>
        </div>
        <span className="w-9 h-9 rounded-md bg-surface-container border border-default flex items-center justify-center text-tertiary shrink-0">
          <Link size={18} weight="duotone" />
        </span>
      </article>
    </section>
  );
};
