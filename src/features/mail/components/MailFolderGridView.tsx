import React, { useMemo } from 'react';
import { FolderPlus, Plus } from '@phosphor-icons/react';
import type { MailActivityItem } from '../types/mail-inbox.types';
import type {
  MailAccountItem,
  MailAliasControl,
  MailDomain,
} from '../types/mail.types';
import {
  build30DaySparkline,
  formatRelativeMailTime,
  getAliasLifecycleStatus,
  getDomainAccent,
} from '../utils/mail-intelligence.utils';

interface MailFolderGridViewProps {
  domains: MailDomain[];
  accounts: MailAccountItem[];
  activityItems: MailActivityItem[];
  controlsByAccountId: Record<string, MailAliasControl>;
  onOpenFolder: (fullDomain: string) => void;
  onNewEmailInFolder: (fullDomain: string) => void;
  onAddSubdomain: (rootDomain: string) => void;
}

function FolderMiniSparkline({ values }: { values: number[] }) {
  const max = Math.max(...values, 1);
  const total = values.reduce((a, b) => a + b, 0);
  const w = 48;
  const h = 14;
  if (total === 0) return null;

  const barW = 3;
  const gap = (w - values.length * barW) / Math.max(1, values.length - 1);

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" className="shrink-0">
      {values.map((v, idx) => {
        const barH = v === 0 ? 1.5 : Math.max(3, (v / max) * (h - 2));
        const x = idx * (barW + gap);
        const y = h - barH;
        return (
          <rect
            key={idx}
            x={x}
            y={y}
            width={barW}
            height={barH}
            rx={1}
            fill={v > 0 ? 'var(--primary)' : 'var(--border-default)'}
            opacity={v > 0 ? 0.85 : 0.4}
          />
        );
      })}
    </svg>
  );
}

interface FolderCardStats {
  fullDomain: string;
  label: string;
  isRoot: boolean;
  aliasCount: number;
  activeCount: number;
  dormantCount: number;
  lastMailIso?: string;
  sparkline: number[];
}

interface RootGroup {
  rootDomain: string;
  totalAliases: number;
  folderCount: number;
  cards: FolderCardStats[];
}

export const MailFolderGridView: React.FC<MailFolderGridViewProps> = ({
  domains,
  accounts,
  activityItems,
  controlsByAccountId,
  onOpenFolder,
  onNewEmailInFolder,
  onAddSubdomain,
}) => {
  const groups = useMemo<RootGroup[]>(() => {
    const accountsByDomain = new Map<string, MailAccountItem[]>();
    for (const acc of accounts) {
      const d = acc.domain.toLowerCase();
      const list = accountsByDomain.get(d) ?? [];
      list.push(acc);
      accountsByDomain.set(d, list);
    }

    const activityByAccount = new Map<string, MailActivityItem[]>();
    for (const item of activityItems) {
      const list = activityByAccount.get(item.mailAccountId) ?? [];
      list.push(item);
      activityByAccount.set(item.mailAccountId, list);
    }

    const allDomainNames = Array.from(
      new Set([
        ...domains.map((d) => d.name.toLowerCase()),
        ...accounts.map((a) => a.domain.toLowerCase()),
      ])
    );

    const roots = allDomainNames.filter(
      (name) =>
        !allDomainNames.some(
          (other) => other !== name && name.endsWith(`.${other}`)
        )
    );

    const buildStats = (fullDomain: string, rootDomain: string): FolderCardStats => {
      const folderAccounts = accountsByDomain.get(fullDomain) ?? [];
      const folderActivity: MailActivityItem[] = [];
      let activeCount = 0;
      let dormantCount = 0;

      for (const acc of folderAccounts) {
        const acts = activityByAccount.get(acc.id) ?? [];
        folderActivity.push(...acts);
        const st = getAliasLifecycleStatus(
          acts.length,
          acts[0]?.receivedAt,
          controlsByAccountId[acc.id]
        );
        if (st === 'dormant') dormantCount++;
        else if (st === 'active') activeCount++;
      }

      folderActivity.sort(
        (a, b) => new Date(b.receivedAt).getTime() - new Date(a.receivedAt).getTime()
      );

      const isRoot = fullDomain === rootDomain;
      const defaultLabel = isRoot
        ? `${rootDomain} root`
        : fullDomain.slice(0, fullDomain.length - rootDomain.length - 1);

      return {
        fullDomain,
        label: defaultLabel,
        isRoot,
        aliasCount: folderAccounts.length,
        activeCount,
        dormantCount,
        lastMailIso: folderActivity[0]?.receivedAt,
        sparkline: build30DaySparkline(folderActivity),
      };
    };

    return roots
      .map((root) => {
        const subdomains = allDomainNames
          .filter((d) => d !== root && d.endsWith(`.${root}`))
          .sort();

        const rootStats = buildStats(root, root);
        const subStats = subdomains.map((s) => buildStats(s, root));

        const cards: FolderCardStats[] = [];
        if (rootStats.aliasCount > 0 || subStats.length > 0) {
          cards.push(rootStats);
        }
        cards.push(...subStats);

        const totalAliases = cards.reduce((sum, c) => sum + c.aliasCount, 0);
        return {
          rootDomain: root,
          totalAliases,
          folderCount: cards.length,
          cards,
        };
      })
      .sort((a, b) => b.totalAliases - a.totalAliases || a.rootDomain.localeCompare(b.rootDomain));
  }, [domains, accounts, activityItems, controlsByAccountId]);

  if (groups.length === 0) {
    return (
      <div className="rounded-lg border border-default bg-surface-low p-8 text-center text-xs text-fg-muted">
        No mail domains configured yet.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {groups.map((grp) => {
        const rootAccent = getDomainAccent(grp.rootDomain);

        // Collapse empty root domain (0 aliases, 0 subdomains) to one compact line
        if (grp.totalAliases === 0 && grp.cards.length === 0) {
          return (
            <div
              key={grp.rootDomain}
              className="rounded-lg border border-default bg-surface-low px-3.5 py-2.5 flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2 min-w-0 font-mono text-xs">
                <span className="w-2 h-2 rounded-full border border-fg-muted shrink-0" />
                <span className="font-semibold text-fg-primary truncate">
                  @{grp.rootDomain}
                </span>
                <span className="text-fg-muted">· no aliases yet</span>
              </div>
              <button
                type="button"
                onClick={() => onNewEmailInFolder(grp.rootDomain)}
                className="inline-flex items-center gap-1 rounded-md border border-default bg-surface-container hover:bg-surface-high px-2.5 py-1 text-xs font-semibold text-primary shrink-0 cursor-pointer"
              >
                <Plus size={12} weight="bold" />
                <span>New email</span>
              </button>
            </div>
          );
        }

        return (
          <section key={grp.rootDomain} className="space-y-2.5">
            {/* Domain Group Header */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-mono text-xs">
                <span className={`w-2 h-2 rounded-full shrink-0 ${rootAccent.dot}`} />
                <span className="font-semibold text-fg-primary">@{grp.rootDomain}</span>
                <span className="text-fg-muted">
                  · {grp.folderCount} {grp.folderCount === 1 ? 'folder' : 'folders'} · {grp.totalAliases} aliases
                </span>
              </div>
            </div>

            {/* Compact Folder Cards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
              {grp.cards.map((card) => {
                const accent = getDomainAccent(card.fullDomain);

                return (
                  <div
                    key={card.fullDomain}
                    role="button"
                    tabIndex={0}
                    onClick={() => onOpenFolder(card.fullDomain)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onOpenFolder(card.fullDomain);
                      }
                    }}
                    className={`rounded-lg border border-default border-l-2 ${accent.border} bg-surface-low hover:bg-surface-container p-3 flex flex-col justify-between gap-2.5 transition-colors cursor-pointer`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className={`w-2 h-2 rounded-full shrink-0 ${accent.dot}`} />
                          <span className="font-sans text-xs font-semibold text-fg-primary truncate">
                            {card.label}
                          </span>
                          <span
                            className={`rounded-sm border px-1 py-px font-mono text-[9px] font-medium shrink-0 ${accent.pill}`}
                          >
                            {card.isRoot ? 'Root' : 'Sub'}
                          </span>
                        </div>
                        <div className="font-mono text-[10px] text-fg-muted truncate mt-0.5">
                          @{card.fullDomain}
                        </div>
                      </div>
                      <FolderMiniSparkline values={card.sparkline} />
                    </div>

                    <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                      <span className="text-fg-primary font-semibold tabular-nums">
                        {card.aliasCount} {card.aliasCount === 1 ? 'alias' : 'aliases'}
                      </span>
                      <span className="text-fg-muted">
                        {card.dormantCount > 0 ? (
                          <span className="text-tertiary">{card.dormantCount} dormant</span>
                        ) : (
                          <span>{card.activeCount} active</span>
                        )}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-subtle">
                      <span className="font-mono text-[10px] text-fg-muted truncate">
                        {card.lastMailIso
                          ? `last ${formatRelativeMailTime(card.lastMailIso)}`
                          : 'no mail yet'}
                      </span>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onNewEmailInFolder(card.fullDomain);
                        }}
                        className="inline-flex items-center gap-1 rounded border border-default bg-surface-lowest hover:bg-surface-high px-2 py-0.5 text-[11px] font-semibold text-primary shrink-0 cursor-pointer"
                      >
                        <Plus size={10} weight="bold" />
                        <span>New email</span>
                      </button>
                    </div>
                  </div>
                );
              })}

              {/* Add Subdomain Card */}
              <button
                type="button"
                onClick={() => onAddSubdomain(grp.rootDomain)}
                className="rounded-lg border border-dashed border-default bg-surface-lowest/50 hover:bg-surface-container/70 hover:border-strong p-3 flex flex-col items-center justify-center gap-1 text-center min-h-[112px] transition-colors cursor-pointer"
              >
                <FolderPlus size={18} weight="duotone" className="text-secondary" />
                <span className="font-sans text-xs font-semibold text-fg-primary">
                  + Add subdomain
                </span>
                <span className="font-mono text-[10px] text-fg-muted">
                  *.{grp.rootDomain}
                </span>
              </button>
            </div>
          </section>
        );
      })}
    </div>
  );
};
