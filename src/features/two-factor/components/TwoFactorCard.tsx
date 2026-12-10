import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  DotsThree,
  Eye,
  Info,
  LinkSimple,
  Star,
  Trash,
  Warning,
} from '@phosphor-icons/react';
import type { PasswordCredential } from '../../passwords/types/passwords.types';
import { twoFactorService } from '../services/two-factor.service';
import type { TwoFactorTokenItem, TwoFactorTokenMeta } from '../types/two-factor.types';
import { extractCredentialDomain } from '../utils/two-factor-coverage.utils';
import { resolveIssuerTheme } from '../utils/two-factor-icon.utils';
import { TotpCountdownRing } from './TotpCountdownRing';
import { TwoFactorIssuerIcon } from './TwoFactorIssuerIcon';

interface TwoFactorCardProps {
  token: TwoFactorTokenItem;
  meta: TwoFactorTokenMeta;
  linkedCredential?: PasswordCredential;
  nowMs: number;
  hideCodesUntilClicked: boolean;
  onSelect: (token: TwoFactorTokenItem) => void;
  onCopyCode: (token: TwoFactorTokenItem, rawCode: string) => void;
  onTogglePin: (tokenId: string) => void;
  onOpenLinkModal: (token: TwoFactorTokenItem) => void;
  onRequestRemove: (token: TwoFactorTokenItem) => void;
}

export const TwoFactorCard: React.FC<TwoFactorCardProps> = ({
  token,
  meta,
  linkedCredential,
  nowMs,
  hideCodesUntilClicked,
  onSelect,
  onCopyCode,
  onTogglePin,
  onOpenLinkModal,
  onRequestRemove,
}) => {
  const [copied, setCopied] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const menuRef = useRef<HTMLDivElement>(null);
  const revealTimerRef = useRef<number | null>(null);

  const effective = twoFactorService.resolveEffectiveToken(token, meta);
  const live = twoFactorService.generateLiveCode(effective, nowMs);
  const theme = resolveIssuerTheme(effective.issuer);
  const isPinned = Boolean(meta.pinned);
  const isMasked = hideCodesUntilClicked && !revealed;

  const isCritical = live.remainingSeconds <= 5;
  const isWarning = !isCritical && live.remainingSeconds <= 10;

  useEffect(() => {
    if (!hideCodesUntilClicked) {
      setRevealed(false);
    }
  }, [hideCodesUntilClicked]);

  useEffect(() => {
    return () => {
      if (revealTimerRef.current !== null) {
        window.clearTimeout(revealTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [menuOpen]);

  const handleCodeClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isMasked) {
      setRevealed(true);
      if (revealTimerRef.current !== null) {
        window.clearTimeout(revealTimerRef.current);
      }
      revealTimerRef.current = window.setTimeout(() => {
        setRevealed(false);
      }, 10000);
      return;
    }

    onCopyCode(effective, live.rawCode);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  const codeColorClass = isCritical
    ? 'text-error'
    : isWarning
    ? 'text-amber-500 dark:text-amber-400'
    : 'text-fg-primary';

  const linkedDomain = linkedCredential ? extractCredentialDomain(linkedCredential) : null;

  return (
    <article
      onClick={() => onSelect(token)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(token);
        }
      }}
      className="group relative min-h-[172px] rounded-xl border border-default bg-surface-low hover:border-strong hover:bg-surface-container/40 transition-all duration-150 p-3.5 flex flex-col justify-between gap-2.5 cursor-pointer"
    >
      {/* Top: Icon + Name + Account + Linked Chip */}
      <div className="flex items-start justify-between gap-2 min-w-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border p-1.5 ${theme.bg} ${theme.border} ${theme.text}`}
          >
            <TwoFactorIssuerIcon issuer={effective.issuer} size="md" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-sm font-semibold text-fg-primary truncate leading-tight">
              {effective.issuer || 'Unknown'}
            </h2>
            <p className="font-mono text-xs text-fg-muted truncate leading-tight mt-0.5">
              {effective.label}
            </p>
          </div>
        </div>

        {linkedCredential ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenLinkModal(token);
            }}
            title={`Linked to ${linkedCredential.siteName} (${linkedCredential.username || 'no username'}). Click to change.`}
            className="inline-flex max-w-[116px] items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary hover:bg-primary/15 transition-colors cursor-pointer shrink-0"
          >
            <LinkSimple size={11} weight="bold" className="shrink-0" />
            <span className="truncate">{linkedDomain || linkedCredential.siteName}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenLinkModal(token);
            }}
            title="Not linked to a login. Click to link."
            className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-600 dark:text-amber-400 hover:bg-amber-500/15 transition-colors cursor-pointer shrink-0"
          >
            <Warning size={11} weight="fill" className="shrink-0" />
            <span>Unlinked</span>
          </button>
        )}
      </div>

      {/* Middle: Hero TOTP Code + Countdown Ring */}
      <div className="flex items-center justify-between gap-2 py-1">
        <button
          type="button"
          onClick={handleCodeClick}
          title={isMasked ? 'Click to reveal code for 10s' : 'Click to copy code'}
          className="text-left rounded-md -mx-1.5 px-1.5 py-1 hover:bg-surface-container transition-colors cursor-pointer min-w-0"
        >
          {isMasked ? (
            <div className="inline-flex items-center gap-2 font-mono text-2xl font-bold tracking-[0.14em] text-fg-muted leading-none select-none">
              <span>••• •••</span>
              <Eye size={16} weight="duotone" className="text-fg-secondary shrink-0" />
            </div>
          ) : (
            <div>
              <div
                className={`font-mono text-2xl font-bold tracking-[0.12em] tabular-nums leading-none transition-colors ${codeColorClass}`}
              >
                {live.formattedCode}
              </div>
              {isCritical && (
                <div className="mt-1 font-mono text-[11px] text-fg-muted tabular-nums leading-none">
                  Next: {live.nextFormattedCode}
                </div>
              )}
            </div>
          )}
        </button>

        <TotpCountdownRing
          remainingSeconds={live.remainingSeconds}
          progressPercent={live.progressPercent}
          size="md"
        />
      </div>

      {/* Bottom: Copy hint + Pin Star + Overflow Menu */}
      <div className="flex items-center justify-between gap-2 pt-1 border-t border-subtle">
        <span className="inline-flex items-center gap-1 text-[11px] text-fg-muted leading-none">
          {copied ? (
            <>
              <Check size={11} weight="bold" className="text-primary" />
              <span className="text-primary font-medium">Copied</span>
            </>
          ) : isMasked ? (
            <span>Click to reveal</span>
          ) : (
            <span>Click code to copy</span>
          )}
        </span>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onTogglePin(token.id);
            }}
            aria-label={isPinned ? 'Unpin authenticator' : 'Pin authenticator'}
            title={isPinned ? 'Unpin' : 'Pin to top'}
            className={`inline-flex h-6 w-6 items-center justify-center rounded-md transition-colors cursor-pointer ${
              isPinned
                ? 'text-amber-500 dark:text-amber-400 bg-amber-500/10'
                : 'text-fg-muted hover:text-fg-primary hover:bg-surface-container'
            }`}
          >
            <Star size={13} weight={isPinned ? 'fill' : 'regular'} />
          </button>

          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen((prev) => !prev);
              }}
              aria-label="Authenticator actions"
              aria-expanded={menuOpen}
              className="inline-flex h-6 w-6 items-center justify-center rounded-md text-fg-muted hover:text-fg-primary hover:bg-surface-container transition-colors cursor-pointer"
            >
              <DotsThree size={16} weight="bold" />
            </button>

            {menuOpen && (
              <div
                role="menu"
                onClick={(e) => e.stopPropagation()}
                className="absolute right-0 bottom-7 w-44 rounded-lg border border-default bg-surface-low shadow-card py-1 z-40"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onCopyCode(effective, live.rawCode);
                    setCopied(true);
                    window.setTimeout(() => setCopied(false), 1400);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-1.5 text-left text-xs text-fg-primary hover:bg-surface-container cursor-pointer"
                >
                  <Copy size={13} />
                  <span>Copy code</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenLinkModal(token);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-1.5 text-left text-xs text-fg-primary hover:bg-surface-container cursor-pointer"
                >
                  <LinkSimple size={13} />
                  <span>{linkedCredential ? 'Change linked login' : 'Link to login'}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onSelect(token);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-1.5 text-left text-xs text-fg-primary hover:bg-surface-container cursor-pointer"
                >
                  <Info size={13} />
                  <span>Details & edit</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onTogglePin(token.id);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-1.5 text-left text-xs text-fg-primary hover:bg-surface-container cursor-pointer"
                >
                  <Star size={13} weight={isPinned ? 'fill' : 'regular'} />
                  <span>{isPinned ? 'Unpin' : 'Pin'}</span>
                </button>
                <div className="my-1 border-t border-subtle" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onRequestRemove(token);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-1.5 text-left text-xs text-danger hover:bg-surface-container cursor-pointer"
                >
                  <Trash size={13} />
                  <span>Remove</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </article>
  );
};
