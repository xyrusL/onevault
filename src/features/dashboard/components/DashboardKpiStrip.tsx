import React, { useMemo } from 'react';
import type { PasswordCredential } from '../../passwords/types/passwords.types';
import { computeVaultHealth } from '../../passwords/utils/password-strength.utils';
import type {
  DashboardStats,
  DashboardTimeRange,
} from '../types/dashboard.types';
import type { OverviewDetailTarget } from './OverviewDetailModal';

interface DashboardKpiStripProps {
  stats: DashboardStats;
  credentials: PasswordCredential[];
  timeRange: DashboardTimeRange;
  onInspect: (target: OverviewDetailTarget) => void;
}

export const DashboardKpiStrip: React.FC<DashboardKpiStripProps> = ({
  stats,
  credentials,
  timeRange,
  onInspect,
}) => {
  const health = useMemo(() => computeVaultHealth(credentials), [credentials]);

  const endpoints = stats.apiHealth?.endpoints ?? [];
  const operationalCount = endpoints.filter((e) => e.status === 'operational').length;
  const degradedOrDownCount = endpoints.length - operationalCount;
  const uptimePct = stats.apiHealth?.uptimePercentage ?? 100;

  const cfSec = stats.globalEdge?.securityTelemetry;
  const edgeTrafficCount =
    cfSec && cfSec.hasLiveCloudflareData && cfSec.totalRequests7d > 0
      ? cfSec.totalRequests7d
      : stats.globalEdge?.totalGlobalSignals ?? 0;
  const edgeThreats = cfSec?.totalThreats7d ?? 0;
  const viewerColo = stats.globalEdge?.viewerColo || 'EDGE';

  const totalCreds =
    (credentials.length > 0 ? credentials.length : stats.credentials.totalPasswords) +
    stats.credentials.totalTokens;
  const domainCount =
    stats.globalEdge?.domains.length ?? stats.mail.activeSubdomains ?? 0;

  const uptimeColor =
    uptimePct < 95
      ? 'text-error'
      : uptimePct < 99.5
        ? 'text-tertiary'
        : 'text-primary';

  const healthColor =
    health.total === 0
      ? 'text-fg-secondary'
      : health.healthPercent < 50
        ? 'text-error'
        : health.healthPercent < 80
          ? 'text-tertiary'
          : 'text-primary';

  const rangeLabel = timeRange === '30d' ? '30d' : '7d';

  return (
    <section
      aria-label="Key operational metrics"
      className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-2 sm:gap-2.5"
    >
      {/* 1. Site Uptime */}
      <button
        type="button"
        onClick={() => onInspect({ kind: 'uptime' })}
        className="rounded-lg border border-default bg-surface-low hover:bg-surface-container hover:border-strong p-3 text-left flex flex-col justify-between gap-2 transition-colors cursor-pointer"
      >
        <div className="flex items-center justify-between gap-1.5">
          <span className="font-sans text-xs font-semibold text-fg-secondary truncate">
            Site Uptime
          </span>
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              degradedOrDownCount > 0 ? 'bg-error' : 'bg-primary'
            }`}
          />
        </div>
        <div>
          <div className={`font-mono text-lg font-semibold tabular-nums leading-tight ${uptimeColor}`}>
            {uptimePct.toFixed(2)}%
          </div>
          <div className="font-mono text-[11px] text-fg-muted truncate mt-0.5">
            {endpoints.length > 0
              ? degradedOrDownCount > 0
                ? `${degradedOrDownCount} of ${endpoints.length} issue`
                : `${operationalCount}/${endpoints.length} APIs healthy`
              : 'All APIs checked'}
          </div>
        </div>
      </button>

      {/* 2. Edge Traffic */}
      <button
        type="button"
        onClick={() => onInspect({ kind: 'traffic' })}
        className="rounded-lg border border-default bg-surface-low hover:bg-surface-container hover:border-strong p-3 text-left flex flex-col justify-between gap-2 transition-colors cursor-pointer"
      >
        <div className="flex items-center justify-between gap-1.5">
          <span className="font-sans text-xs font-semibold text-fg-secondary truncate">
            Edge Traffic ({rangeLabel})
          </span>
          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-surface-container text-secondary font-semibold">
            {viewerColo}
          </span>
        </div>
        <div>
          <div className="font-mono text-lg font-semibold tabular-nums leading-tight text-fg-primary">
            {edgeTrafficCount.toLocaleString()}
          </div>
          <div className="font-mono text-[11px] text-fg-muted truncate mt-0.5">
            {edgeThreats > 0
              ? `${edgeThreats.toLocaleString()} threats blocked`
              : '0 edge threats'}
          </div>
        </div>
      </button>

      {/* 3. Vault Health */}
      <button
        type="button"
        onClick={() => onInspect({ kind: 'vault-health' })}
        className="rounded-lg border border-default bg-surface-low hover:bg-surface-container hover:border-strong p-3 text-left flex flex-col justify-between gap-2 transition-colors cursor-pointer"
      >
        <div className="flex items-center justify-between gap-1.5">
          <span className="font-sans text-xs font-semibold text-fg-secondary truncate">
            Vault Health
          </span>
          <span className="font-mono text-[10px] text-fg-muted tabular-nums">
            {health.strong}/{health.total}
          </span>
        </div>
        <div className="space-y-1.5">
          <div className={`font-mono text-lg font-semibold tabular-nums leading-tight ${healthColor}`}>
            {health.total > 0 ? `${health.healthPercent}%` : '0%'}
          </div>
          {health.total > 0 ? (
            <div className="h-1.5 w-full rounded-full overflow-hidden flex bg-surface-container">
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
          ) : (
            <div className="font-mono text-[11px] text-fg-muted truncate">
              0 credentials stored
            </div>
          )}
        </div>
      </button>

      {/* 4. Credentials & 2FA */}
      <button
        type="button"
        onClick={() => onInspect({ kind: 'credentials' })}
        className="rounded-lg border border-default bg-surface-low hover:bg-surface-container hover:border-strong p-3 text-left flex flex-col justify-between gap-2 transition-colors cursor-pointer"
      >
        <span className="font-sans text-xs font-semibold text-fg-secondary truncate">
          Credentials &amp; 2FA
        </span>
        <div>
          <div className="font-mono text-lg font-semibold tabular-nums leading-tight text-fg-primary">
            {totalCreds}
          </div>
          <div className="font-mono text-[11px] text-fg-muted truncate mt-0.5">
            {credentials.length > 0 ? credentials.length : stats.credentials.totalPasswords} logins ·{' '}
            {stats.credentials.totalTokens} 2FA
          </div>
        </div>
      </button>

      {/* 5. Mail Aliases */}
      <button
        type="button"
        onClick={() => onInspect({ kind: 'mail' })}
        className="rounded-lg border border-default bg-surface-low hover:bg-surface-container hover:border-strong p-3 text-left flex flex-col justify-between gap-2 transition-colors cursor-pointer"
      >
        <span className="font-sans text-xs font-semibold text-fg-secondary truncate">
          Mail Aliases
        </span>
        <div>
          <div className="font-mono text-lg font-semibold tabular-nums leading-tight text-fg-primary">
            {stats.mail.totalAccounts}
          </div>
          <div className="font-mono text-[11px] text-fg-muted truncate mt-0.5">
            {stats.mail.forwardedAccounts} forwarded · {stats.mail.totalReceivedMessages} msgs
          </div>
        </div>
      </button>

      {/* 6. Notes & Domains */}
      <button
        type="button"
        onClick={() => onInspect({ kind: 'notes-domains' })}
        className="rounded-lg border border-default bg-surface-low hover:bg-surface-container hover:border-strong p-3 text-left flex flex-col justify-between gap-2 transition-colors cursor-pointer"
      >
        <span className="font-sans text-xs font-semibold text-fg-secondary truncate">
          Notes &amp; Domains
        </span>
        <div>
          <div className="font-mono text-lg font-semibold tabular-nums leading-tight text-fg-primary">
            {stats.notes.totalNotes}{' '}
            <span className="text-xs font-normal text-fg-muted">
              / {domainCount} dom
            </span>
          </div>
          <div className="font-mono text-[11px] text-fg-muted truncate mt-0.5">
            {stats.notes.totalFolders} folders · {stats.notes.pinnedNotes} pinned
          </div>
        </div>
      </button>
    </section>
  );
};
