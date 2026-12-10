import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  ArrowsClockwise,
  CaretDown,
  CaretUp,
  Play,
  ShieldCheck,
  Warning,
} from '@phosphor-icons/react';
import type {
  PasswordCredential,
  PasswordStrengthInfo,
} from '../../types/passwords.types';
import { CredentialSiteIcon } from '../CredentialSiteIcon';

const COLLAPSED_GROUP_LIMIT = 3;

interface PasswordsAuditPanelProps {
  credentials: PasswordCredential[];
  strengthById: Map<string, PasswordStrengthInfo>;
  onRotate: (credential: PasswordCredential) => void;
  onStartGuidedFix: (orderedIds: string[]) => void;
  onRotateAllWeak: (weakIds: string[]) => void;
  onSelectRow: (credential: PasswordCredential) => void;
  onScrollStateChange?: (scrolled: boolean) => void;
}

export const PasswordsAuditPanel: React.FC<PasswordsAuditPanelProps> = ({
  credentials,
  strengthById,
  onRotate,
  onStartGuidedFix,
  onRotateAllWeak,
  onSelectRow,
  onScrollStateChange,
}) => {
  const [expandedGroups, setExpandedGroups] = useState<Set<number>>(
    () => new Set()
  );
  const [showBackToTop, setShowBackToTop] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const { reusedGroups, weakOnly, orderedActionableIds, weakIds } = useMemo(() => {
    const byPassword = new Map<string, PasswordCredential[]>();
    const weakUnique: PasswordCredential[] = [];

    for (const cred of credentials) {
      const info = strengthById.get(cred.id);
      if (info && info.reuseCount > 1 && cred.password) {
        const list = byPassword.get(cred.password) ?? [];
        list.push(cred);
        byPassword.set(cred.password, list);
      } else if (info?.level === 'weak') {
        weakUnique.push(cred);
      }
    }

    // Sort reused groups by group size descending (e.g., 16 shared sites first)
    const groups = Array.from(byPassword.values())
      .filter((g) => g.length > 1)
      .sort((a, b) => b.length - a.length);

    // Sort unique weak passwords by lowest entropy / shortest length first
    weakUnique.sort((a, b) => {
      const ea = strengthById.get(a.id)?.entropyBits ?? 0;
      const eb = strengthById.get(b.id)?.entropyBits ?? 0;
      if (ea !== eb) return ea - eb;
      return a.password.length - b.password.length;
    });

    const orderedIds = [
      ...groups.flatMap((g) => g.map((c) => c.id)),
      ...weakUnique.map((c) => c.id),
    ];

    const allWeakIds = credentials
      .filter((c) => strengthById.get(c.id)?.level === 'weak')
      .map((c) => c.id);

    return {
      reusedGroups: groups,
      weakOnly: weakUnique,
      orderedActionableIds: orderedIds,
      weakIds: allWeakIds,
    };
  }, [credentials, strengthById]);

  const toggleGroupExpanded = (groupIdx: number) => {
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(groupIdx)) next.delete(groupIdx);
      else next.add(groupIdx);
      return next;
    });
  };

  if (credentials.length === 0) {
    return (
      <div className="p-10 flex flex-col items-center justify-center text-center gap-2">
        <div className="w-10 h-10 rounded-md bg-on-primary border border-primary/30 flex items-center justify-center text-primary">
          <ShieldCheck size={20} weight="duotone" />
        </div>
        <p className="font-sans text-sm font-semibold text-fg-primary">
          100% Vault Health
        </p>
        <p className="text-xs text-fg-secondary max-w-sm">
          All stored credentials use unique, high-entropy passwords. No reused or weak passwords detected.
        </p>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 p-3 sm:p-4 flex flex-col gap-3 relative overflow-hidden">
      {/* Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2 rounded-md bg-on-tertiary/40 border border-tertiary/30 shrink-0">
        <span className="text-xs leading-snug text-tertiary min-w-0">
          Sorted by severity: shared passwords affecting multiple services appear first.
        </span>
        <div className="flex items-center gap-2 shrink-0">
          {weakIds.length > 0 && (
            <button
              type="button"
              onClick={() => onRotateAllWeak(weakIds)}
              className="inline-flex items-center gap-1.5 rounded-md border border-default bg-surface-container hover:bg-surface-high text-fg-primary px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer"
            >
              <ArrowsClockwise size={13} weight="bold" className="text-tertiary" />
              <span>Rotate all weak ({weakIds.length})</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onStartGuidedFix(orderedActionableIds)}
            className="inline-flex items-center gap-1.5 rounded-md bg-primary hover:bg-primary-container text-on-primary px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer"
          >
            <Play size={12} weight="fill" />
            <span>Fix Next</span>
          </button>
        </div>
      </div>

      {/* Grouped & Severity-Sorted List */}
      <div
        ref={scrollContainerRef}
        onScroll={(e) => {
          const top = e.currentTarget.scrollTop;
          setShowBackToTop(top > 200);
          onScrollStateChange?.(top > 24);
        }}
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain space-y-3 pr-0.5"
      >
        {reusedGroups.map((group, groupIdx) => {
          const isExpanded = expandedGroups.has(groupIdx);
          const visibleRows = isExpanded
            ? group
            : group.slice(0, COLLAPSED_GROUP_LIMIT);
          const hiddenCount = group.length - COLLAPSED_GROUP_LIMIT;
          const sharedStrength = strengthById.get(group[0].id);
          const sharedWeakReason =
            sharedStrength?.level === 'weak' ? sharedStrength.reason : null;

          return (
            <div
              key={`group-${groupIdx}-${group[0].id}`}
              className="rounded-md border border-default bg-surface-lowest overflow-hidden"
            >
              <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-2 bg-surface-container border-b border-default">
                <div className="flex items-center gap-2 min-w-0">
                  <Warning size={14} weight="fill" className="text-tertiary shrink-0" />
                  <div className="min-w-0 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <span className="font-sans text-xs font-semibold text-fg-primary">
                      {group.length} services share one password
                    </span>
                    {sharedWeakReason && (
                      <span className="font-mono text-[11px] text-error">
                        · {sharedWeakReason}
                      </span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onStartGuidedFix(group.map((c) => c.id))}
                  className="inline-flex items-center gap-1 rounded border border-default bg-surface-low hover:bg-surface-high px-2.5 py-1 text-xs font-medium text-fg-secondary hover:text-fg-primary shrink-0 cursor-pointer"
                >
                  <ArrowsClockwise size={12} weight="bold" />
                  <span>Fix group</span>
                </button>
              </div>

              <div className="divide-y divide-default">
                {visibleRows.map((cred) => (
                  <div
                    key={cred.id}
                    onClick={() => onSelectRow(cred)}
                    className="group/row flex flex-row items-center justify-between gap-2.5 px-3 sm:px-4 py-1.5 hover:bg-surface-container/40 cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <CredentialSiteIcon
                        siteName={cred.siteName}
                        websiteUrl={cred.websiteUrl}
                        size="xs"
                      />
                      <div className="min-w-0">
                        <div className="font-sans text-xs sm:text-sm font-medium text-fg-primary truncate leading-tight">
                          {cred.siteName}
                        </div>
                        <div className="font-mono text-xs text-fg-secondary truncate leading-tight">
                          {cred.username || 'No username'}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRotate(cred);
                      }}
                      aria-label={`Rotate password for ${cred.siteName}`}
                      className="opacity-0 group-hover/row:opacity-100 focus:opacity-100 transition-opacity inline-flex items-center justify-center gap-1.5 px-2.5 py-1 rounded-md border border-default bg-surface-container hover:bg-surface-high text-fg-primary text-xs font-medium cursor-pointer shrink-0"
                    >
                      <ArrowsClockwise size={13} weight="bold" />
                      <span className="hidden sm:inline">Rotate Password</span>
                    </button>
                  </div>
                ))}
              </div>

              {hiddenCount > 0 && (
                <button
                  type="button"
                  onClick={() => toggleGroupExpanded(groupIdx)}
                  className="w-full flex items-center justify-center gap-1.5 py-1.5 border-t border-default bg-surface-container/50 hover:bg-surface-container text-xs font-sans font-medium text-fg-secondary hover:text-fg-primary transition-colors cursor-pointer"
                >
                  {isExpanded ? (
                    <>
                      <CaretUp size={12} weight="bold" />
                      <span>Show less</span>
                    </>
                  ) : (
                    <>
                      <CaretDown size={12} weight="bold" />
                      <span>Show {hiddenCount} more</span>
                    </>
                  )}
                </button>
              )}
            </div>
          );
        })}

        {weakOnly.length > 0 && (
          <div className="rounded-md border border-default bg-surface-lowest overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-2 bg-surface-container border-b border-default">
              <span className="font-sans text-xs font-semibold text-fg-primary">
                Weak unique passwords ({weakOnly.length})
              </span>
              <span className="font-mono text-[11px] text-error">
                Lowest entropy first
              </span>
            </div>

            <div className="divide-y divide-default">
              {weakOnly.map((cred) => {
                const info = strengthById.get(cred.id);
                return (
                  <div
                    key={cred.id}
                    onClick={() => onSelectRow(cred)}
                    className="group/row flex flex-row items-center justify-between gap-2.5 px-3 sm:px-4 py-1.5 hover:bg-surface-container/40 cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <CredentialSiteIcon
                        siteName={cred.siteName}
                        websiteUrl={cred.websiteUrl}
                        size="xs"
                      />
                      <div className="min-w-0">
                        <div className="font-sans text-xs sm:text-sm font-medium text-fg-primary truncate leading-tight">
                          {cred.siteName}
                        </div>
                        <div className="font-mono text-xs text-error truncate leading-tight">
                          {info?.reason ?? 'Weak password'}
                          {cred.username ? ` · ${cred.username}` : ''}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRotate(cred);
                      }}
                      aria-label={`Rotate password for ${cred.siteName}`}
                      className="opacity-0 group-hover/row:opacity-100 focus:opacity-100 transition-opacity inline-flex items-center justify-center gap-1.5 px-2.5 py-1 rounded-md border border-default bg-surface-container hover:bg-surface-high text-fg-primary text-xs font-medium cursor-pointer shrink-0"
                    >
                      <ArrowsClockwise size={13} weight="bold" />
                      <span className="hidden sm:inline">Rotate Password</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {showBackToTop && (
        <button
          type="button"
          onClick={() =>
            scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
          }
          aria-label="Back to top"
          className="absolute bottom-5 right-6 z-20 inline-flex items-center gap-1 rounded-full border border-default bg-surface-low hover:bg-surface-container px-2.5 py-1 text-xs font-semibold text-fg-primary shadow-card cursor-pointer"
        >
          <ArrowUp size={12} weight="bold" />
          <span>Top</span>
        </button>
      )}
    </div>
  );
};
