import React, { useMemo, useState } from 'react';
import {
  ArrowsClockwise,
  Clock,
  Key,
  MagnifyingGlass,
  Play,
  Warning,
  X,
} from '@phosphor-icons/react';
import type { PasswordCredential } from '../../passwords/types/passwords.types';
import {
  buildPasswordCountMap,
  computeVaultHealth,
  evaluatePasswordStrength,
  formatRelativeTime,
} from '../../passwords/utils/password-strength.utils';
import type { TwoFactorTokenItem } from '../../two-factor/types/two-factor.types';
import type {
  CloudflareSecurityTelemetry,
  DashboardTimeRange,
  DdosDefenseTelemetry,
  ImmuneSystemTelemetry,
} from '../types/dashboard.types';
import { CloudflareSecuritySection } from './CloudflareSecuritySection';
import { ThreatDefenseView } from './threat-guard';

type SecurityScopeFilter = 'all' | 'cloudflare' | 'vault' | 'ips';

interface DashboardSecurityTabProps {
  credentials: PasswordCredential[];
  twoFactorTokens: TwoFactorTokenItem[];
  telemetry: ImmuneSystemTelemetry;
  securityTelemetry?: CloudflareSecurityTelemetry;
  ddosDefense?: DdosDefenseTelemetry;
  timeRange: DashboardTimeRange;
  onTelemetryChange: (updated: ImmuneSystemTelemetry) => void;
  onFixNext: () => void;
}

export const DashboardSecurityTab: React.FC<DashboardSecurityTabProps> = ({
  credentials,
  twoFactorTokens,
  telemetry,
  securityTelemetry,
  ddosDefense,
  timeRange,
  onTelemetryChange,
  onFixNext,
}) => {
  const [scopeFilter, setScopeFilter] = useState<SecurityScopeFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const { health, reuseGroups, weakestList, oldestList, linked2FACount } =
    useMemo(() => {
      const h = computeVaultHealth(credentials);
      const counts = buildPasswordCountMap(credentials);
      const tokenSet = new Set(twoFactorTokens.map((t) => t.id));
      const byPwd = new Map<string, PasswordCredential[]>();
      const weak: Array<{ cred: PasswordCredential; reason: string; bits: number }> =
        [];
      let twoFa = 0;

      for (const cred of credentials) {
        if (cred.linkedTwoFactorId && tokenSet.has(cred.linkedTwoFactorId)) {
          twoFa++;
        }
        const info = evaluatePasswordStrength(cred.password, counts);
        if (info.reuseCount > 1 && cred.password) {
          const list = byPwd.get(cred.password) ?? [];
          list.push(cred);
          byPwd.set(cred.password, list);
        }
        if (info.level === 'weak') {
          weak.push({ cred, reason: info.reason, bits: info.entropyBits });
        }
      }

      const groups = Array.from(byPwd.values())
        .filter((g) => g.length > 1)
        .sort((a, b) => b.length - a.length);

      weak.sort((a, b) => a.bits - b.bits);

      const oldest = [...credentials]
        .filter((c) => Boolean(c.updatedAt))
        .sort(
          (a, b) =>
            new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime()
        )
        .slice(0, 5);

      return {
        health: h,
        reuseGroups: groups,
        weakestList: weak.slice(0, 5),
        oldestList: oldest,
        linked2FACount: twoFa,
      };
    }, [credentials, twoFactorTokens]);

  const twoFaPct =
    health.total > 0 ? Math.round((linked2FACount / health.total) * 100) : 0;

  const q = searchQuery.trim().toLowerCase();
  const filteredReuseGroups = useMemo(() => {
    if (!q) return reuseGroups;
    return reuseGroups.filter((group) =>
      group.some((c) => c.siteName.toLowerCase().includes(q))
    );
  }, [reuseGroups, q]);

  const filteredWeakestList = useMemo(() => {
    if (!q) return weakestList;
    return weakestList.filter(
      ({ cred, reason }) =>
        cred.siteName.toLowerCase().includes(q) ||
        reason.toLowerCase().includes(q)
    );
  }, [weakestList, q]);

  const showCloudflare = scopeFilter === 'all' || scopeFilter === 'cloudflare';
  const showVault = scopeFilter === 'all' || scopeFilter === 'vault';
  const showIps = scopeFilter === 'all' || scopeFilter === 'ips';

  return (
    <div className="space-y-2.5">
      {/* Interactive Security Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-lg border border-default bg-surface-low px-3 py-2">
        <div className="relative flex-1 min-w-[200px] max-w-md">
          <MagnifyingGlass
            size={14}
            className="text-fg-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search firewall IPs, domains, weak passwords, or hosts..."
            aria-label="Search security telemetry"
            className="w-full pl-8 pr-7 py-1.5 rounded-md bg-surface-lowest border border-default text-xs text-fg-primary placeholder:text-fg-placeholder focus:border-focus focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear security search"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-fg-muted hover:text-fg-primary cursor-pointer"
            >
              <X size={12} weight="bold" />
            </button>
          )}
        </div>

        <div
          role="tablist"
          aria-label="Security telemetry scope"
          className="grid grid-cols-4 sm:inline-flex items-center gap-0.5 rounded bg-surface-lowest border border-default p-0.5 w-full sm:w-auto"
        >
          {(
            [
              { id: 'all', label: 'All', full: 'All Security' },
              { id: 'cloudflare', label: 'Edge', full: 'Cloudflare Edge' },
              { id: 'vault', label: 'Vault', full: 'Vault Passwords' },
              { id: 'ips', label: 'IPS', full: 'Worker IPS' },
            ] as const
          ).map((tab) => {
            const active = scopeFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setScopeFilter(tab.id)}
                className={`px-2 sm:px-2.5 py-1 rounded-sm font-sans text-[11px] font-semibold transition-colors cursor-pointer text-center truncate ${
                  active
                    ? 'bg-fg-primary text-canvas'
                    : 'text-fg-secondary hover:text-fg-primary hover:bg-surface-high'
                }`}
              >
                <span className="sm:hidden">{tab.label}</span>
                <span className="hidden sm:inline">{tab.full}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 1. Cloudflare Domain & Edge Security */}
      {showCloudflare && (
        <CloudflareSecuritySection
          securityTelemetry={securityTelemetry}
          ddosDefense={ddosDefense}
          timeRange={timeRange}
          searchQuery={searchQuery}
        />
      )}

      {/* 2. Vault Password & 2FA Security */}
      {showVault && (
        <>
          {/* Top Breakdown Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        {/* Health Score Breakdown */}
        <section className="rounded-lg border border-default bg-surface-low p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-sans text-sm font-semibold text-fg-primary">
              Health Score Breakdown
            </h2>
            {health.total > 0 && (
              <span
                className={`font-mono text-base font-semibold tabular-nums ${
                  health.healthPercent < 50
                    ? 'text-error'
                    : health.healthPercent < 80
                      ? 'text-tertiary'
                      : 'text-primary'
                }`}
              >
                {health.healthPercent}%
              </span>
            )}
          </div>
          {health.total === 0 ? (
            <p className="text-xs text-fg-muted py-4 text-center">No data yet</p>
          ) : (
            <div className="space-y-2">
              <div className="h-2 w-full rounded-full overflow-hidden flex bg-surface-container">
                <div
                  className="h-full bg-primary"
                  style={{ width: `${(health.strong / health.total) * 100}%` }}
                />
                <div
                  className="h-full bg-tertiary"
                  style={{ width: `${(health.reused / health.total) * 100}%` }}
                />
                <div
                  className="h-full bg-error"
                  style={{ width: `${(health.weak / health.total) * 100}%` }}
                />
              </div>
              <div className="grid grid-cols-3 gap-2 font-mono text-xs tabular-nums">
                <div>
                  <div className="text-primary font-semibold">{health.strong}</div>
                  <div className="text-[11px] text-fg-muted">Strong</div>
                </div>
                <div>
                  <div className="text-tertiary font-semibold">{health.reused}</div>
                  <div className="text-[11px] text-fg-muted">Reused</div>
                </div>
                <div>
                  <div className="text-error font-semibold">{health.weak}</div>
                  <div className="text-[11px] text-fg-muted">Weak</div>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* 2FA Coverage */}
        <section className="rounded-lg border border-default bg-surface-low p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-sans text-sm font-semibold text-fg-primary inline-flex items-center gap-1.5">
              <Key size={14} weight="duotone" className="text-secondary" />
              <span>2FA Coverage</span>
            </h2>
            <span className="font-mono text-base font-semibold text-fg-primary tabular-nums">
              {health.total > 0 ? `${twoFaPct}%` : 'No data yet'}
            </span>
          </div>
          <div className="space-y-2">
            <div className="h-2 w-full rounded-full overflow-hidden bg-surface-container">
              <div
                className="h-full bg-secondary transition-all duration-300"
                style={{ width: `${twoFaPct}%` }}
              />
            </div>
            <div className="flex items-center justify-between font-mono text-xs text-fg-secondary tabular-nums">
              <span>
                {linked2FACount} of {health.total} have 2FA
              </span>
              <span>{twoFactorTokens.length} authenticators</span>
            </div>
          </div>
        </section>

        {/* Oldest Passwords */}
        <section className="rounded-lg border border-default bg-surface-low p-4 space-y-2.5">
          <h2 className="font-sans text-sm font-semibold text-fg-primary inline-flex items-center gap-1.5">
            <Clock size={14} className="text-fg-secondary" />
            <span>Oldest Passwords</span>
          </h2>
          {oldestList.length === 0 ? (
            <p className="text-xs text-fg-muted py-4 text-center">No data yet</p>
          ) : (
            <div className="divide-y divide-subtle">
              {oldestList.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between py-1 text-xs"
                >
                  <span className="font-sans font-medium text-fg-primary truncate">
                    {c.siteName}
                  </span>
                  <span className="font-mono text-[11px] text-fg-muted shrink-0">
                    {formatRelativeTime(c.updatedAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Reuse Groups & Weak Passwords */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <section className="rounded-lg border border-default bg-surface-low p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="font-sans text-sm font-semibold text-fg-primary">
              Reused Password Groups ({reuseGroups.length})
            </h2>
            {reuseGroups.length > 0 && (
              <button
                type="button"
                onClick={onFixNext}
                className="inline-flex items-center gap-1 rounded bg-primary hover:bg-primary-container text-on-primary px-2.5 py-1 text-xs font-semibold cursor-pointer"
              >
                <Play size={11} weight="fill" />
                <span>Fix next</span>
              </button>
            )}
          </div>
          {filteredReuseGroups.length === 0 ? (
            <p className="text-xs text-fg-muted py-6 text-center">
              {q ? `No reused passwords matching "${searchQuery}"` : 'No reused passwords detected'}
            </p>
          ) : (
            <div className="divide-y divide-subtle">
              {filteredReuseGroups.slice(0, 6).map((group, idx) => (
                <div
                  key={`sec-grp-${idx}-${group[0].id}`}
                  className="flex items-center justify-between gap-2 py-2"
                >
                  <div className="min-w-0">
                    <div className="inline-flex items-center gap-1.5 font-sans text-xs font-semibold text-tertiary">
                      <Warning size={13} weight="fill" />
                      <span>{group.length} share one password</span>
                    </div>
                    <div className="font-mono text-[11px] text-fg-secondary truncate">
                      {group
                        .slice(0, 3)
                        .map((c) => c.siteName)
                        .join(', ')}
                      {group.length > 3 ? ` +${group.length - 3} more` : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onFixNext}
                    className="inline-flex items-center gap-1 rounded border border-default bg-surface-container hover:bg-surface-high px-2 py-1 text-xs font-medium text-fg-primary shrink-0 cursor-pointer"
                  >
                    <ArrowsClockwise size={12} weight="bold" />
                    <span>Fix</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-lg border border-default bg-surface-low p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="font-sans text-sm font-semibold text-fg-primary">
              Weakest Passwords
            </h2>
            <span className="font-mono text-xs text-error tabular-nums">
              {health.weak} weak
            </span>
          </div>
          {filteredWeakestList.length === 0 ? (
            <p className="text-xs text-fg-muted py-6 text-center">
              {q ? `No weak passwords matching "${searchQuery}"` : 'No weak passwords detected'}
            </p>
          ) : (
            <div className="divide-y divide-subtle">
              {filteredWeakestList.map(({ cred, reason }) => (
                <div
                  key={cred.id}
                  className="flex items-center justify-between gap-2 py-2"
                >
                  <div className="min-w-0">
                    <div className="font-sans text-xs font-semibold text-fg-primary truncate">
                      {cred.siteName}
                    </div>
                    <div className="font-mono text-[11px] text-error truncate">
                      {reason}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onFixNext}
                    className="inline-flex items-center gap-1 rounded border border-default bg-surface-container hover:bg-surface-high px-2 py-1 text-xs font-medium text-fg-primary shrink-0 cursor-pointer"
                  >
                    <ArrowsClockwise size={12} weight="bold" />
                    <span>Rotate</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
        </>
      )}

      {/* 3. Behavioral Threat Defense (Worker Edge IPS) */}
      {showIps && (
        <ThreatDefenseView
          telemetry={telemetry}
          onTelemetryChange={onTelemetryChange}
        />
      )}
    </div>
  );
};
