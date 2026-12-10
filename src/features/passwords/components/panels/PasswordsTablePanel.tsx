import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowUp,
  ArrowsClockwise,
  CaretDown,
  CaretUp,
  Check,
  Copy,
  DotsThreeVertical,
  EnvelopeSimple,
  Eye,
  EyeSlash,
  Globe,
  Key,
  PencilSimple,
  Star,
  Tag,
  Trash,
} from '@phosphor-icons/react';
import { CustomCheckbox } from '../../../../shared/components/forms';
import { PaginationBar } from '../../../../shared/components/pagination';
import { twoFactorService } from '../../../two-factor/services/two-factor.service';
import type { TwoFactorTokenItem } from '../../../two-factor/types/two-factor.types';
import type {
  PasswordCredential,
  PasswordSortField,
  PasswordStrengthInfo,
  SortDirection,
} from '../../types/passwords.types';
import {
  extractHostname,
  formatRelativeTime,
  formatUpdatedDate,
  normalizeDomainForCompare,
} from '../../utils/password-strength.utils';
import { CredentialSiteIcon } from '../CredentialSiteIcon';

const JUMP_LETTERS = [
  '#', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M',
  'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z',
];

interface PasswordsTablePanelProps {
  credentials: PasswordCredential[];
  totalFiltered: number;
  currentPage: number;
  pageSize: number;
  pageSizeOptions: number[];
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  sortField: PasswordSortField;
  sortDirection: SortDirection;
  onSortChange: (field: PasswordSortField) => void;
  availableLetters: Set<string>;
  onJumpToLetter: (letter: string) => void;
  scrollToRowId: string | null;
  onClearScrollToRow: () => void;
  onScrollStateChange: (scrolled: boolean) => void;
  selectedIds: Set<string>;
  onToggleSelect: (id: string) => void;
  onToggleSelectAll: () => void;
  onClearSelection: () => void;
  onBulkRotate: () => void;
  onBulkDelete: () => void;
  onBulkFavorite: () => void;
  onBulkTag: () => void;
  strengthById: Map<string, PasswordStrengthInfo>;
  tokenById: Map<string, TwoFactorTokenItem>;
  mailAliasSet: Set<string>;
  nowMs: number;
  showUpdatedColumn: boolean;
  isLoading: boolean;
  hasSearchQuery: boolean;
  onSelectRow: (credential: PasswordCredential) => void;
  onEdit: (credential: PasswordCredential) => void;
  onDelete: (credential: PasswordCredential) => void;
  onToggleFavorite: (credential: PasswordCredential) => void;
  onOpenCreate: () => void;
  onCopyPassword: (password: string, siteName: string) => void;
  onCopyText: (text: string, label: string) => void;
}

const STRENGTH_BADGE_CLASSES = {
  strong: 'bg-on-primary text-primary border-primary/30',
  reused: 'bg-on-tertiary text-tertiary border-tertiary/30',
  weak: 'bg-error-container/70 text-error border-error/30',
} as const;

export const PasswordsTablePanel: React.FC<PasswordsTablePanelProps> = ({
  credentials,
  totalFiltered,
  currentPage,
  pageSize,
  pageSizeOptions,
  onPageChange,
  onPageSizeChange,
  sortField,
  sortDirection,
  onSortChange,
  availableLetters,
  onJumpToLetter,
  scrollToRowId,
  onClearScrollToRow,
  onScrollStateChange,
  selectedIds,
  onToggleSelect,
  onToggleSelectAll,
  onClearSelection,
  onBulkRotate,
  onBulkDelete,
  onBulkFavorite,
  onBulkTag,
  strengthById,
  tokenById,
  mailAliasSet,
  nowMs,
  showUpdatedColumn,
  isLoading,
  hasSearchQuery,
  onSelectRow,
  onEdit,
  onDelete,
  onToggleFavorite,
  onOpenCreate,
  onCopyPassword,
  onCopyText,
}) => {
  const [revealedIds, setRevealedIds] = useState<Set<string>>(() => new Set());
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [openMenu, setOpenMenu] = useState<{
    cred: PasswordCredential;
    top: number;
    right: number;
  } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openMenu) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    const handleScroll = () => setOpenMenu(null);
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [openMenu]);

  // Reset scroll to top on page change (unless jumping to a specific row)
  useEffect(() => {
    if (scrollToRowId) return;
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
    setShowBackToTop(false);
    onScrollStateChange(false);
  }, [currentPage, pageSize, scrollToRowId, onScrollStateChange]);

  // Smooth scroll to target row when jumping via A-Z rail
  useEffect(() => {
    if (!scrollToRowId || !scrollContainerRef.current) return;
    const targetEl = scrollContainerRef.current.querySelector(
      `[data-cred-id="${scrollToRowId}"]`
    );
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      onClearScrollToRow();
    }
  }, [scrollToRowId, credentials, onClearScrollToRow]);

  const handleTableScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const top = e.currentTarget.scrollTop;
    setShowBackToTop(top > 200);
    onScrollStateChange(top > 24);
  };

  const handleBackToTop = () => {
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const markCopied = (key: string) => {
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((curr) => (curr === key ? null : curr));
    }, 1500);
  };

  const allPageSelected =
    credentials.length > 0 &&
    credentials.every((c) => selectedIds.has(c.id));

  const renderSortIcon = (field: PasswordSortField) => {
    if (sortField !== field) return null;
    return sortDirection === 'asc' ? (
      <CaretUp size={11} weight="bold" className="text-primary shrink-0" />
    ) : (
      <CaretDown size={11} weight="bold" className="text-primary shrink-0" />
    );
  };

  if (isLoading && credentials.length === 0) {
    return (
      <div className="p-8 text-center font-mono text-xs text-fg-muted">
        Loading encrypted credentials...
      </div>
    );
  }

  if (totalFiltered === 0) {
    return (
      <div className="p-10 flex flex-col items-center justify-center text-center gap-2">
        <div className="w-10 h-10 rounded-md bg-surface-container border border-default flex items-center justify-center text-fg-muted">
          <Globe size={20} weight="duotone" />
        </div>
        <p className="font-sans text-sm font-semibold text-fg-primary">
          {hasSearchQuery ? 'No matching credentials' : 'Your password vault is empty'}
        </p>
        <p className="text-xs text-fg-secondary max-w-sm">
          {hasSearchQuery
            ? 'Try adjusting your search query by site name, username, or alias.'
            : 'Add your first credential or import logins from Chrome, Google, 1Password, or Bitwarden.'}
        </p>
        {!hasSearchQuery && (
          <button
            type="button"
            onClick={onOpenCreate}
            className="mt-2 inline-flex items-center gap-1.5 rounded-md bg-primary hover:bg-primary-container text-on-primary px-3 py-1.5 text-xs font-semibold cursor-pointer"
          >
            New Credential
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col justify-between overflow-hidden">
      {/* Desktop Table + A-Z Jump Rail */}
      <div className="hidden md:flex flex-1 min-h-0 overflow-hidden relative">
        <div
          ref={scrollContainerRef}
          onScroll={handleTableScroll}
          className="flex-1 min-h-0 overflow-y-auto overflow-x-auto overscroll-contain"
        >
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-surface-lowest shadow-[0_1px_0_0_var(--border-default)]">
              <tr>
                <th className="w-9 pl-3 pr-1 py-2">
                  <CustomCheckbox
                    checked={allPageSelected}
                    onChange={onToggleSelectAll}
                    aria-label="Select all on page"
                  />
                </th>
                <th className="px-3 py-2 font-sans text-xs font-semibold text-fg-secondary">
                  <button
                    type="button"
                    onClick={() => onSortChange('siteName')}
                    className="inline-flex items-center gap-1 hover:text-fg-primary cursor-pointer"
                  >
                    <span>Service</span>
                    {renderSortIcon('siteName')}
                  </button>
                </th>
                <th className="px-3 py-2 font-sans text-xs font-semibold text-fg-secondary">
                  <button
                    type="button"
                    onClick={() => onSortChange('username')}
                    className="inline-flex items-center gap-1 hover:text-fg-primary cursor-pointer"
                  >
                    <span>Username · Sync</span>
                    {renderSortIcon('username')}
                  </button>
                </th>
                <th className="px-3 py-2 font-sans text-xs font-semibold text-fg-secondary">
                  Password
                </th>
                <th className="px-3 py-2 font-sans text-xs font-semibold text-fg-secondary whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => onSortChange('health')}
                    className="inline-flex items-center gap-1 hover:text-fg-primary cursor-pointer"
                  >
                    <span>Health</span>
                    {renderSortIcon('health')}
                  </button>
                </th>
                {showUpdatedColumn && (
                  <th className="px-3 py-2 font-sans text-xs font-semibold text-fg-secondary whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onSortChange('updatedAt')}
                      className="inline-flex items-center gap-1 hover:text-fg-primary cursor-pointer"
                    >
                      <span>Updated</span>
                      {renderSortIcon('updatedAt')}
                    </button>
                  </th>
                )}
                <th className="px-3 py-2 font-sans text-xs font-semibold text-fg-secondary text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-default">
              {credentials.map((cred) => {
                const isRevealed = revealedIds.has(cred.id);
                const isSelected = selectedIds.has(cred.id);
                const strength = strengthById.get(cred.id);
                const linkedToken = cred.linkedTwoFactorId
                  ? tokenById.get(cred.linkedTwoFactorId)
                  : undefined;
                const liveTotp = linkedToken
                  ? twoFactorService.generateLiveCode(linkedToken, nowMs)
                  : null;
                const isMailAlias = Boolean(
                  cred.username && mailAliasSet.has(cred.username.trim().toLowerCase())
                );
                const host = extractHostname(cred.websiteUrl);
                const showDomainSubtitle =
                  Boolean(host) &&
                  normalizeDomainForCompare(host) !==
                    normalizeDomainForCompare(cred.siteName);

                return (
                  <tr
                    key={cred.id}
                    data-pwd-row
                    data-cred-id={cred.id}
                    onClick={() => onSelectRow(cred)}
                    className={`group h-[44px] transition-colors duration-100 cursor-pointer ${
                      isSelected
                        ? 'bg-surface-container/80'
                        : 'hover:bg-surface-container/50'
                    }`}
                  >
                    <td
                      className="w-9 pl-3 pr-1 py-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <CustomCheckbox
                        checked={isSelected}
                        onChange={() => onToggleSelect(cred.id)}
                      />
                    </td>

                    <td className="px-3 py-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <CredentialSiteIcon
                          siteName={cred.siteName}
                          websiteUrl={cred.websiteUrl}
                          size="xs"
                        />
                        <div className="flex flex-col min-w-0">
                          <span className="font-sans text-xs font-semibold text-fg-primary truncate leading-tight">
                            {cred.siteName}
                          </span>
                          {showDomainSubtitle && (
                            <span className="font-mono text-[11px] text-fg-secondary/85 truncate leading-tight">
                              {host}
                            </span>
                          )}
                        </div>
                      </div>
                    </td>

                    <td className="px-3 py-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {cred.username ? (
                          <div className="inline-flex items-center gap-1 min-w-0 max-w-[200px]">
                            <span className="font-mono text-xs text-fg-primary truncate">
                              {cred.username}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onCopyText(cred.username, 'Username copied');
                                markCopied(`user-${cred.id}`);
                              }}
                              aria-label={`Copy username for ${cred.siteName}`}
                              className="opacity-0 group-hover:opacity-100 focus:opacity-100 text-fg-muted hover:text-fg-primary shrink-0 cursor-pointer transition-opacity"
                            >
                              {copiedKey === `user-${cred.id}` ? (
                                <Check size={12} weight="bold" className="text-primary" />
                              ) : (
                                <Copy size={12} />
                              )}
                            </button>
                          </div>
                        ) : (
                          <span className="font-mono text-xs text-fg-muted">—</span>
                        )}

                        {isMailAlias && (
                          <span
                            title="Synced with OneVault Mail Alias"
                            className="inline-flex items-center gap-1 rounded-sm bg-surface-container border border-default text-fg-secondary px-1.5 py-0.5 font-mono text-[10px] font-semibold shrink-0"
                          >
                            <EnvelopeSimple size={10} weight="duotone" className="text-tertiary" />
                            <span>Alias</span>
                          </span>
                        )}

                        {liveTotp && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onCopyText(liveTotp.rawCode, '2FA code copied');
                              markCopied(`totp-${cred.id}`);
                            }}
                            title={`Copy 2FA code (${liveTotp.remainingSeconds}s)`}
                            className="inline-flex items-center gap-1 rounded-sm bg-on-secondary border border-secondary/30 text-secondary px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums cursor-pointer hover:opacity-90 shrink-0"
                          >
                            {copiedKey === `totp-${cred.id}` ? (
                              <Check size={10} weight="bold" />
                            ) : (
                              <Key size={10} weight="duotone" />
                            )}
                            <span>{liveTotp.formattedCode}</span>
                          </button>
                        )}
                      </div>
                    </td>

                    <td
                      className="px-3 py-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex w-[132px] h-7 items-center gap-1 px-2 py-0.5 rounded bg-surface-lowest border border-default">
                        <span className="flex-1 min-w-0 font-mono text-xs text-fg-primary tracking-wider truncate">
                          {isRevealed ? cred.password : '••••••••'}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleReveal(cred.id)}
                          aria-label={isRevealed ? 'Hide password' : 'Reveal password'}
                          className="shrink-0 text-fg-muted hover:text-fg-primary cursor-pointer"
                        >
                          {isRevealed ? <EyeSlash size={13} /> : <Eye size={13} />}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onCopyPassword(cred.password, cred.siteName);
                            markCopied(`pass-${cred.id}`);
                          }}
                          aria-label={`Copy password for ${cred.siteName}`}
                          className="shrink-0 text-fg-muted hover:text-primary cursor-pointer"
                        >
                          {copiedKey === `pass-${cred.id}` ? (
                            <Check size={13} weight="bold" className="text-primary" />
                          ) : (
                            <Copy size={13} />
                          )}
                        </button>
                      </div>
                    </td>

                    <td className="px-3 py-1 whitespace-nowrap">
                      {strength && (
                        <div className="relative inline-block group/badge">
                          <span
                            title={strength.reason}
                            className={`inline-block rounded-sm border px-1.5 py-0.5 font-mono text-[11px] font-semibold ${
                              STRENGTH_BADGE_CLASSES[strength.level]
                            }`}
                          >
                            {strength.label}
                          </span>
                          <div
                            role="tooltip"
                            className="pointer-events-none opacity-0 group-hover/badge:opacity-100 transition-opacity duration-100 absolute left-0 bottom-full mb-1.5 z-20 whitespace-nowrap rounded-md bg-surface-lowest border border-default px-2 py-1 font-mono text-[11px] text-fg-primary shadow-card"
                          >
                            {strength.reason}
                          </div>
                        </div>
                      )}
                    </td>

                    {showUpdatedColumn && (
                      <td className="px-3 py-1 whitespace-nowrap">
                        <span
                          title={formatUpdatedDate(cred.updatedAt)}
                          className="font-mono text-xs text-fg-secondary tabular-nums"
                        >
                          {formatRelativeTime(cred.updatedAt, nowMs)}
                        </span>
                      </td>
                    )}

                    <td
                      className="px-3 py-1 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center text-fg-muted">
                        <button
                          type="button"
                          onClick={() => onToggleFavorite(cred)}
                          aria-label={
                            cred.isFavorite
                              ? `Remove ${cred.siteName} from favorites`
                              : `Add ${cred.siteName} to favorites`
                          }
                          className={`p-1 rounded hover:bg-surface-high transition-all cursor-pointer ${
                            cred.isFavorite
                              ? 'opacity-100 text-tertiary'
                              : 'opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-fg-primary'
                          }`}
                        >
                          <Star
                            size={14}
                            weight={cred.isFavorite ? 'fill' : 'regular'}
                          />
                        </button>

                        <button
                          type="button"
                          onClick={() => onEdit(cred)}
                          aria-label={`Edit ${cred.siteName}`}
                          className="p-1 rounded hover:bg-surface-high hover:text-fg-primary opacity-0 group-hover:opacity-100 focus:opacity-100 transition-all cursor-pointer"
                        >
                          <PencilSimple size={14} />
                        </button>

                        <span className="ml-2 pl-2 border-l border-subtle opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                          <button
                            type="button"
                            onClick={() => onDelete(cred)}
                            aria-label={`Delete ${cred.siteName}`}
                            className="p-1 rounded hover:bg-error-container/40 hover:text-error transition-colors cursor-pointer"
                          >
                            <Trash size={14} />
                          </button>
                        </span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* A-Z Quick Jump Rail (when sorted by Service Name) */}
        {sortField === 'siteName' && (
          <nav
            aria-label="Jump to service letter"
            className="w-6 shrink-0 border-l border-default bg-surface-lowest flex flex-col items-center justify-center py-1 select-none overflow-y-auto no-scrollbar"
          >
            {JUMP_LETTERS.map((letter) => {
              const hasEntries = availableLetters.has(letter);
              return (
                <button
                  key={letter}
                  type="button"
                  disabled={!hasEntries}
                  onClick={() => onJumpToLetter(letter)}
                  title={hasEntries ? `Jump to ${letter}` : undefined}
                  className={`w-5 h-4 flex items-center justify-center rounded font-mono text-[10px] leading-none transition-colors ${
                    hasEntries
                      ? 'text-fg-secondary hover:text-primary hover:bg-surface-container font-semibold cursor-pointer'
                      : 'text-fg-muted opacity-25 cursor-default'
                  }`}
                >
                  {letter}
                </button>
              );
            })}
          </nav>
        )}

        {/* Back to Top Button */}
        {showBackToTop && (
          <button
            type="button"
            onClick={handleBackToTop}
            aria-label="Back to top"
            className={`absolute bottom-3 z-20 inline-flex items-center gap-1 rounded-full border border-default bg-surface-low hover:bg-surface-container px-2.5 py-1 text-xs font-semibold text-fg-primary shadow-card cursor-pointer ${
              sortField === 'siteName' ? 'right-9' : 'right-4'
            }`}
          >
            <ArrowUp size={12} weight="bold" />
            <span>Top</span>
          </button>
        )}
      </div>

      {/* Mobile Cards */}
      <div
        onScroll={(e) => {
          const top = e.currentTarget.scrollTop;
          onScrollStateChange(top > 24);
        }}
        className="md:hidden divide-y divide-default flex-1 min-h-0 overflow-y-auto overscroll-contain"
      >
        {credentials.map((cred) => {
          const isRevealed = revealedIds.has(cred.id);
          const strength = strengthById.get(cred.id);
          const linkedToken = cred.linkedTwoFactorId
            ? tokenById.get(cred.linkedTwoFactorId)
            : undefined;
          const liveTotp = linkedToken
            ? twoFactorService.generateLiveCode(linkedToken, nowMs)
            : null;
          const host = extractHostname(cred.websiteUrl);

          return (
            <div
              key={cred.id}
              data-pwd-row
              onClick={() => onSelectRow(cred)}
              className="px-3 py-2 flex items-center justify-between gap-2 cursor-pointer"
            >
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <CredentialSiteIcon
                  siteName={cred.siteName}
                  websiteUrl={cred.websiteUrl}
                  size="sm"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-sans text-xs font-semibold text-fg-primary truncate">
                      {cred.siteName}
                    </span>
                    {strength && (
                      <span
                        className={`rounded-sm border px-1 py-0 font-mono text-[10px] font-semibold shrink-0 ${
                          STRENGTH_BADGE_CLASSES[strength.level]
                        }`}
                      >
                        {strength.label}
                      </span>
                    )}
                    {liveTotp && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onCopyText(liveTotp.rawCode, '2FA code copied');
                          markCopied(`mtotp-${cred.id}`);
                        }}
                        className="rounded-sm bg-on-secondary border border-secondary/30 text-secondary px-1 py-0 font-mono text-[10px] font-semibold tabular-nums shrink-0"
                      >
                        {liveTotp.formattedCode}
                      </button>
                    )}
                  </div>
                  <div className="font-mono text-xs text-fg-secondary truncate">
                    {cred.username || host || 'No username'}
                  </div>
                </div>
              </div>

              <div
                className="flex items-center gap-1.5 shrink-0"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex w-[124px] items-center gap-1 px-2 py-1 rounded bg-surface-lowest border border-default">
                  <span className="flex-1 min-w-0 font-mono text-xs text-fg-primary truncate">
                    {isRevealed ? cred.password : '••••••••'}
                  </span>
                  <button
                    type="button"
                    onClick={() => toggleReveal(cred.id)}
                    aria-label={isRevealed ? 'Hide password' : 'Reveal password'}
                    className="shrink-0 text-fg-muted hover:text-fg-primary"
                  >
                    {isRevealed ? <EyeSlash size={13} /> : <Eye size={13} />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onCopyPassword(cred.password, cred.siteName);
                      markCopied(`mpass-${cred.id}`);
                    }}
                    aria-label={`Copy password for ${cred.siteName}`}
                    className="shrink-0 text-fg-muted hover:text-primary"
                  >
                    {copiedKey === `mpass-${cred.id}` ? (
                      <Check size={13} weight="bold" className="text-primary" />
                    ) : (
                      <Copy size={13} />
                    )}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    setOpenMenu((prev) =>
                      prev?.cred.id === cred.id
                        ? null
                        : {
                            cred,
                            top: Math.min(rect.bottom + 4, window.innerHeight - 130),
                            right: Math.max(12, window.innerWidth - rect.right),
                          }
                    );
                  }}
                  aria-label={`More actions for ${cred.siteName}`}
                  aria-expanded={openMenu?.cred.id === cred.id}
                  className="inline-flex items-center justify-center w-7 h-7 rounded-md border border-transparent hover:border-default hover:bg-surface-container text-fg-secondary hover:text-fg-primary cursor-pointer"
                >
                  <DotsThreeVertical size={16} weight="bold" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Sticky Bottom Bulk Action Bar */}
      {selectedIds.size > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-2 border-t border-default bg-surface-container shrink-0">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-semibold text-primary tabular-nums">
              {selectedIds.size} selected
            </span>
            <button
              type="button"
              onClick={onClearSelection}
              className="text-xs text-fg-secondary hover:text-fg-primary underline cursor-pointer"
            >
              Clear
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onBulkRotate}
              className="inline-flex items-center gap-1 rounded border border-default bg-surface-low hover:bg-surface-high px-2.5 py-1 text-xs font-medium text-fg-primary cursor-pointer"
            >
              <ArrowsClockwise size={12} weight="bold" className="text-primary" />
              <span>Rotate</span>
            </button>
            <button
              type="button"
              onClick={onBulkFavorite}
              className="inline-flex items-center gap-1 rounded border border-default bg-surface-low hover:bg-surface-high px-2.5 py-1 text-xs font-medium text-fg-primary cursor-pointer"
            >
              <Star size={12} weight="bold" className="text-tertiary" />
              <span>Favorite</span>
            </button>
            <button
              type="button"
              onClick={onBulkTag}
              className="inline-flex items-center gap-1 rounded border border-default bg-surface-low hover:bg-surface-high px-2.5 py-1 text-xs font-medium text-fg-primary cursor-pointer"
            >
              <Tag size={12} weight="bold" className="text-secondary" />
              <span>Tag</span>
            </button>
            <button
              type="button"
              onClick={onBulkDelete}
              className="inline-flex items-center gap-1 rounded border border-error/30 bg-error-container/30 hover:bg-error-container/60 px-2.5 py-1 text-xs font-medium text-error cursor-pointer"
            >
              <Trash size={12} weight="bold" />
              <span>Delete</span>
            </button>
          </div>
        </div>
      )}

      <PaginationBar
        currentPage={currentPage}
        totalItems={totalFiltered}
        pageSize={pageSize}
        pageSizeOptions={pageSizeOptions}
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
        itemLabel="logins"
      />

      {openMenu &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={{
              position: 'fixed',
              top: openMenu.top,
              right: openMenu.right,
            }}
            className="ov-dropdown-menu z-[10000] w-44 rounded-lg bg-surface-low border border-default p-1 shadow-card"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onToggleFavorite(openMenu.cred);
                setOpenMenu(null);
              }}
              className="flex w-full items-center gap-2 rounded-sm px-2.5 py-1.5 text-xs font-medium text-fg-secondary hover:bg-surface-container hover:text-fg-primary cursor-pointer"
            >
              <Star
                size={14}
                weight={openMenu.cred.isFavorite ? 'fill' : 'regular'}
                className={openMenu.cred.isFavorite ? 'text-tertiary' : ''}
              />
              <span>
                {openMenu.cred.isFavorite ? 'Remove Favorite' : 'Add to Favorites'}
              </span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onEdit(openMenu.cred);
                setOpenMenu(null);
              }}
              className="flex w-full items-center gap-2 rounded-sm px-2.5 py-1.5 text-xs font-medium text-fg-secondary hover:bg-surface-container hover:text-fg-primary cursor-pointer"
            >
              <PencilSimple size={14} />
              <span>Edit Credential</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onDelete(openMenu.cred);
                setOpenMenu(null);
              }}
              className="flex w-full items-center gap-2 rounded-sm px-2.5 py-1.5 text-xs font-medium text-error hover:bg-error-container/40 cursor-pointer"
            >
              <Trash size={14} />
              <span>Delete</span>
            </button>
          </div>,
          document.body
        )}
    </div>
  );
};
