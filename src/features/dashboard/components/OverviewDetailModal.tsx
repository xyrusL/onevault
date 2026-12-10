import React, { useMemo } from 'react';
import {
  ArrowsClockwise,
  CheckCircle,
  EnvelopeSimple,
  Globe,
  Key,
  NotePencil,
  Password,
  ShieldCheck,
  WarningCircle,
  XCircle,
} from '@phosphor-icons/react';
import { BaseModal } from '../../../shared/components/modals';
import type { PortalSectionId } from '../../../shared/layouts/portal-layout';
import type { PasswordCredential } from '../../passwords/types/passwords.types';
import {
  buildPasswordCountMap,
  computeVaultHealth,
  evaluatePasswordStrength,
  formatRelativeTime,
} from '../../passwords/utils/password-strength.utils';
import type { TwoFactorTokenItem } from '../../two-factor/types/two-factor.types';
import type {
  ApiEndpointHealth,
  DashboardStats,
  DashboardViewMode,
} from '../types/dashboard.types';

export type OverviewDetailTarget =
  | { kind: 'endpoint'; endpoint: ApiEndpointHealth }
  | { kind: 'uptime' }
  | { kind: 'traffic' }
  | { kind: 'vault-health' }
  | { kind: 'credentials' }
  | { kind: 'mail' }
  | { kind: 'notes-domains' };

interface OverviewDetailModalProps {
  target: OverviewDetailTarget | null;
  stats: DashboardStats;
  credentials: PasswordCredential[];
  twoFactorTokens: TwoFactorTokenItem[];
  isRefreshing?: boolean;
  onClose: () => void;
  onRefresh: () => void;
  onSelectTab: (tab: DashboardViewMode) => void;
  onNavigate?: (section: PortalSectionId) => void;
}

export const OverviewDetailModal: React.FC<OverviewDetailModalProps> = ({
  target,
  stats,
  credentials,
  twoFactorTokens,
  isRefreshing = false,
  onClose,
  onRefresh,
  onSelectTab,
  onNavigate,
}) => {
  const health = useMemo(() => computeVaultHealth(credentials), [credentials]);

  const { reuseGroups, weakestList } = useMemo(() => {
    const counts = buildPasswordCountMap(credentials);
    const byPwd = new Map<string, PasswordCredential[]>();
    const weak: Array<{ cred: PasswordCredential; reason: string }> = [];

    for (const cred of credentials) {
      const info = evaluatePasswordStrength(cred.password, counts);
      if (info.reuseCount > 1 && cred.password) {
        const list = byPwd.get(cred.password) ?? [];
        list.push(cred);
        byPwd.set(cred.password, list);
      }
      if (info.level === 'weak') {
        weak.push({ cred, reason: info.reason });
      }
    }

    return {
      reuseGroups: Array.from(byPwd.values())
        .filter((g) => g.length > 1)
        .sort((a, b) => b.length - a.length)
        .slice(0, 5),
      weakestList: weak.slice(0, 5),
    };
  }, [credentials]);

  if (!target) return null;

  const meta = (() => {
    switch (target.kind) {
      case 'endpoint':
        return {
          title: target.endpoint.name,
          subtitle: `${target.endpoint.path} · Live Subsystem Diagnostics`,
          icon:
            target.endpoint.status === 'down' ? (
              <XCircle size={16} weight="fill" />
            ) : target.endpoint.status === 'degraded' ? (
              <WarningCircle size={16} weight="fill" />
            ) : (
              <CheckCircle size={16} weight="fill" />
            ),
          tone:
            target.endpoint.status === 'down'
              ? ('error' as const)
              : target.endpoint.status === 'degraded'
                ? ('tertiary' as const)
                : ('primary' as const),
        };
      case 'uptime':
        return {
          title: 'Site Uptime & Live Probes',
          subtitle: `${stats.apiHealth?.uptimePercentage.toFixed(2) ?? '100.00'}% across ${stats.apiHealth?.endpoints.length ?? 6} subsystems`,
          icon: <CheckCircle size={16} weight="duotone" />,
          tone: 'primary' as const,
        };
      case 'traffic':
        return {
          title: 'Edge Traffic & Firewall Telemetry',
          subtitle: `POP ${stats.globalEdge?.viewerColo || 'EDGE'} · ${stats.globalEdge?.httpProtocol || 'HTTP/3'}`,
          icon: <Globe size={16} weight="duotone" />,
          tone: 'secondary' as const,
        };
      case 'vault-health':
        return {
          title: 'Vault Security Posture',
          subtitle: `${health.healthPercent}% health · ${health.actionableCount} at risk`,
          icon: <ShieldCheck size={16} weight="duotone" />,
          tone: health.healthPercent < 50 ? ('error' as const) : ('primary' as const),
        };
      case 'credentials':
        return {
          title: 'Credentials & 2FA Inventory',
          subtitle: `${credentials.length || stats.credentials.totalPasswords} logins · ${stats.credentials.totalTokens} 2FA tokens`,
          icon: <Password size={16} weight="duotone" />,
          tone: 'primary' as const,
        };
      case 'mail':
        return {
          title: 'Mail Aliases & Routing Flow',
          subtitle: `${stats.mail.totalAccounts} aliases · ${stats.mail.totalReceivedMessages} inbox messages`,
          icon: <EnvelopeSimple size={16} weight="duotone" />,
          tone: 'secondary' as const,
        };
      case 'notes-domains':
        return {
          title: 'Notes & Managed Domains',
          subtitle: `${stats.notes.totalNotes} notes · ${stats.globalEdge?.domains.length ?? 0} domains`,
          icon: <NotePencil size={16} weight="duotone" />,
          tone: 'tertiary' as const,
        };
    }
  })();

  const cfSec = stats.globalEdge?.securityTelemetry;

  return (
    <BaseModal
      isOpen={Boolean(target)}
      onClose={onClose}
      title={meta.title}
      subtitle={meta.subtitle}
      icon={meta.icon}
      iconTone={meta.tone}
      maxWidthClass="max-w-2xl"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 w-full">
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            className="inline-flex items-center gap-1.5 rounded-md border border-default bg-surface-container hover:bg-surface-high px-3 py-1.5 text-xs font-semibold text-fg-primary cursor-pointer disabled:opacity-60"
          >
            <ArrowsClockwise
              size={13}
              weight="bold"
              className={isRefreshing ? 'animate-spin text-primary' : 'text-primary'}
            />
            <span>{isRefreshing ? 'Re-checking...' : 'Re-check Live'}</span>
          </button>

          <div className="flex items-center gap-2">
            {(target.kind === 'endpoint' || target.kind === 'uptime') && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSelectTab('infrastructure');
                }}
                className="rounded-md border border-default bg-surface-container hover:bg-surface-high px-3 py-1.5 text-xs font-semibold text-fg-primary cursor-pointer"
              >
                Open Infrastructure
              </button>
            )}
            {target.kind === 'traffic' && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSelectTab('map');
                }}
                className="rounded-md border border-default bg-surface-container hover:bg-surface-high px-3 py-1.5 text-xs font-semibold text-fg-primary cursor-pointer"
              >
                Open 3D Map
              </button>
            )}
            {target.kind === 'vault-health' && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSelectTab('security');
                }}
                className="rounded-md border border-default bg-surface-container hover:bg-surface-high px-3 py-1.5 text-xs font-semibold text-fg-primary cursor-pointer"
              >
                Open Security Tab
              </button>
            )}
            {target.kind === 'credentials' && onNavigate && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigate('passwords');
                }}
                className="rounded-md bg-primary hover:bg-primary-container text-on-primary px-3 py-1.5 text-xs font-semibold cursor-pointer"
              >
                Manage Passwords
              </button>
            )}
            {target.kind === 'mail' && onNavigate && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigate('mail');
                }}
                className="rounded-md bg-primary hover:bg-primary-container text-on-primary px-3 py-1.5 text-xs font-semibold cursor-pointer"
              >
                Open Mail
              </button>
            )}
            {target.kind === 'notes-domains' && onNavigate && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigate('domains');
                }}
                className="rounded-md bg-primary hover:bg-primary-container text-on-primary px-3 py-1.5 text-xs font-semibold cursor-pointer"
              >
                Manage Domains
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-default bg-surface-lowest hover:bg-surface-high px-3 py-1.5 text-xs font-semibold text-fg-secondary cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      }
    >
      {/* 1. Endpoint Detail */}
      {target.kind === 'endpoint' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 font-mono">
            <div className="rounded-md border border-default bg-surface-lowest p-2.5">
              <div className="text-[10px] uppercase text-fg-muted">Status</div>
              <div
                className={`text-sm font-semibold uppercase mt-0.5 ${
                  target.endpoint.status === 'down'
                    ? 'text-error'
                    : target.endpoint.status === 'degraded'
                      ? 'text-tertiary'
                      : 'text-primary'
                }`}
              >
                {target.endpoint.status}
              </div>
            </div>
            <div className="rounded-md border border-default bg-surface-lowest p-2.5">
              <div className="text-[10px] uppercase text-fg-muted">Probe Latency</div>
              <div className="text-sm font-semibold text-fg-primary tabular-nums mt-0.5">
                {target.endpoint.latencyMs}ms
              </div>
            </div>
            <div className="rounded-md border border-default bg-surface-lowest p-2.5">
              <div className="text-[10px] uppercase text-fg-muted">Uptime / Errors</div>
              <div className="text-sm font-semibold text-fg-primary tabular-nums mt-0.5">
                {target.endpoint.uptimePct.toFixed(1)}% · {target.endpoint.errorCount} err
              </div>
            </div>
          </div>

          <div className="rounded-md border border-default bg-surface-lowest p-3 space-y-1">
            <div className="font-sans text-xs font-semibold text-fg-primary">
              {target.endpoint.statusText || 'Live Diagnostics'}
            </div>
            <p className="text-xs text-fg-secondary">
              {target.endpoint.statusMeaning || 'Live D1 probe completed.'}
            </p>
            <div className="font-mono text-[10px] text-fg-muted pt-1">
              Last checked: {formatRelativeTime(target.endpoint.lastChecked)}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="font-sans text-xs font-semibold text-fg-primary">
              Recent Audit Events for {target.endpoint.name}
            </div>
            {(() => {
              const matching = (stats.auditLogs?.recentLogs ?? [])
                .filter((l) =>
                  target.endpoint.category === 'system'
                    ? l.category === 'system'
                    : l.category === target.endpoint.category
                )
                .slice(0, 5);
              if (matching.length === 0) {
                return (
                  <div className="rounded-md border border-default bg-surface-lowest p-3 text-xs text-fg-muted text-center">
                    No recent warnings or errors recorded for this subsystem.
                  </div>
                );
              }
              return (
                <div className="divide-y divide-subtle rounded-md border border-default bg-surface-lowest">
                  {matching.map((log) => (
                    <div key={log.id} className="p-2.5 flex items-start justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-semibold text-fg-primary truncate">{log.title}</div>
                        <div className="font-mono text-[11px] text-fg-secondary truncate">
                          {log.message}
                        </div>
                      </div>
                      <span className="font-mono text-[10px] text-fg-muted shrink-0">
                        {formatRelativeTime(log.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* 2. Site Uptime Detail */}
      {target.kind === 'uptime' && (
        <div className="space-y-2.5">
          {(stats.apiHealth?.endpoints ?? []).map((ep) => (
            <div
              key={ep.path}
              className="rounded-md border border-default bg-surface-lowest px-3 py-2 flex items-center justify-between gap-2 text-xs"
            >
              <div className="min-w-0">
                <div className="font-semibold text-fg-primary">{ep.name}</div>
                <div className="font-mono text-[11px] text-fg-muted truncate">
                  {ep.path} · {ep.statusText || ep.status}
                </div>
              </div>
              <div className="font-mono text-right shrink-0">
                <div
                  className={`font-semibold uppercase ${
                    ep.status === 'down'
                      ? 'text-error'
                      : ep.status === 'degraded'
                        ? 'text-tertiary'
                        : 'text-primary'
                  }`}
                >
                  {ep.status} · {ep.latencyMs}ms
                </div>
                <div className="text-[10px] text-fg-muted">
                  {ep.uptimePct.toFixed(1)}% up · {ep.errorCount} err
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 3. Edge Traffic Detail */}
      {target.kind === 'traffic' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 font-mono">
            <div className="rounded-md border border-default bg-surface-lowest p-2.5">
              <div className="text-[10px] uppercase text-fg-muted">Edge Requests</div>
              <div className="text-base font-semibold text-fg-primary tabular-nums mt-0.5">
                {(cfSec?.totalRequests7d ?? stats.globalEdge?.totalGlobalSignals ?? 0).toLocaleString()}
              </div>
            </div>
            <div className="rounded-md border border-default bg-surface-lowest p-2.5">
              <div className="text-[10px] uppercase text-error">Threats Mitigated</div>
              <div className="text-base font-semibold text-error tabular-nums mt-0.5">
                {(cfSec?.totalThreats7d ?? 0).toLocaleString()}
              </div>
            </div>
            <div className="rounded-md border border-default bg-surface-lowest p-2.5">
              <div className="text-[10px] uppercase text-fg-muted">Active Attacks (15m)</div>
              <div className="text-base font-semibold text-primary tabular-nums mt-0.5">
                {cfSec?.liveAttackCount ?? 0}
              </div>
            </div>
          </div>

          <div className="rounded-md border border-default bg-surface-lowest p-3 space-y-1.5">
            <div className="font-sans text-xs font-semibold text-fg-primary">
              Top Cloudflare Edge POPs
            </div>
            {(cfSec?.topColos ?? []).length === 0 ? (
              <div className="text-xs text-fg-muted">
                Connected via {stats.globalEdge?.viewerColo || 'EDGE'} ({stats.globalEdge?.viewerCity || 'Local'}).
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 font-mono text-xs">
                {cfSec?.topColos.slice(0, 6).map((colo) => (
                  <div key={colo.coloCode} className="rounded border border-subtle px-2 py-1.5">
                    <div className="font-semibold text-fg-primary">
                      {colo.coloCode} · {colo.country}
                    </div>
                    <div className="text-[11px] text-fg-muted">
                      {colo.requests.toLocaleString()} reqs
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4. Vault Health Detail */}
      {target.kind === 'vault-health' && (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2.5 font-mono">
            <div className="rounded-md border border-default bg-surface-lowest p-2.5">
              <div className="text-[10px] uppercase text-primary">Strong</div>
              <div className="text-base font-semibold text-primary tabular-nums">{health.strong}</div>
            </div>
            <div className="rounded-md border border-default bg-surface-lowest p-2.5">
              <div className="text-[10px] uppercase text-tertiary">Reused</div>
              <div className="text-base font-semibold text-tertiary tabular-nums">{health.reused}</div>
            </div>
            <div className="rounded-md border border-default bg-surface-lowest p-2.5">
              <div className="text-[10px] uppercase text-error">Weak</div>
              <div className="text-base font-semibold text-error tabular-nums">{health.weak}</div>
            </div>
          </div>

          {reuseGroups.length > 0 && (
            <div className="rounded-md border border-default bg-surface-lowest p-3 space-y-1.5">
              <div className="font-sans text-xs font-semibold text-fg-primary">
                Top Reused Password Groups
              </div>
              {reuseGroups.map((group, idx) => (
                <div key={`m-grp-${idx}`} className="font-mono text-[11px] text-fg-secondary truncate">
                  <span className="text-tertiary font-semibold">{group.length}x:</span>{' '}
                  {group.map((c) => c.siteName).join(', ')}
                </div>
              ))}
            </div>
          )}

          {weakestList.length > 0 && (
            <div className="rounded-md border border-default bg-surface-lowest p-3 space-y-1.5">
              <div className="font-sans text-xs font-semibold text-fg-primary">
                Weakest Passwords
              </div>
              {weakestList.map(({ cred, reason }) => (
                <div key={cred.id} className="flex justify-between gap-2 font-mono text-[11px]">
                  <span className="text-fg-primary truncate">{cred.siteName}</span>
                  <span className="text-error truncate">{reason}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 5. Credentials & 2FA Detail */}
      {target.kind === 'credentials' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 font-mono">
            <div className="rounded-md border border-default bg-surface-lowest p-2.5">
              <div className="text-[10px] uppercase text-fg-muted">Passwords</div>
              <div className="text-base font-semibold text-fg-primary tabular-nums">
                {credentials.length || stats.credentials.totalPasswords}
              </div>
            </div>
            <div className="rounded-md border border-default bg-surface-lowest p-2.5">
              <div className="text-[10px] uppercase text-fg-muted">2FA Tokens</div>
              <div className="text-base font-semibold text-secondary tabular-nums">
                {twoFactorTokens.length || stats.credentials.totalTokens}
              </div>
            </div>
            <div className="rounded-md border border-default bg-surface-lowest p-2.5">
              <div className="text-[10px] uppercase text-fg-muted">Linked 2FA</div>
              <div className="text-base font-semibold text-primary tabular-nums">
                {stats.credentials.linkedTwoFactor}
              </div>
            </div>
          </div>

          <div className="rounded-md border border-default bg-surface-lowest divide-y divide-subtle">
            {stats.credentials.recentCredentials.slice(0, 6).map((item) => (
              <div key={item.id} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  {item.kind === '2fa' ? (
                    <Key size={13} className="text-secondary shrink-0" />
                  ) : (
                    <Password size={13} className="text-primary shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="font-semibold text-fg-primary truncate">{item.name}</div>
                    <div className="font-mono text-[11px] text-fg-muted truncate">{item.subtitle}</div>
                  </div>
                </div>
                <span className="font-mono text-[10px] text-fg-muted shrink-0">
                  {formatRelativeTime(item.timestamp)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 6. Mail Detail */}
      {target.kind === 'mail' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 font-mono">
            <div className="rounded-md border border-default bg-surface-lowest p-2.5">
              <div className="text-[10px] uppercase text-fg-muted">Aliases</div>
              <div className="text-base font-semibold text-fg-primary tabular-nums">
                {stats.mail.totalAccounts}
              </div>
            </div>
            <div className="rounded-md border border-default bg-surface-lowest p-2.5">
              <div className="text-[10px] uppercase text-secondary">Forwarded</div>
              <div className="text-base font-semibold text-secondary tabular-nums">
                {stats.mail.forwardedAccounts} ({stats.mail.forwardPercentage}%)
              </div>
            </div>
            <div className="rounded-md border border-default bg-surface-lowest p-2.5">
              <div className="text-[10px] uppercase text-primary">D1 Stored</div>
              <div className="text-base font-semibold text-primary tabular-nums">
                {stats.mail.directInboxAccounts} ({stats.mail.totalReceivedMessages} msgs)
              </div>
            </div>
          </div>

          <div className="rounded-md border border-default bg-surface-lowest divide-y divide-subtle">
            {stats.mail.recentAccounts.slice(0, 6).map((acc) => (
              <div key={acc.id} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-mono font-semibold text-fg-primary truncate">{acc.email}</div>
                  <div className="font-mono text-[11px] text-fg-muted truncate">
                    {acc.forwardTo ? `→ ${acc.forwardTo}` : 'Direct D1 inbox'}
                  </div>
                </div>
                <span className="font-mono text-[10px] text-fg-muted shrink-0">
                  {formatRelativeTime(acc.createdAt)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 7. Notes & Domains Detail */}
      {target.kind === 'notes-domains' && (
        <div className="space-y-3">
          <div className="rounded-md border border-default bg-surface-lowest divide-y divide-subtle">
            {(stats.globalEdge?.domains ?? []).map((dom) => (
              <div key={dom.domain} className="px-3 py-2 flex items-center justify-between gap-2 text-xs font-mono">
                <span className="font-semibold text-fg-primary truncate">{dom.domain}</span>
                <span className="text-fg-secondary shrink-0">
                  {dom.primaryColo} · {dom.mailboxes} aliases · {dom.signals.toLocaleString()} signals
                </span>
              </div>
            ))}
          </div>

          <div className="rounded-md border border-default bg-surface-lowest p-3 text-xs font-mono text-fg-secondary flex items-center justify-between">
            <span>Notes: {stats.notes.totalNotes} total · {stats.notes.totalFolders} folders</span>
            <span>{stats.notes.pinnedNotes} pinned · {stats.notes.archivedNotes} archived</span>
          </div>
        </div>
      )}
    </BaseModal>
  );
};
