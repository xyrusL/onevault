import React, { useEffect, useRef, useState } from 'react';
import { Check, Eye, LinkSimple, Star, Warning } from '@phosphor-icons/react';
import type { PasswordCredential } from '../../passwords/types/passwords.types';
import { twoFactorService } from '../services/two-factor.service';
import type { TwoFactorTokenItem, TwoFactorTokenMeta } from '../types/two-factor.types';
import { extractCredentialDomain } from '../utils/two-factor-coverage.utils';
import { resolveIssuerTheme } from '../utils/two-factor-icon.utils';
import { TotpCountdownRing } from './TotpCountdownRing';
import { TwoFactorIssuerIcon } from './TwoFactorIssuerIcon';

interface TwoFactorCompactRowProps {
  token: TwoFactorTokenItem;
  meta: TwoFactorTokenMeta;
  linkedCredential?: PasswordCredential;
  nowMs: number;
  hideCodesUntilClicked: boolean;
  onSelect: (token: TwoFactorTokenItem) => void;
  onCopyCode: (token: TwoFactorTokenItem, rawCode: string) => void;
  onTogglePin: (tokenId: string) => void;
  onOpenLinkModal: (token: TwoFactorTokenItem) => void;
}

export const TwoFactorCompactRow: React.FC<TwoFactorCompactRowProps> = ({
  token,
  meta,
  linkedCredential,
  nowMs,
  hideCodesUntilClicked,
  onSelect,
  onCopyCode,
  onTogglePin,
  onOpenLinkModal,
}) => {
  const [copied, setCopied] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const revealTimerRef = useRef<number | null>(null);

  const effective = twoFactorService.resolveEffectiveToken(token, meta);
  const live = twoFactorService.generateLiveCode(effective, nowMs);
  const theme = resolveIssuerTheme(effective.issuer);
  const isPinned = Boolean(meta.pinned);
  const isMasked = hideCodesUntilClicked && !revealed;

  const isCritical = live.remainingSeconds <= 5;
  const isWarning = !isCritical && live.remainingSeconds <= 10;

  useEffect(() => {
    if (!hideCodesUntilClicked) setRevealed(false);
  }, [hideCodesUntilClicked]);

  useEffect(() => {
    return () => {
      if (revealTimerRef.current !== null) {
        window.clearTimeout(revealTimerRef.current);
      }
    };
  }, []);

  const handleCodeClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isMasked) {
      setRevealed(true);
      if (revealTimerRef.current !== null) window.clearTimeout(revealTimerRef.current);
      revealTimerRef.current = window.setTimeout(() => setRevealed(false), 10000);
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
    <div
      onClick={() => onSelect(token)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(token);
        }
      }}
      className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-surface-container/60 transition-colors cursor-pointer"
    >
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        <div
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md border p-1 ${theme.bg} ${theme.border} ${theme.text}`}
        >
          <TwoFactorIssuerIcon issuer={effective.issuer} size="sm" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-display text-sm font-semibold text-fg-primary truncate">
              {effective.issuer || 'Unknown'}
            </span>
            <span className="font-mono text-xs text-fg-muted truncate hidden md:inline">
              {effective.label}
            </span>
          </div>
          <p className="font-mono text-xs text-fg-muted truncate md:hidden">
            {effective.label}
          </p>
        </div>

        {linkedCredential ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenLinkModal(token);
            }}
            className="hidden sm:inline-flex max-w-[140px] items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary hover:bg-primary/15 cursor-pointer shrink-0"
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
            className="hidden sm:inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-600 dark:text-amber-400 hover:bg-amber-500/15 cursor-pointer shrink-0"
          >
            <Warning size={11} weight="fill" className="shrink-0" />
            <span>Unlinked</span>
          </button>
        )}
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={handleCodeClick}
          title={isMasked ? 'Click to reveal code' : 'Click to copy code'}
          className="inline-flex items-center gap-2 rounded-md border border-default bg-surface-lowest px-2.5 py-1 hover:border-strong transition-colors cursor-pointer"
        >
          {isMasked ? (
            <span className="inline-flex items-center gap-1.5 font-mono text-sm font-bold tracking-widest text-fg-muted">
              <span>••• •••</span>
              <Eye size={13} />
            </span>
          ) : (
            <span
              className={`font-mono text-sm font-bold tracking-[0.14em] tabular-nums ${codeColorClass}`}
            >
              {live.formattedCode}
            </span>
          )}
          {copied && <Check size={12} weight="bold" className="text-primary" />}
        </button>

        <TotpCountdownRing
          remainingSeconds={live.remainingSeconds}
          progressPercent={live.progressPercent}
          size="sm"
        />

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onTogglePin(token.id);
          }}
          aria-label={isPinned ? 'Unpin' : 'Pin'}
          className={`inline-flex h-6 w-6 items-center justify-center rounded-md cursor-pointer ${
            isPinned
              ? 'text-amber-500 dark:text-amber-400 bg-amber-500/10'
              : 'text-fg-muted hover:text-fg-primary hover:bg-surface-container'
          }`}
        >
          <Star size={13} weight={isPinned ? 'fill' : 'regular'} />
        </button>
      </div>
    </div>
  );
};
