import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Copy,
  DotsThreeVertical,
  Eye,
  EyeSlash,
  Globe,
  PencilSimple,
  Star,
  Trash,
} from '@phosphor-icons/react';
import { PaginationBar } from '../../../../shared/components/pagination';
import { twoFactorService } from '../../../two-factor/services/two-factor.service';
import type { TwoFactorTokenItem } from '../../../two-factor/types/two-factor.types';
import type {
  PasswordCredential,
  PasswordStrengthInfo,
} from '../../types/passwords.types';
import {
  extractHostname,
  formatUpdatedDate,
} from '../../utils/password-strength.utils';
import { CredentialSiteIcon } from '../CredentialSiteIcon';

interface PasswordsTablePanelProps {
  credentials: PasswordCredential[];
  totalFiltered: number;
  currentPage: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  strengthById: Map<string, PasswordStrengthInfo>;
  tokenById: Map<string, TwoFactorTokenItem>;
  mailAliasSet: Set<string>;
  nowMs: number;
  isLoading: boolean;
  hasSearchQuery: boolean;
  onEdit: (credential: PasswordCredential) => void;
  onDelete: (credential: PasswordCredential) => void;
  onToggleFavorite: (credential: PasswordCredential) => void;
  onOpenCreate: () => void;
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
  onPageChange,
  strengthById,
  tokenById,
  mailAliasSet,
  nowMs,
  isLoading,
  hasSearchQuery,
  onEdit,
  onDelete,
  onToggleFavorite,
  onOpenCreate,
}) => {
  const [revealedIds, setRevealedIds] = useState<Set<string>>(() => new Set());
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [openMenu, setOpenMenu] = useState<{
    cred: PasswordCredential;
    top: number;
    right: number;
  } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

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

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleCopy = async (key: string, text: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((curr) => (curr === key ? null : curr));
      }, 1500);
    } catch {
      // Ignore clipboard errors
    }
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
        <p className="font-display text-sm font-semibold text-fg-primary">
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
    <div className="flex-1 min-h-0 flex flex-col justify-between">
      {/* Desktop Table */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-default bg-surface-lowest">
              <th className="px-4 py-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-fg-muted">
                <span className="inline-flex items-center gap-1.5">
                  <span>Service</span>
                  <span className="text-fg-muted/40" aria-hidden="true">·</span>
                  <span>Site</span>
                </span>
              </th>
              <th className="px-4 py-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-fg-muted">
                <span className="inline-flex items-center gap-1.5">
                  <span>Username</span>
                  <span className="text-fg-muted/40" aria-hidden="true">·</span>
                  <span>Email</span>
                </span>
              </th>
              <th className="px-4 py-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-fg-muted">
                Password
              </th>
              <th className="px-4 py-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-fg-muted whitespace-nowrap">
                Health
              </th>
              <th className="px-4 py-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-fg-muted">
                Updated
              </th>
              <th className="px-4 py-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-fg-muted text-right">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-default">
            {credentials.map((cred) => {
              const isRevealed = revealedIds.has(cred.id);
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

              return (
                <tr
                  key={cred.id}
                  data-pwd-row
                  className="hover:bg-surface-container/60 transition-colors duration-100"
                >
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CredentialSiteIcon
                        siteName={cred.siteName}
                        websiteUrl={cred.websiteUrl}
                      />
                      <div className="flex flex-col min-w-0">
                        <span className="font-display text-xs font-semibold text-fg-primary truncate">
                          {cred.siteName}
                        </span>
                        <span className="font-mono text-[11px] text-fg-muted truncate">
                          {host || 'No URL'}
                        </span>
                      </div>
                    </div>
                  </td>

                  <td className="px-4 py-2.5">
                    {cred.username ? (
                      <div className="inline-flex items-center gap-1.5 max-w-[220px]">
                        <span className="font-mono text-[11px] text-fg-primary truncate">
                          {cred.username}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopy(`user-${cred.id}`, cred.username)
                          }
                          aria-label={`Copy username for ${cred.siteName}`}
                          className="text-fg-muted hover:text-fg-primary shrink-0 cursor-pointer"
                        >
                          {copiedKey === `user-${cred.id}` ? (
                            <Check size={13} weight="bold" className="text-primary" />
                          ) : (
                            <Copy size={13} />
                          )}
                        </button>
                      </div>
                    ) : (
                      <span className="font-mono text-[11px] text-fg-muted">—</span>
                    )}
                  </td>

                  <td className="px-4 py-2.5">
                    <div className="flex w-[196px] items-center gap-1.5 px-2 py-1 rounded-md bg-surface-lowest border border-default">
                      <span className="flex-1 min-w-0 font-mono text-[11px] text-fg-primary tracking-wider truncate">
                        {isRevealed ? cred.password : '••••••••••••'}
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
                        onClick={() =>
                          void handleCopy(`pass-${cred.id}`, cred.password)
                        }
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

                  <td className="px-4 py-2.5">
                    <div className="flex flex-wrap items-center gap-1">
                      {liveTotp && (
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopy(`totp-${cred.id}`, liveTotp.rawCode)
                          }
                          title={`Copy 2FA code (${liveTotp.remainingSeconds}s)`}
                          className="inline-flex items-center gap-1 rounded-sm bg-on-secondary border border-secondary/30 text-secondary px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums cursor-pointer hover:opacity-90"
                        >
                          {copiedKey === `totp-${cred.id}` ? (
                            <Check size={11} weight="bold" />
                          ) : null}
                          <span>{liveTotp.formattedCode}</span>
                        </button>
                      )}
                      {isMailAlias && (
                        <span className="rounded-sm bg-surface-container border border-default text-fg-secondary px-1.5 py-0.5 font-mono text-[10px] font-semibold">
                          Alias
                        </span>
                      )}
                      {strength && (
                        <span
                          className={`rounded-sm border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                            STRENGTH_BADGE_CLASSES[strength.level]
                          }`}
                        >
                          {strength.label}
                        </span>
                      )}
                    </div>
                  </td>

                  <td className="px-4 py-2.5 whitespace-nowrap">
                    <span className="font-mono text-[11px] text-fg-muted tabular-nums">
                      {formatUpdatedDate(cred.updatedAt)}
                    </span>
                  </td>

                  <td className="px-4 py-2.5 text-right">
                    <div className="inline-flex items-center gap-1.5 text-fg-muted">
                      <button
                        type="button"
                        onClick={() => onToggleFavorite(cred)}
                        aria-label={
                          cred.isFavorite
                            ? `Remove ${cred.siteName} from favorites`
                            : `Add ${cred.siteName} to favorites`
                        }
                        className={`p-1 rounded hover:bg-surface-high transition-colors cursor-pointer ${
                          cred.isFavorite ? 'text-tertiary' : 'hover:text-fg-primary'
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
                        className="p-1 rounded hover:bg-surface-high hover:text-fg-primary transition-colors cursor-pointer"
                      >
                        <PencilSimple size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(cred)}
                        aria-label={`Delete ${cred.siteName}`}
                        className="p-1 rounded hover:bg-surface-high hover:text-error transition-colors cursor-pointer"
                      >
                        <Trash size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Cards */}
      <div className="md:hidden divide-y divide-default flex-1 overflow-y-auto overscroll-contain">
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
              className="px-3 py-2 flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <CredentialSiteIcon
                  siteName={cred.siteName}
                  websiteUrl={cred.websiteUrl}
                  size="sm"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-display text-xs font-semibold text-fg-primary truncate">
                      {cred.siteName}
                    </span>
                    {strength && (
                      <span
                        className={`rounded-sm border px-1 py-0 font-mono text-[9px] font-semibold shrink-0 ${
                          STRENGTH_BADGE_CLASSES[strength.level]
                        }`}
                      >
                        {strength.label}
                      </span>
                    )}
                    {liveTotp && (
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopy(`mtotp-${cred.id}`, liveTotp.rawCode)
                        }
                        className="rounded-sm bg-on-secondary border border-secondary/30 text-secondary px-1 py-0 font-mono text-[9px] font-semibold tabular-nums shrink-0"
                      >
                        {liveTotp.formattedCode}
                      </button>
                    )}
                  </div>
                  <div className="font-mono text-[10px] text-fg-muted truncate">
                    {cred.username || host || 'No username'}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <div className="flex w-[148px] items-center gap-1.5 px-2 py-1 rounded bg-surface-lowest border border-default">
                  <span className="flex-1 min-w-0 font-mono text-[11px] text-fg-primary truncate">
                    {isRevealed ? cred.password : '••••••••••'}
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
                    onClick={() => void handleCopy(`mpass-${cred.id}`, cred.password)}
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

      <PaginationBar
        currentPage={currentPage}
        totalItems={totalFiltered}
        pageSize={pageSize}
        onPageChange={onPageChange}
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
