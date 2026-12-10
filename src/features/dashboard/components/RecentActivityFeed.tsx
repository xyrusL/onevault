import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Clock,
  EnvelopeSimple,
  Key,
  MagnifyingGlass,
  NotePencil,
  Password,
  ShieldWarning,
  X,
} from '@phosphor-icons/react';
import type { PortalSectionId } from '../../../shared/layouts/portal-layout';
import {
  formatRelativeTime,
  getCalendarDayKey,
} from '../../passwords/utils/password-strength.utils';
import type { DashboardStats } from '../types/dashboard.types';

interface RecentActivityFeedProps {
  stats: DashboardStats;
  searchQuery?: string;
  issuesOnly?: boolean;
  onNavigate?: (section: PortalSectionId) => void;
}

type FilterTab = 'all' | 'security' | 'mail' | 'notes';

interface RawFeedItem {
  id: string;
  groupKind: 'credential' | 'token' | 'mail_msg' | 'mail_acc' | 'note' | 'security';
  tab: Exclude<FilterTab, 'all'>;
  title: string;
  subtitle: string;
  timestamp: string;
  targetSection?: PortalSectionId;
}

interface GroupedFeedItem {
  id: string;
  tab: Exclude<FilterTab, 'all'>;
  groupKind: RawFeedItem['groupKind'];
  title: string;
  subtitle: string;
  timestamp: string;
  count: number;
  targetSection?: PortalSectionId;
}

const TABS: Array<{ id: FilterTab; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'security', label: 'Security' },
  { id: 'mail', label: 'Mail' },
  { id: 'notes', label: 'Notes' },
];

function renderKindIcon(kind: RawFeedItem['groupKind']) {
  switch (kind) {
    case 'credential':
      return <Password size={13} weight="duotone" className="text-primary" />;
    case 'token':
      return <Key size={13} weight="duotone" className="text-secondary" />;
    case 'mail_msg':
    case 'mail_acc':
      return <EnvelopeSimple size={13} weight="duotone" className="text-secondary" />;
    case 'note':
      return <NotePencil size={13} weight="duotone" className="text-tertiary" />;
    default:
      return <ShieldWarning size={13} weight="duotone" className="text-error" />;
  }
}

export const RecentActivityFeed: React.FC<RecentActivityFeedProps> = ({
  stats,
  searchQuery = '',
  issuesOnly = false,
  onNavigate,
}) => {
  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [drawerQuery, setDrawerQuery] = useState('');

  useEffect(() => {
    if (!isDrawerOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsDrawerOpen(false);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isDrawerOpen]);

  const { rawItems, groupedItems } = useMemo(() => {
    const raw: RawFeedItem[] = [];

    stats.mail.recentMessages.forEach((msg) => {
      raw.push({
        id: `msg-${msg.id}`,
        groupKind: 'mail_msg',
        tab: 'mail',
        title: msg.subject || '(No subject)',
        subtitle: `${msg.senderName || msg.sender} → ${msg.recipientEmail}`,
        timestamp: msg.receivedAt,
        targetSection: 'mail',
      });
    });

    stats.mail.recentAccounts.forEach((acc) => {
      raw.push({
        id: `acc-${acc.id}`,
        groupKind: 'mail_acc',
        tab: 'mail',
        title: `Alias created: ${acc.email}`,
        subtitle: acc.forwardTo ? `Forwarding to ${acc.forwardTo}` : 'Direct D1 inbox',
        timestamp: acc.createdAt,
        targetSection: 'mail',
      });
    });

    stats.notes.recentNotes.forEach((n) => {
      raw.push({
        id: `note-${n.id}`,
        groupKind: 'note',
        tab: 'notes',
        title: n.title || 'Untitled Note',
        subtitle: n.folderName ? `Folder: ${n.folderName}` : 'Vault Note',
        timestamp: n.updatedAt,
        targetSection: 'notes',
      });
    });

    stats.credentials.recentCredentials.forEach((item) => {
      if (item.kind === 'password') {
        raw.push({
          id: `pwd-${item.id}`,
          groupKind: 'credential',
          tab: 'security',
          title: item.name,
          subtitle: item.subtitle || 'Saved credential',
          timestamp: item.timestamp,
          targetSection: 'passwords',
        });
      } else {
        raw.push({
          id: `totp-${item.id}`,
          groupKind: 'token',
          tab: 'security',
          title: `${item.name} 2FA`,
          subtitle: item.subtitle || 'TOTP authenticator',
          timestamp: item.timestamp,
          targetSection: 'two-factor',
        });
      }
    });

    stats.auditLogs?.recentLogs?.forEach((log) => {
      raw.push({
        id: `audit-${log.id}`,
        groupKind: 'security',
        tab:
          log.category === 'mail'
            ? 'mail'
            : log.category === 'notes'
              ? 'notes'
              : 'security',
        title: log.title,
        subtitle: log.message,
        timestamp: log.createdAt,
        targetSection:
          log.category === 'mail'
            ? 'mail'
            : log.category === 'notes'
              ? 'notes'
              : 'passwords',
      });
    });

    raw.sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );

    // Group repeated events of the same kind on the same calendar day
    const grouped: GroupedFeedItem[] = [];
    const bucketMap = new Map<string, RawFeedItem[]>();

    for (const item of raw) {
      const dayKey = getCalendarDayKey(item.timestamp) || 'recent';
      const bucketKey = `${item.groupKind}::${dayKey}`;
      const list = bucketMap.get(bucketKey) ?? [];
      list.push(item);
      bucketMap.set(bucketKey, list);
    }

    for (const [bucketKey, list] of bucketMap.entries()) {
      const first = list[0];
      if (list.length > 2 && first.groupKind === 'credential') {
        grouped.push({
          id: `grp-${bucketKey}`,
          tab: first.tab,
          groupKind: first.groupKind,
          title: `Imported or updated ${list.length} credentials`,
          subtitle: `${list
            .slice(0, 3)
            .map((x) => x.title)
            .join(', ')}${list.length > 3 ? ` +${list.length - 3} more` : ''}`,
          timestamp: first.timestamp,
          count: list.length,
          targetSection: 'passwords',
        });
      } else if (list.length > 2 && first.groupKind === 'mail_acc') {
        grouped.push({
          id: `grp-${bucketKey}`,
          tab: first.tab,
          groupKind: first.groupKind,
          title: `Created ${list.length} mail aliases`,
          subtitle: list
            .slice(0, 2)
            .map((x) => x.title.replace('Alias created: ', ''))
            .join(', '),
          timestamp: first.timestamp,
          count: list.length,
          targetSection: 'mail',
        });
      } else {
        for (const item of list) {
          grouped.push({
            id: item.id,
            tab: item.tab,
            groupKind: item.groupKind,
            title: item.title,
            subtitle: item.subtitle,
            timestamp: item.timestamp,
            count: 1,
            targetSection: item.targetSection,
          });
        }
      }
    }

    grouped.sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );

    return { rawItems: raw, groupedItems: grouped };
  }, [stats]);

  const filteredGrouped = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return groupedItems.filter((item) => {
      if (activeTab !== 'all' && item.tab !== activeTab) return false;
      if (issuesOnly && item.groupKind !== 'security') return false;
      if (q && !item.title.toLowerCase().includes(q) && !item.subtitle.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [groupedItems, activeTab, searchQuery, issuesOnly]);

  const drawerFiltered = useMemo(() => {
    const q = drawerQuery.trim().toLowerCase();
    const base =
      activeTab === 'all'
        ? rawItems
        : rawItems.filter((item) => item.tab === activeTab);
    if (!q) return base;
    return base.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q)
    );
  }, [rawItems, activeTab, drawerQuery]);

  return (
    <>
      <section className="rounded-lg border border-default bg-surface-low p-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3 flex-wrap">
            <h2 className="font-sans text-sm font-semibold text-fg-primary">
              Recent Vault Activity
            </h2>
            <div
              role="tablist"
              aria-label="Activity filter"
              className="inline-flex items-center gap-0.5 rounded bg-surface-lowest border border-default p-0.5"
            >
              {TABS.map((t) => {
                const selected = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveTab(t.id)}
                    className={`px-2 py-0.5 rounded-sm font-sans text-xs font-semibold transition-colors cursor-pointer ${
                      selected
                        ? 'bg-fg-primary text-canvas'
                        : 'text-fg-secondary hover:text-fg-primary hover:bg-surface-high'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>

          {rawItems.length > 0 && (
            <button
              type="button"
              onClick={() => setIsDrawerOpen(true)}
              className="inline-flex items-center gap-1 font-sans text-xs font-semibold text-fg-secondary hover:text-primary cursor-pointer"
            >
              <span>View all ({rawItems.length})</span>
              <ArrowRight size={12} />
            </button>
          )}
        </div>

        {filteredGrouped.length === 0 ? (
          <div className="py-6 text-center text-xs text-fg-muted">
            No data yet
          </div>
        ) : (
          <div className="divide-y divide-subtle">
            {filteredGrouped.slice(0, 6).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => item.targetSection && onNavigate?.(item.targetSection)}
                className="w-full flex items-center justify-between gap-3 py-2 text-left hover:bg-surface-container/50 rounded px-1.5 -mx-1.5 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-6 h-6 rounded bg-surface-container border border-default flex items-center justify-center shrink-0">
                    {renderKindIcon(item.groupKind)}
                  </span>
                  <div className="min-w-0">
                    <div className="font-sans text-xs font-semibold text-fg-primary truncate">
                      {item.title}
                    </div>
                    <div className="font-mono text-[11px] text-fg-secondary truncate">
                      {item.subtitle}
                    </div>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 font-mono text-[11px] text-fg-muted shrink-0">
                  <Clock size={11} />
                  <span>{formatRelativeTime(item.timestamp)}</span>
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Right-Side Activity Drawer */}
      {isDrawerOpen && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[1px]"
            onClick={() => setIsDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="All vault activity"
            className="fixed inset-y-0 right-0 z-50 w-full max-w-md bg-surface-low border-l border-default shadow-card flex flex-col"
          >
            <header className="flex items-center justify-between gap-2 px-4 py-3 border-b border-default bg-surface-container">
              <div>
                <h3 className="font-sans text-sm font-semibold text-fg-primary">
                  Vault Activity Log
                </h3>
                <p className="font-mono text-[11px] text-fg-muted">
                  {drawerFiltered.length} events
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsDrawerOpen(false)}
                aria-label="Close activity drawer"
                className="p-1.5 rounded-md text-fg-muted hover:text-fg-primary hover:bg-surface-high cursor-pointer"
              >
                <X size={16} weight="bold" />
              </button>
            </header>

            <div className="p-3 border-b border-default">
              <div className="relative">
                <MagnifyingGlass
                  size={14}
                  className="text-fg-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                />
                <input
                  type="search"
                  value={drawerQuery}
                  onChange={(e) => setDrawerQuery(e.target.value)}
                  placeholder="Filter events..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-md bg-surface-lowest border border-default text-xs text-fg-primary placeholder:text-fg-placeholder focus:border-focus focus:outline-none"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain divide-y divide-subtle p-3">
              {drawerFiltered.length === 0 ? (
                <div className="py-10 text-center text-xs text-fg-muted">
                  No matching events
                </div>
              ) : (
                drawerFiltered.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setIsDrawerOpen(false);
                      if (item.targetSection) onNavigate?.(item.targetSection);
                    }}
                    className="w-full flex items-center justify-between gap-2.5 py-2.5 text-left hover:bg-surface-container/50 rounded px-1.5 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-6 h-6 rounded bg-surface-container border border-default flex items-center justify-center shrink-0">
                        {renderKindIcon(item.groupKind)}
                      </span>
                      <div className="min-w-0">
                        <div className="font-sans text-xs font-semibold text-fg-primary truncate">
                          {item.title}
                        </div>
                        <div className="font-mono text-[11px] text-fg-secondary truncate">
                          {item.subtitle}
                        </div>
                      </div>
                    </div>
                    <span className="font-mono text-[11px] text-fg-muted shrink-0">
                      {formatRelativeTime(item.timestamp)}
                    </span>
                  </button>
                ))
              )}
            </div>
          </aside>
        </>
      )}
    </>
  );
};
