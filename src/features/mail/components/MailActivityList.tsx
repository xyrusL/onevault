import React, { useMemo, useState } from 'react';
import {
  ArrowSquareOut,
  Check,
  Copy,
  EnvelopeOpen,
  Key,
} from '@phosphor-icons/react';
import { PaginationBar } from '../../../shared/components/pagination';
import type { PortalSectionId } from '../../../shared/layouts/portal-layout';
import type { PasswordCredential } from '../../passwords/types/passwords.types';
import type { MailActivityItem } from '../types/mail-inbox.types';
import {
  isVaultDestination,
  type MailAccountItem,
  type MailActivityTypeFilter,
  type MailAliasControl,
} from '../types/mail.types';
import {
  findCredentialForSecurityAlert,
  formatExactMailTimestamp,
  formatRelativeMailTime,
  groupMailActivities,
  type GroupedMailActivity,
} from '../utils/mail-intelligence.utils';
import {
  resolveActivityService,
  type CustomServiceDef,
  type UserServiceRule,
} from '../utils/mail-service-rules.utils';
import { ServiceTagChipWithPopover } from './ServiceTagChipWithPopover';

interface MailActivityListProps {
  items: MailActivityItem[];
  accounts: MailAccountItem[];
  credentials: PasswordCredential[];
  controlsByAccountId: Record<string, MailAliasControl>;
  serviceRules: UserServiceRule[];
  customServices: CustomServiceDef[];
  typeFilter: MailActivityTypeFilter;
  onSaveServiceRule: (rule: UserServiceRule) => void;
  onCreateCustomService: (def: CustomServiceDef) => void;
  onMarkRead: (ids: string[]) => void;
  onMarkAllRead: () => void;
  onSelectAccount: (account: MailAccountItem) => void;
  onOpenMessage: (account: MailAccountItem, messageId: string) => void;
  onNavigate?: (section: PortalSectionId) => void;
}

const PAGE_SIZE = 25;

function categoryBadgeStyle(cat: GroupedMailActivity['classification']['category']) {
  switch (cat) {
    case 'login-code':
      return 'bg-on-secondary/50 border-secondary/40 text-secondary';
    case 'security-alert':
      return 'bg-error-container/60 border-error/40 text-error';
    case 'order':
      return 'bg-on-primary/50 border-primary/35 text-primary';
    case 'marketing':
      return 'bg-surface-container border-default text-fg-muted';
    default:
      return '';
  }
}

function getDayBucketLabel(iso: string): 'TODAY' | 'THIS WEEK' | 'EARLIER' {
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return 'EARLIER';
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const sevenDaysAgo = startOfToday - 6 * 86400 * 1000;
  if (ts >= startOfToday) return 'TODAY';
  if (ts >= sevenDaysAgo) return 'THIS WEEK';
  return 'EARLIER';
}

export const MailActivityList: React.FC<MailActivityListProps> = ({
  items,
  accounts,
  credentials,
  controlsByAccountId,
  serviceRules,
  customServices,
  typeFilter,
  onSaveServiceRule,
  onCreateCustomService,
  onMarkRead,
  onMarkAllRead,
  onSelectAccount,
  onOpenMessage,
  onNavigate,
}) => {
  const [page, setPage] = useState(1);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const accountById = useMemo(() => {
    const map = new Map<string, MailAccountItem>();
    for (const a of accounts) map.set(a.id, a);
    return map;
  }, [accounts]);

  const grouped = useMemo(() => groupMailActivities(items), [items]);

  const filteredGroups = useMemo(() => {
    if (typeFilter === 'all') return grouped;
    return grouped.filter((g) => g.classification.category === typeFilter);
  }, [grouped, typeFilter]);

  const unreadCount = useMemo(
    () => items.filter((i) => !i.isRead).length,
    [items]
  );

  const totalPages = Math.max(1, Math.ceil(filteredGroups.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filteredGroups.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const sections = useMemo(() => {
    const order: Array<'TODAY' | 'THIS WEEK' | 'EARLIER'> = [
      'TODAY',
      'THIS WEEK',
      'EARLIER',
    ];
    const map = new Map<string, GroupedMailActivity[]>();
    for (const g of pageItems) {
      const lbl = getDayBucketLabel(g.primary.receivedAt);
      const list = map.get(lbl) ?? [];
      list.push(g);
      map.set(lbl, list);
    }
    return order
      .filter((lbl) => (map.get(lbl)?.length ?? 0) > 0)
      .map((lbl) => ({ label: lbl, rows: map.get(lbl)! }));
  }, [pageItems]);

  const handleCopyCode = (e: React.MouseEvent, key: string, code: string) => {
    e.stopPropagation();
    void navigator.clipboard?.writeText(code);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1800);
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2">
      {unreadCount > 0 && (
        <div className="shrink-0 flex justify-end">
          <button
            type="button"
            onClick={onMarkAllRead}
            className="inline-flex items-center gap-1 rounded-md border border-default bg-surface-low hover:bg-surface-high px-2.5 py-1 text-[11px] font-semibold text-fg-primary cursor-pointer"
          >
            <EnvelopeOpen size={12} />
            <span>Mark all read ({unreadCount})</span>
          </button>
        </div>
      )}

      {filteredGroups.length === 0 ? (
        <div className="rounded-lg border border-default bg-surface-low p-8 text-center space-y-1.5">
          <div className="font-sans text-sm font-semibold text-fg-primary">
            No mail activity
          </div>
          <p className="text-xs text-fg-muted">
            {items.length === 0
              ? 'No inbound messages have been recorded in D1 yet.'
              : 'No messages match the selected filters.'}
          </p>
        </div>
      ) : (
        <div className="flex-1 min-h-0 rounded-lg border border-default bg-surface-low overflow-y-auto overscroll-contain">
          {sections.map((sec) => (
            <div key={sec.label}>
              <div className="sticky top-0 z-10 px-3 py-1 bg-surface-container/95 backdrop-blur-xs border-b border-subtle font-mono text-[10px] font-semibold uppercase tracking-wider text-fg-muted">
                {sec.label}
              </div>

              <div className="divide-y divide-subtle">
                {sec.rows.map((grp) => {
                  const item = grp.primary;
                  const acc = accountById.get(item.mailAccountId);
                  const ctrl = controlsByAccountId[item.mailAccountId];
                  const isBlocked =
                    ctrl?.paused ||
                    (ctrl?.blockedSenders ?? []).some((b) =>
                      item.sender.toLowerCase().includes(b.toLowerCase())
                    );
                  const isVault = isVaultDestination(item.forwardTo);

                  const matchedCred =
                    grp.classification.category === 'security-alert'
                      ? findCredentialForSecurityAlert(item, credentials)
                      : null;

                  const resolvedService = resolveActivityService(
                    item,
                    matchedCred ? [matchedCred] : [],
                    serviceRules,
                    customServices
                  );

                  const showTypeChip = grp.classification.category !== 'general';

                  return (
                    <div
                      key={grp.key}
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        if (grp.hasUnread) onMarkRead(grp.allIds);
                        if (acc) {
                          if (isVault) onOpenMessage(acc, item.id);
                          else onSelectAccount(acc);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          if (grp.hasUnread) onMarkRead(grp.allIds);
                          if (acc) onSelectAccount(acc);
                        }
                      }}
                      className={`h-11 px-3 flex items-center justify-between gap-2.5 transition-colors cursor-pointer ${
                        grp.hasUnread
                          ? 'bg-surface-container/35 hover:bg-surface-container/65'
                          : 'hover:bg-surface-container/50'
                      }`}
                    >
                      {/* Left: Status dot + Sender + Service Tag + Subject + Type chip (only non-general) */}
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <span
                          title={isBlocked ? 'Blocked' : 'Delivered'}
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            isBlocked
                              ? 'bg-error'
                              : grp.hasUnread
                                ? 'bg-secondary'
                                : 'bg-primary'
                          }`}
                        />

                        <span className="font-sans text-xs font-semibold text-fg-primary truncate max-w-[120px] shrink-0">
                          {item.senderName || item.sender}
                        </span>

                        <ServiceTagChipWithPopover
                          tag={resolvedService}
                          matchTarget={{
                            type: 'sender',
                            value: resolvedService.senderDomain || item.sender,
                          }}
                          customServices={customServices}
                          onSaveRule={onSaveServiceRule}
                          onCreateCustomService={onCreateCustomService}
                        />

                        <span className="text-xs text-fg-secondary truncate min-w-0">
                          {item.subject || '(No subject)'}
                        </span>

                        {grp.duplicateCount > 1 && (
                          <span className="rounded bg-surface-container border border-default px-1 py-0.5 font-mono text-[10px] font-semibold text-fg-primary shrink-0">
                            ×{grp.duplicateCount}
                          </span>
                        )}

                        {showTypeChip && (
                          <span
                            className={`hidden md:inline-flex rounded-sm border px-1.5 py-0.5 font-mono text-[10px] font-semibold shrink-0 ${categoryBadgeStyle(
                              grp.classification.category
                            )}`}
                          >
                            {grp.classification.label}
                          </span>
                        )}
                      </div>

                      {/* Right: Copy code / Open password / Alias / Blocked label / Relative time */}
                      <div className="flex items-center gap-2 shrink-0">
                        {grp.classification.otpCode && (
                          <button
                            type="button"
                            onClick={(e) =>
                              handleCopyCode(e, grp.key, grp.classification.otpCode!)
                            }
                            className="inline-flex items-center gap-1 rounded border border-secondary/40 bg-on-secondary/50 hover:bg-on-secondary px-1.5 py-0.5 font-mono text-[10px] font-semibold text-secondary cursor-pointer"
                          >
                            {copiedKey === grp.key ? (
                              <>
                                <Check size={10} weight="bold" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy size={10} />
                                <span>Copy {grp.classification.otpCode}</span>
                              </>
                            )}
                          </button>
                        )}

                        {matchedCred && onNavigate && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onNavigate('passwords');
                            }}
                            className="hidden sm:inline-flex items-center gap-1 rounded border border-error/40 bg-error-container/40 hover:bg-error-container/70 px-1.5 py-0.5 text-[10px] font-semibold text-error cursor-pointer"
                          >
                            <Key size={10} weight="bold" />
                            <span>Open {matchedCred.siteName}</span>
                            <ArrowSquareOut size={10} />
                          </button>
                        )}

                        <span className="hidden lg:inline font-mono text-[11px] text-fg-muted truncate max-w-[175px]">
                          {item.recipientEmail}
                        </span>

                        {isBlocked && (
                          <span className="font-mono text-[10px] font-semibold text-error">
                            Blocked
                          </span>
                        )}

                        <span
                          className="font-mono text-[11px] text-fg-muted tabular-nums w-12 text-right"
                          title={formatExactMailTimestamp(item.receivedAt)}
                        >
                          {formatRelativeMailTime(item.receivedAt).replace(' ago', '')}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="shrink-0">
          <PaginationBar
            currentPage={safePage}
            totalItems={filteredGroups.length}
            pageSize={PAGE_SIZE}
            itemLabel="events"
            onPageChange={setPage}
          />
        </div>
      )}
    </div>
  );
};
