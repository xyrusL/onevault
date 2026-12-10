import React, { useMemo, useState } from 'react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis } from 'recharts';
import { EnvelopeSimple } from '@phosphor-icons/react';
import { formatRelativeTime } from '../../passwords/utils/password-strength.utils';
import type { DashboardMailStats } from '../types/dashboard.types';

interface MailFlowCardProps {
  mail: DashboardMailStats;
}

type MailViewTab = 'targets' | 'domains' | 'inbox';

export const MailFlowCard: React.FC<MailFlowCardProps> = ({ mail }) => {
  const [activeTab, setActiveTab] = useState<MailViewTab>('targets');

  const inboundBuckets = useMemo(() => {
    if (!mail.recentMessages || mail.recentMessages.length === 0) return [];
    const counts = new Map<string, number>();
    for (const msg of mail.recentMessages) {
      const d = new Date(msg.receivedAt);
      const key = Number.isNaN(d.getTime())
        ? 'Recent'
        : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([day, count]) => ({ day, count }))
      .slice(-7);
  }, [mail.recentMessages]);

  const forwardTargets = mail.forwardTargets ?? [];
  const domainBreakdown = mail.domainBreakdown ?? [];
  const activeRecipients = mail.activeRecipients ?? [];
  const domainCount = domainBreakdown.length || mail.activeSubdomains;
  const maxDomainCount = domainBreakdown[0]?.count || 1;

  return (
    <section className="h-full rounded-lg border border-default bg-surface-low p-3.5 flex flex-col justify-between gap-2.5">
      {/* Header + View Controller */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <EnvelopeSimple size={15} weight="duotone" className="text-secondary shrink-0" />
          <h2 className="font-sans text-sm font-semibold text-fg-primary truncate">
            Mail Flow
          </h2>
          <span className="font-mono text-[10px] text-fg-muted tabular-nums shrink-0">
            {domainCount}d · {mail.totalAccounts}a
          </span>
        </div>

        <div
          role="tablist"
          aria-label="Mail flow view"
          className="inline-flex items-center rounded bg-surface-lowest border border-default p-0.5 shrink-0"
        >
          {(
            [
              { id: 'targets', label: 'Targets' },
              { id: 'domains', label: 'Domains' },
              { id: 'inbox', label: 'Inbox' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-1.5 py-0.5 rounded-sm font-mono text-[10px] font-semibold cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-fg-primary text-canvas'
                  : 'text-fg-secondary hover:text-fg-primary'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Compact 3-Column Summary Row */}
      <div className="grid grid-cols-3 gap-1.5 font-mono">
        <div className="rounded-md border border-default bg-surface-lowest px-2 py-1.5">
          <div className="text-[9px] text-fg-muted uppercase">Forward</div>
          <div className="text-xs font-semibold text-secondary tabular-nums mt-0.5">
            {mail.forwardedAccounts} ({mail.forwardPercentage}%)
          </div>
        </div>
        <div className="rounded-md border border-default bg-surface-lowest px-2 py-1.5">
          <div className="text-[9px] text-fg-muted uppercase">D1 Box</div>
          <div className="text-xs font-semibold text-primary tabular-nums mt-0.5">
            {mail.directInboxAccounts} ({mail.directPercentage}%)
          </div>
        </div>
        <div className="rounded-md border border-default bg-surface-lowest px-2 py-1.5">
          <div className="text-[9px] text-fg-muted uppercase">Msgs</div>
          <div className="text-xs font-semibold text-fg-primary tabular-nums mt-0.5">
            {mail.totalReceivedMessages}
            {mail.unreadMessages > 0 ? ` · ${mail.unreadMessages}u` : ''}
          </div>
        </div>
      </div>

      {/* Controlled View Body */}
      <div className="flex-1 min-h-[120px] flex flex-col justify-center">
        {activeTab === 'targets' && (
          forwardTargets.length === 0 ? (
            <div className="text-center text-[11px] font-mono text-fg-muted">
              No forwarding targets configured.
            </div>
          ) : (
            <div className="space-y-2">
              {forwardTargets.slice(0, 4).map((ft) => (
                <div key={ft.target} className="space-y-0.5 font-mono text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-fg-primary truncate min-w-0">{ft.target}</span>
                    <span className="text-fg-secondary tabular-nums shrink-0">
                      {ft.count} ({ft.percentage}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-surface-container overflow-hidden">
                    <div
                      className="h-full bg-secondary rounded-full"
                      style={{ width: `${Math.max(4, ft.percentage)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )
        )}

        {activeTab === 'domains' && (
          domainBreakdown.length === 0 ? (
            <div className="text-center text-[11px] font-mono text-fg-muted">
              No active mail domains found.
            </div>
          ) : (
            <div className="space-y-2">
              {domainBreakdown.slice(0, 4).map((d) => {
                const pct = Math.round((d.count / maxDomainCount) * 100);
                return (
                  <div key={d.domain} className="space-y-0.5 font-mono text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-fg-primary truncate min-w-0">{d.domain}</span>
                      <span className="text-fg-secondary tabular-nums shrink-0">
                        {d.count} aliases
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-surface-container overflow-hidden">
                      <div
                        className="h-full bg-primary rounded-full"
                        style={{ width: `${Math.max(6, pct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )
        )}

        {activeTab === 'inbox' && (
          inboundBuckets.length === 0 ? (
            <div className="text-center text-[11px] font-mono text-fg-muted">
              0 D1-stored messages
            </div>
          ) : (
            <div className="space-y-2">
              <div className="h-20 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={inboundBuckets} margin={{ top: 2, right: 0, left: 0, bottom: 0 }}>
                    <XAxis
                      dataKey="day"
                      tick={{ fontSize: 9, fill: 'var(--fg-muted)', fontFamily: 'Roboto Mono, monospace' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: 'var(--surface-container)' }}
                      contentStyle={{
                        backgroundColor: 'var(--surface-lowest)',
                        border: '1px solid var(--border-default)',
                        borderRadius: '6px',
                        fontSize: '11px',
                        fontFamily: 'Roboto Mono, monospace',
                      }}
                    />
                    <Bar dataKey="count" fill="var(--primary)" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              {activeRecipients.length > 0 && (
                <div className="space-y-1 font-mono text-[10px]">
                  {activeRecipients.slice(0, 2).map((rec) => (
                    <div key={rec.email} className="flex items-center justify-between gap-2 text-fg-secondary">
                      <span className="truncate min-w-0 text-fg-primary">{rec.email}</span>
                      <span className="shrink-0 text-fg-muted">
                        {rec.count} · {formatRelativeTime(rec.lastReceivedAt)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )
        )}
      </div>
    </section>
  );
};
