import React, { useMemo } from 'react';
import { ArrowRight, Play, ShieldWarning, Warning } from '@phosphor-icons/react';
import type { PasswordCredential } from '../../passwords/types/passwords.types';
import {
  buildPasswordCountMap,
  computeVaultHealth,
} from '../../passwords/utils/password-strength.utils';
import type { TwoFactorTokenItem } from '../../two-factor/types/two-factor.types';

interface DashboardNeedsAttentionCardProps {
  credentials: PasswordCredential[];
  twoFactorTokens: TwoFactorTokenItem[];
  onFixNext: () => void;
  onOpenSecurity: () => void;
}

export const DashboardNeedsAttentionCard: React.FC<
  DashboardNeedsAttentionCardProps
> = ({ credentials, twoFactorTokens, onFixNext, onOpenSecurity }) => {
  const { health, reuseGroups, linked2FACount } = useMemo(() => {
    const h = computeVaultHealth(credentials);
    const counts = buildPasswordCountMap(credentials);
    const byPwd = new Map<string, PasswordCredential[]>();
    const tokenSet = new Set(twoFactorTokens.map((t) => t.id));
    let twoFa = 0;

    for (const cred of credentials) {
      if (cred.linkedTwoFactorId && tokenSet.has(cred.linkedTwoFactorId)) {
        twoFa++;
      }
      if ((counts.get(cred.password) ?? 0) > 1 && cred.password) {
        const list = byPwd.get(cred.password) ?? [];
        list.push(cred);
        byPwd.set(cred.password, list);
      }
    }

    const groups = Array.from(byPwd.values())
      .filter((g) => g.length > 1)
      .sort((a, b) => b.length - a.length);

    return { health: h, reuseGroups: groups, linked2FACount: twoFa };
  }, [credentials, twoFactorTokens]);

  if (health.total === 0) {
    return (
      <section className="rounded-lg border border-default bg-surface-low p-4 flex flex-col justify-between gap-3">
        <div>
          <h2 className="font-sans text-sm font-semibold text-fg-primary">
            Needs Attention
          </h2>
          <p className="text-xs text-fg-muted mt-1">No data yet</p>
        </div>
        <button
          type="button"
          onClick={onFixNext}
          className="self-start inline-flex items-center gap-1.5 rounded-md bg-primary hover:bg-primary-container text-on-primary px-3 py-1.5 text-xs font-semibold cursor-pointer"
        >
          <span>Add credential</span>
        </button>
      </section>
    );
  }

  const total = health.total || 1;
  const strongPct = (health.strong / total) * 100;
  const reusedPct = (health.reused / total) * 100;
  const weakPct = (health.weak / total) * 100;
  const largestReuse = reuseGroups[0]?.length ?? 0;

  return (
    <section className="rounded-lg border border-default bg-surface-low p-4 flex flex-col justify-between gap-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2">
            <ShieldWarning
              size={16}
              weight="duotone"
              className={health.actionableCount > 0 ? 'text-error' : 'text-primary'}
            />
            <h2 className="font-sans text-sm font-semibold text-fg-primary">
              Needs Attention
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs tabular-nums">
            <span className={health.actionableCount > 0 ? 'text-error font-semibold' : 'text-primary font-semibold'}>
              {health.actionableCount} at risk
            </span>
            {largestReuse > 1 && (
              <>
                <span className="text-fg-muted">·</span>
                <span className="text-tertiary font-semibold">
                  {largestReuse} share one password
                </span>
              </>
            )}
            <span className="text-fg-muted">·</span>
            <span className={linked2FACount === 0 ? 'text-tertiary' : 'text-fg-secondary'}>
              {linked2FACount} of {health.total} have 2FA
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenSecurity}
            className="inline-flex items-center gap-1 rounded-md border border-default bg-surface-container hover:bg-surface-high px-2.5 py-1.5 text-xs font-medium text-fg-secondary hover:text-fg-primary cursor-pointer"
          >
            <span>Security</span>
            <ArrowRight size={12} />
          </button>
          {health.actionableCount > 0 && (
            <button
              type="button"
              onClick={onFixNext}
              className="inline-flex items-center gap-1.5 rounded-md bg-primary hover:bg-primary-container text-on-primary px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <Play size={12} weight="fill" />
              <span>Fix next</span>
            </button>
          )}
        </div>
      </div>

      {/* Strong / Reused / Weak Bar */}
      <div className="space-y-1.5">
        <div className="h-2 w-full rounded-full overflow-hidden flex bg-surface-container">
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
        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] tabular-nums">
          <div className="flex items-center gap-3">
            <span className="text-primary">{health.strong} strong</span>
            <span className="text-tertiary">{health.reused} reused</span>
            <span className="text-error">{health.weak} weak</span>
          </div>
          <span className="text-fg-secondary">{health.total} total</span>
        </div>
      </div>

      {/* Top Reuse Groups */}
      {reuseGroups.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-subtle">
          {reuseGroups.slice(0, 3).map((group, idx) => (
            <button
              key={`reuse-pill-${idx}-${group[0].id}`}
              type="button"
              onClick={onOpenSecurity}
              className="inline-flex items-center gap-1.5 rounded-md border border-tertiary/30 bg-on-tertiary/40 hover:bg-on-tertiary/70 px-2 py-1 font-sans text-xs text-tertiary cursor-pointer transition-colors"
            >
              <Warning size={12} weight="fill" className="shrink-0" />
              <span className="font-mono font-semibold tabular-nums">{group.length}</span>
              <span>share one password</span>
            </button>
          ))}
          {reuseGroups.length > 3 && (
            <button
              type="button"
              onClick={onOpenSecurity}
              className="font-mono text-xs text-fg-secondary hover:text-fg-primary px-1.5 py-1 cursor-pointer"
            >
              +{reuseGroups.length - 3} more groups
            </button>
          )}
        </div>
      )}
    </section>
  );
};
