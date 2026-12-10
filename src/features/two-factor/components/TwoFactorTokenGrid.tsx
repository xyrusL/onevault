import React, { useEffect, useMemo, useState } from 'react';
import { ListBullets, Plus, SquaresFour } from '@phosphor-icons/react';
import { PaginationBar } from '../../../shared/components/pagination';
import type { PasswordCredential } from '../../passwords/types/passwords.types';
import { twoFactorService } from '../services/two-factor.service';
import type {
  TwoFactorFilterTab,
  TwoFactorTokenItem,
  TwoFactorTokenMeta,
  TwoFactorViewMode,
} from '../types/two-factor.types';
import { TwoFactorCard } from './TwoFactorCard';
import { TwoFactorCompactRow } from './TwoFactorCompactRow';

interface TwoFactorTokenGridProps {
  tokens: TwoFactorTokenItem[];
  metaMap: Record<string, TwoFactorTokenMeta>;
  linkedCredentialByTokenId: Map<string, PasswordCredential>;
  nowMs: number;
  isLoading: boolean;
  filterTab: TwoFactorFilterTab;
  onFilterTabChange: (tab: TwoFactorFilterTab) => void;
  searchQuery: string;
  viewMode: TwoFactorViewMode;
  onViewModeChange: (mode: TwoFactorViewMode) => void;
  hideCodesUntilClicked: boolean;
  onSelectToken: (token: TwoFactorTokenItem) => void;
  onCopyCode: (token: TwoFactorTokenItem, rawCode: string) => void;
  onTogglePin: (tokenId: string) => void;
  onOpenLinkModal: (token: TwoFactorTokenItem) => void;
  onRequestRemove: (token: TwoFactorTokenItem) => void;
  onAddClick: () => void;
}

const PAGE_SIZE = 24;

export const TwoFactorTokenGrid: React.FC<TwoFactorTokenGridProps> = ({
  tokens,
  metaMap,
  linkedCredentialByTokenId,
  nowMs,
  isLoading,
  filterTab,
  onFilterTabChange,
  searchQuery,
  viewMode,
  onViewModeChange,
  hideCodesUntilClicked,
  onSelectToken,
  onCopyCode,
  onTogglePin,
  onOpenLinkModal,
  onRequestRemove,
  onAddClick,
}) => {
  const [currentPage, setCurrentPage] = useState(1);

  const pinnedCount = useMemo(
    () => tokens.filter((t) => Boolean(metaMap[t.id]?.pinned)).length,
    [tokens, metaMap]
  );

  const unlinkedCount = useMemo(
    () => tokens.filter((t) => !linkedCredentialByTokenId.has(t.id)).length,
    [tokens, linkedCredentialByTokenId]
  );

  const filteredAndSorted = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = tokens.filter((token) => {
      const meta = metaMap[token.id] ?? {};
      const effective = twoFactorService.resolveEffectiveToken(token, meta);
      const isPinned = Boolean(meta.pinned);
      const isLinked = linkedCredentialByTokenId.has(token.id);

      if (filterTab === 'pinned' && !isPinned) return false;
      if (filterTab === 'unlinked' && isLinked) return false;

      if (q) {
        const linked = linkedCredentialByTokenId.get(token.id);
        const haystack = [
          effective.issuer,
          effective.label,
          linked?.siteName || '',
          linked?.username || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });

    return filtered.sort((a, b) => {
      const metaA = metaMap[a.id] ?? {};
      const metaB = metaMap[b.id] ?? {};
      const pinDiff = Number(Boolean(metaB.pinned)) - Number(Boolean(metaA.pinned));
      if (pinDiff !== 0) return pinDiff;

      const usedA = metaA.lastUsedAt ? Date.parse(metaA.lastUsedAt) : 0;
      const usedB = metaB.lastUsedAt ? Date.parse(metaB.lastUsedAt) : 0;
      if (usedA !== usedB) return usedB - usedA;

      const createdA = a.createdAt ? Date.parse(a.createdAt) : 0;
      const createdB = b.createdAt ? Date.parse(b.createdAt) : 0;
      return createdB - createdA;
    });
  }, [tokens, metaMap, linkedCredentialByTokenId, filterTab, searchQuery]);

  const showPagination = filteredAndSorted.length > PAGE_SIZE;
  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);

  useEffect(() => {
    setCurrentPage(1);
  }, [filterTab, searchQuery]);

  const visibleTokens = showPagination
    ? filteredAndSorted.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)
    : filteredAndSorted;

  const showViewToggle = tokens.length > 12;
  const effectiveViewMode: TwoFactorViewMode = showViewToggle ? viewMode : 'grid';

  const filterPills: Array<{ id: TwoFactorFilterTab; label: string; count?: number }> = [
    { id: 'all', label: 'All', count: tokens.length },
    { id: 'pinned', label: 'Pinned', count: pinnedCount },
    { id: 'unlinked', label: 'Unlinked', count: unlinkedCount },
  ];

  return (
    <div className="flex-1 flex flex-col gap-3">
      {/* Filter Pills + Optional View Mode Toggle */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="inline-flex items-center gap-1 rounded-lg border border-default bg-surface-low p-0.5">
          {filterPills.map((pill) => {
            const active = filterTab === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => onFilterTabChange(pill.id)}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-surface-container text-fg-primary shadow-xs'
                    : 'text-fg-secondary hover:text-fg-primary'
                }`}
              >
                <span>{pill.label}</span>
                {typeof pill.count === 'number' && (
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      pill.id === 'unlinked' && pill.count > 0
                        ? 'text-amber-600 dark:text-amber-400 font-semibold'
                        : 'text-fg-muted'
                    }`}
                  >
                    ({pill.count})
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {showViewToggle && (
          <div className="inline-flex items-center rounded-md border border-default bg-surface-low p-0.5">
            <button
              type="button"
              onClick={() => onViewModeChange('grid')}
              aria-label="Card grid view"
              title="Card grid view"
              className={`inline-flex h-6 w-7 items-center justify-center rounded transition-colors cursor-pointer ${
                effectiveViewMode === 'grid'
                  ? 'bg-surface-container text-fg-primary'
                  : 'text-fg-muted hover:text-fg-primary'
              }`}
            >
              <SquaresFour size={14} weight="duotone" />
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange('list')}
              aria-label="Compact list view"
              title="Compact list view"
              className={`inline-flex h-6 w-7 items-center justify-center rounded transition-colors cursor-pointer ${
                effectiveViewMode === 'list'
                  ? 'bg-surface-container text-fg-primary'
                  : 'text-fg-muted hover:text-fg-primary'
              }`}
            >
              <ListBullets size={14} weight="bold" />
            </button>
          </div>
        )}
      </div>

      {/* Loading skeleton or Cards/List */}
      {isLoading && tokens.length === 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="min-h-[172px] rounded-xl border border-default bg-surface-low p-3.5 animate-pulse flex flex-col justify-between"
            >
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-surface-high" />
                <div className="space-y-1.5 flex-1">
                  <div className="h-3.5 w-24 rounded bg-surface-high" />
                  <div className="h-3 w-32 rounded bg-surface-container" />
                </div>
              </div>
              <div className="h-7 w-28 rounded bg-surface-high" />
              <div className="h-3 w-full rounded bg-surface-container" />
            </div>
          ))}
        </div>
      ) : effectiveViewMode === 'list' ? (
        <div className="rounded-xl border border-default bg-surface-low overflow-hidden divide-y divide-default">
          {visibleTokens.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-fg-muted">
              No authenticators match the current filter.
            </div>
          ) : (
            visibleTokens.map((token) => (
              <TwoFactorCompactRow
                key={token.id}
                token={token}
                meta={metaMap[token.id] ?? {}}
                linkedCredential={linkedCredentialByTokenId.get(token.id)}
                nowMs={nowMs}
                hideCodesUntilClicked={hideCodesUntilClicked}
                onSelect={onSelectToken}
                onCopyCode={onCopyCode}
                onTogglePin={onTogglePin}
                onOpenLinkModal={onOpenLinkModal}
              />
            ))
          )}
          <button
            type="button"
            onClick={onAddClick}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 text-xs font-medium text-fg-secondary hover:text-fg-primary hover:bg-surface-container/50 transition-colors cursor-pointer"
          >
            <Plus size={14} weight="bold" />
            <span>Add authenticator</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {visibleTokens.map((token) => (
            <TwoFactorCard
              key={token.id}
              token={token}
              meta={metaMap[token.id] ?? {}}
              linkedCredential={linkedCredentialByTokenId.get(token.id)}
              nowMs={nowMs}
              hideCodesUntilClicked={hideCodesUntilClicked}
              onSelect={onSelectToken}
              onCopyCode={onCopyCode}
              onTogglePin={onTogglePin}
              onOpenLinkModal={onOpenLinkModal}
              onRequestRemove={onRequestRemove}
            />
          ))}

          {/* Always-last dashed Add Authenticator card */}
          <button
            type="button"
            onClick={onAddClick}
            className="group min-h-[172px] rounded-xl border border-dashed border-default hover:border-strong bg-surface-low/40 hover:bg-surface-container/50 transition-all duration-150 p-4 flex flex-col items-center justify-center text-center gap-2 cursor-pointer"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-default bg-surface-low text-fg-secondary group-hover:text-primary group-hover:border-primary/40 transition-colors">
              <Plus size={18} weight="bold" />
            </div>
            <div>
              <div className="text-xs font-semibold text-fg-primary">
                + Add authenticator
              </div>
              <div className="mt-0.5 text-[11px] text-fg-muted">
                Drop QR · Paste · Enter key
              </div>
            </div>
          </button>
        </div>
      )}

      {showPagination && (
        <PaginationBar
          currentPage={safePage}
          totalItems={filteredAndSorted.length}
          pageSize={PAGE_SIZE}
          onPageChange={setCurrentPage}
          itemLabel="authenticators"
        />
      )}
    </div>
  );
};
