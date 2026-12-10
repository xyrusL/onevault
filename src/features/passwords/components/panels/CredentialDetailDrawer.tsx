import React, { useEffect, useState } from 'react';
import {
  ArrowsClockwise,
  ArrowSquareOut,
  Check,
  Clock,
  Copy,
  EnvelopeSimple,
  Eye,
  EyeSlash,
  Key,
  PencilSimple,
  Star,
  Trash,
  X,
} from '@phosphor-icons/react';
import { twoFactorService } from '../../../two-factor/services/two-factor.service';
import type { TwoFactorTokenItem } from '../../../two-factor/types/two-factor.types';
import type {
  PasswordCredential,
  PasswordStrengthInfo,
} from '../../types/passwords.types';
import {
  extractHostname,
  formatRelativeTime,
  formatUpdatedDate,
  getPasswordHistory,
} from '../../utils/password-strength.utils';
import { CredentialSiteIcon } from '../CredentialSiteIcon';

interface CredentialDetailDrawerProps {
  credential: PasswordCredential | null;
  strength?: PasswordStrengthInfo;
  linkedToken?: TwoFactorTokenItem;
  isMailAlias: boolean;
  nowMs: number;
  onClose: () => void;
  onEdit: (credential: PasswordCredential) => void;
  onRotate: (credential: PasswordCredential) => void;
  onDelete: (credential: PasswordCredential) => void;
  onToggleFavorite: (credential: PasswordCredential) => void;
  onCopyPassword: (password: string, siteName: string) => void;
  onCopyText: (text: string, label: string) => void;
}

const STRENGTH_BADGE_CLASSES = {
  strong: 'bg-on-primary text-primary border-primary/30',
  reused: 'bg-on-tertiary text-tertiary border-tertiary/30',
  weak: 'bg-error-container/70 text-error border-error/30',
} as const;

export const CredentialDetailDrawer: React.FC<CredentialDetailDrawerProps> = ({
  credential,
  strength,
  linkedToken,
  isMailAlias,
  nowMs,
  onClose,
  onEdit,
  onRotate,
  onDelete,
  onToggleFavorite,
  onCopyPassword,
  onCopyText,
}) => {
  const [isRevealed, setIsRevealed] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    setIsRevealed(false);
    setCopiedKey(null);
  }, [credential?.id]);

  useEffect(() => {
    if (!credential) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [credential, onClose]);

  if (!credential) return null;

  const host = extractHostname(credential.websiteUrl);
  const liveTotp = linkedToken
    ? twoFactorService.generateLiveCode(linkedToken, nowMs)
    : null;
  const history = getPasswordHistory(credential.id);
  const websiteHref = credential.websiteUrl
    ? /^https?:\/\//i.test(credential.websiteUrl)
      ? credential.websiteUrl
      : `https://${credential.websiteUrl}`
    : '';

  const markCopied = (key: string) => {
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((curr) => (curr === key ? null : curr));
    }, 1500);
  };

  return (
    <>
      <div
        className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`${credential.siteName} details`}
        className="fixed inset-y-0 right-0 z-50 w-full max-w-md bg-surface-low border-l border-default shadow-card flex flex-col"
      >
        {/* Header */}
        <header className="flex items-start justify-between gap-3 px-4 py-3.5 border-b border-default bg-surface-container">
          <div className="flex items-center gap-3 min-w-0">
            <CredentialSiteIcon
              siteName={credential.siteName}
              websiteUrl={credential.websiteUrl}
              size="lg"
            />
            <div className="min-w-0">
              <h2 className="font-sans text-base font-semibold text-fg-primary truncate">
                {credential.siteName}
              </h2>
              {websiteHref ? (
                <a
                  href={websiteHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-mono text-xs text-fg-secondary hover:text-primary truncate max-w-full"
                >
                  <span className="truncate">{host || credential.websiteUrl}</span>
                  <ArrowSquareOut size={12} className="shrink-0" />
                </a>
              ) : (
                <span className="font-mono text-xs text-fg-muted">No website URL</span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onToggleFavorite(credential)}
              aria-label={
                credential.isFavorite ? 'Remove from favorites' : 'Add to favorites'
              }
              className={`p-1.5 rounded-md hover:bg-surface-high cursor-pointer ${
                credential.isFavorite ? 'text-tertiary' : 'text-fg-muted hover:text-fg-primary'
              }`}
            >
              <Star size={16} weight={credential.isFavorite ? 'fill' : 'regular'} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close detail panel"
              className="p-1.5 rounded-md text-fg-muted hover:text-fg-primary hover:bg-surface-high cursor-pointer"
            >
              <X size={16} weight="bold" />
            </button>
          </div>
        </header>

        {/* Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 space-y-4">
          {/* Username & Alias */}
          <div className="rounded-md border border-default bg-surface-lowest p-3 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-sans text-xs font-semibold text-fg-secondary">
                Username / Email
              </span>
              {isMailAlias && (
                <span className="inline-flex items-center gap-1 rounded-sm bg-surface-container border border-default text-fg-secondary px-1.5 py-0.5 font-mono text-[11px] font-semibold">
                  <EnvelopeSimple size={11} weight="duotone" className="text-tertiary" />
                  <span>Linked Alias</span>
                </span>
              )}
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xs text-fg-primary break-all">
                {credential.username || '—'}
              </span>
              {credential.username && (
                <button
                  type="button"
                  onClick={() => {
                    onCopyText(credential.username, 'Username copied');
                    markCopied('user');
                  }}
                  className="inline-flex items-center gap-1 rounded border border-default bg-surface-container hover:bg-surface-high px-2 py-1 text-xs font-medium text-fg-secondary hover:text-fg-primary shrink-0 cursor-pointer"
                >
                  {copiedKey === 'user' ? (
                    <Check size={12} weight="bold" className="text-primary" />
                  ) : (
                    <Copy size={12} />
                  )}
                  <span>{copiedKey === 'user' ? 'Copied' : 'Copy'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Password & Strength */}
          <div className="rounded-md border border-default bg-surface-lowest p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-sans text-xs font-semibold text-fg-secondary">
                Password
              </span>
              {strength && (
                <span
                  className={`rounded-sm border px-1.5 py-0.5 font-mono text-[11px] font-semibold ${
                    STRENGTH_BADGE_CLASSES[strength.level]
                  }`}
                >
                  {strength.label}
                </span>
              )}
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xs text-fg-primary break-all">
                {isRevealed ? credential.password : '••••••••••••••••'}
              </span>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsRevealed((prev) => !prev)}
                  aria-label={isRevealed ? 'Hide password' : 'Reveal password'}
                  className="p-1.5 rounded border border-default bg-surface-container hover:bg-surface-high text-fg-secondary hover:text-fg-primary cursor-pointer"
                >
                  {isRevealed ? <EyeSlash size={13} /> : <Eye size={13} />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onCopyPassword(credential.password, credential.siteName);
                    markCopied('pass');
                  }}
                  className="inline-flex items-center gap-1 rounded border border-default bg-surface-container hover:bg-surface-high px-2 py-1 text-xs font-medium text-fg-secondary hover:text-primary cursor-pointer"
                >
                  {copiedKey === 'pass' ? (
                    <Check size={12} weight="bold" className="text-primary" />
                  ) : (
                    <Copy size={12} />
                  )}
                  <span>{copiedKey === 'pass' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>
            {strength && (
              <p className="font-mono text-[11px] text-fg-muted">
                {strength.reason} · {strength.entropyBits}-bit entropy
              </p>
            )}
          </div>

          {/* Linked 2FA TOTP */}
          <div className="rounded-md border border-default bg-surface-lowest p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-sans text-xs font-semibold text-fg-secondary inline-flex items-center gap-1.5">
                <Key size={13} weight="duotone" className="text-secondary" />
                <span>Linked 2FA Authenticator</span>
              </span>
              {liveTotp && (
                <span className="font-mono text-[11px] text-fg-secondary tabular-nums">
                  {liveTotp.remainingSeconds}s
                </span>
              )}
            </div>

            {liveTotp && linkedToken ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-mono text-lg font-bold tracking-wider text-secondary tabular-nums">
                      {liveTotp.formattedCode}
                    </div>
                    <div className="font-mono text-[11px] text-fg-muted">
                      {linkedToken.issuer
                        ? `${linkedToken.issuer} (${linkedToken.label})`
                        : linkedToken.label}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onCopyText(liveTotp.rawCode, '2FA code copied');
                      markCopied('totp');
                    }}
                    className="inline-flex items-center gap-1 rounded border border-default bg-surface-container hover:bg-surface-high px-2.5 py-1.5 text-xs font-medium text-fg-secondary hover:text-secondary cursor-pointer"
                  >
                    {copiedKey === 'totp' ? (
                      <Check size={12} weight="bold" className="text-primary" />
                    ) : (
                      <Copy size={12} />
                    )}
                    <span>{copiedKey === 'totp' ? 'Copied' : 'Copy Code'}</span>
                  </button>
                </div>
                <div className="h-1 w-full rounded-full bg-surface-container overflow-hidden">
                  <div
                    className="h-full bg-secondary transition-all duration-1000 linear"
                    style={{
                      width: `${Math.min(
                        100,
                        (liveTotp.remainingSeconds / (linkedToken.period || 30)) * 100
                      )}%`,
                    }}
                  />
                </div>
              </>
            ) : (
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-fg-muted">
                  No 2FA token linked to this login.
                </span>
                <button
                  type="button"
                  onClick={() => onEdit(credential)}
                  className="rounded border border-default bg-surface-container hover:bg-surface-high px-2 py-1 text-xs font-medium text-fg-secondary hover:text-fg-primary cursor-pointer"
                >
                  Link 2FA
                </button>
              </div>
            )}
          </div>

          {/* Notes */}
          <div className="rounded-md border border-default bg-surface-lowest p-3 space-y-1.5">
            <span className="font-sans text-xs font-semibold text-fg-secondary block">
              Notes
            </span>
            <p className="text-xs text-fg-primary whitespace-pre-wrap break-words">
              {credential.notes ? credential.notes : (
                <span className="text-fg-muted">No notes added.</span>
              )}
            </p>
          </div>

          {/* History */}
          <div className="rounded-md border border-default bg-surface-lowest p-3 space-y-2">
            <span className="font-sans text-xs font-semibold text-fg-secondary inline-flex items-center gap-1.5">
              <Clock size={13} />
              <span>History</span>
            </span>
            <div className="space-y-1 font-mono text-xs text-fg-secondary">
              <div className="flex justify-between gap-2">
                <span className="text-fg-muted">Updated</span>
                <span>
                  {formatRelativeTime(credential.updatedAt, nowMs)} (
                  {formatUpdatedDate(credential.updatedAt)})
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-fg-muted">Created</span>
                <span>{formatUpdatedDate(credential.createdAt)}</span>
              </div>
            </div>
            {history.length > 0 && (
              <div className="pt-2 border-t border-subtle space-y-1">
                <div className="font-sans text-[11px] font-semibold text-fg-muted">
                  Previous Rotations
                </div>
                {history.map((entry, idx) => (
                  <div
                    key={`${entry.rotatedAt}-${idx}`}
                    className="flex justify-between font-mono text-[11px] text-fg-muted"
                  >
                    <span>Rotated ({entry.length} chars)</span>
                    <span>{formatRelativeTime(entry.rotatedAt, nowMs)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <footer className="flex items-center justify-between gap-2 px-4 py-3 border-t border-default bg-surface-container">
          <button
            type="button"
            onClick={() => onDelete(credential)}
            className="inline-flex items-center gap-1.5 rounded-md border border-error/30 bg-error-container/30 hover:bg-error-container/60 text-error px-3 py-1.5 text-xs font-semibold cursor-pointer"
          >
            <Trash size={13} weight="bold" />
            <span>Delete</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onRotate(credential)}
              className="inline-flex items-center gap-1.5 rounded-md border border-default bg-surface-low hover:bg-surface-high text-fg-primary px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <ArrowsClockwise size={13} weight="bold" />
              <span>Rotate</span>
            </button>
            <button
              type="button"
              onClick={() => onEdit(credential)}
              className="inline-flex items-center gap-1.5 rounded-md bg-primary hover:bg-primary-container text-on-primary px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <PencilSimple size={13} weight="bold" />
              <span>Edit</span>
            </button>
          </div>
        </footer>
      </aside>
    </>
  );
};
