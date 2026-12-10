import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowsInSimple,
  ArrowsOutSimple,
  ArrowSquareOut,
  CaretDown,
  CaretRight,
  Check,
  Copy,
  Key,
  LinkSimple,
  PencilSimple,
  QrCode,
  Star,
  Trash,
} from '@phosphor-icons/react';
import { CustomSelect, type SelectOption } from '../../../../shared/components/forms';
import type { PasswordCredential } from '../../../passwords/types/passwords.types';
import { twoFactorService } from '../../services/two-factor.service';
import type { TwoFactorTokenItem, TwoFactorTokenMeta } from '../../types/two-factor.types';
import {
  extractCredentialDomain,
  suggestMatchingCredentials,
} from '../../utils/two-factor-coverage.utils';
import { generateQrMatrix } from '../../utils/two-factor-qr.utils';
import { MaskedValueField } from '../MaskedValueField';
import { TotpCountdownRing } from '../TotpCountdownRing';

interface TwoFactorDetailsModalContentProps {
  token: TwoFactorTokenItem;
  meta: TwoFactorTokenMeta;
  linkedCredential?: PasswordCredential;
  credentials: PasswordCredential[];
  nowMs: number;
  onClose: () => void;
  onTogglePin: (tokenId: string) => void;
  onUpdateMeta: (tokenId: string, patch: Partial<TwoFactorTokenMeta>) => void;
  onLinkCredential: (tokenId: string, credentialId: string | null) => Promise<void>;
  onRequestRemove: (token: TwoFactorTokenItem) => void;
  onCopyFeedback: (value: string, label: string) => void;
}

const REVEAL_TIMEOUT_SECONDS = 15;

export const TwoFactorDetailsModalContent: React.FC<
  TwoFactorDetailsModalContentProps
> = ({
  token,
  meta,
  linkedCredential,
  credentials,
  nowMs,
  onClose,
  onTogglePin,
  onUpdateMeta,
  onLinkCredential,
  onRequestRemove,
  onCopyFeedback,
}) => {
  const effective = twoFactorService.resolveEffectiveToken(token, meta);
  const live = twoFactorService.generateLiveCode(effective, nowMs);
  const isPinned = Boolean(meta.pinned);

  const [copiedField, setCopiedField] = useState<'code' | 'secret' | 'uri' | null>(null);

  const [isEditingName, setIsEditingName] = useState(false);
  const [issuerDraft, setIssuerDraft] = useState(effective.issuer);
  const [labelDraft, setLabelDraft] = useState(effective.label);

  const [isChangingLink, setIsChangingLink] = useState(false);

  const [secretSecondsLeft, setSecretSecondsLeft] = useState(0);
  const [uriSecondsLeft, setUriSecondsLeft] = useState(0);
  const [qrSecondsLeft, setQrSecondsLeft] = useState(0);

  const [noteDraft, setNoteDraft] = useState(meta.note || '');
  const [isNoteExpanded, setIsNoteExpanded] = useState(false);
  const noteRef = useRef<HTMLTextAreaElement>(null);

  const [showAdvanced, setShowAdvanced] = useState(false);

  useEffect(() => {
    setIssuerDraft(effective.issuer);
    setLabelDraft(effective.label);
  }, [effective.issuer, effective.label]);

  useEffect(() => {
    setNoteDraft(meta.note || '');
  }, [token.id, meta.note]);

  useEffect(() => {
    const el = noteRef.current;
    if (!el) return;
    if (isNoteExpanded) {
      el.style.height = '120px';
      return;
    }
    el.style.height = 'auto';
    el.style.height = `${Math.min(Math.max(30, el.scrollHeight), 88)}px`;
  }, [noteDraft, isNoteExpanded]);

  // Tick down any active 15s reveal timers
  useEffect(() => {
    if (secretSecondsLeft === 0 && uriSecondsLeft === 0 && qrSecondsLeft === 0) return;
    const id = window.setInterval(() => {
      setSecretSecondsLeft((s) => (s > 0 ? s - 1 : 0));
      setUriSecondsLeft((s) => (s > 0 ? s - 1 : 0));
      setQrSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [secretSecondsLeft, uriSecondsLeft, qrSecondsLeft]);

  const handleCopy = (text: string, field: 'code' | 'secret' | 'uri', toastLabel: string) => {
    onCopyFeedback(text, toastLabel);
    setCopiedField(field);
    window.setTimeout(() => setCopiedField(null), 1400);
  };

  const handleSaveName = () => {
    onUpdateMeta(token.id, {
      issuerOverride: issuerDraft.trim() || undefined,
      labelOverride: labelDraft.trim() || undefined,
    });
    setIsEditingName(false);
  };

  const linkOptions = useMemo<SelectOption<string>[]>(() => {
    const suggested = suggestMatchingCredentials(
      effective.issuer,
      effective.label,
      credentials,
      false
    );
    const opts: SelectOption<string>[] = [{ value: '', label: 'Unlinked (none)' }];
    for (const cred of suggested) {
      const domain = extractCredentialDomain(cred);
      const user = cred.username ? ` · ${cred.username}` : '';
      opts.push({ value: cred.id, label: `${domain || cred.siteName}${user}` });
    }
    return opts;
  }, [effective.issuer, effective.label, credentials]);

  const qrMatrix = useMemo(() => {
    if (qrSecondsLeft <= 0) return null;
    return generateQrMatrix(token.otpauthUri);
  }, [qrSecondsLeft, token.otpauthUri]);

  const createdLine = twoFactorService.formatCreatedSingleLine(token);
  const lastUsedLine = twoFactorService.formatRelativeLastUsed(meta.lastUsedAt);
  const linkedDomain = linkedCredential ? extractCredentialDomain(linkedCredential) : null;

  const toggle = (setter: React.Dispatch<React.SetStateAction<number>>) =>
    setter((s) => (s > 0 ? 0 : REVEAL_TIMEOUT_SECONDS));

  return (
    <div className="space-y-2.5">
      {isEditingName && (
        <div className="flex flex-wrap items-center gap-1.5">
          <input
            type="text"
            value={issuerDraft}
            onChange={(e) => setIssuerDraft(e.target.value)}
            placeholder="Service"
            className="flex-1 min-w-[100px] rounded-md border border-default bg-input px-2 py-1 text-xs text-fg-primary focus:border-focus focus:outline-none"
          />
          <input
            type="text"
            value={labelDraft}
            onChange={(e) => setLabelDraft(e.target.value)}
            placeholder="Account"
            className="flex-1 min-w-[120px] rounded-md border border-default bg-input px-2 py-1 font-mono text-xs text-fg-primary focus:border-focus focus:outline-none"
          />
          <button
            type="button"
            onClick={handleSaveName}
            className="rounded-md bg-primary hover:bg-primary-container text-on-primary px-2.5 py-1 text-xs font-semibold cursor-pointer"
          >
            Save
          </button>
          <button
            type="button"
            onClick={() => {
              setIssuerDraft(effective.issuer);
              setLabelDraft(effective.label);
              setIsEditingName(false);
            }}
            className="rounded-md border border-default bg-elevated px-2 py-1 text-xs text-fg-secondary hover:text-fg-primary cursor-pointer"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Hero Live TOTP Code */}
      <div className="rounded-lg bg-surface-container border border-default px-3 py-2 flex items-center justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              className={`font-mono text-xl font-bold tracking-[0.14em] tabular-nums leading-none ${
                live.remainingSeconds <= 5
                  ? 'text-error'
                  : live.remainingSeconds <= 10
                  ? 'text-amber-500 dark:text-amber-400'
                  : 'text-fg-primary'
              }`}
            >
              {live.formattedCode}
            </span>
            <button
              type="button"
              onClick={() => handleCopy(live.rawCode, 'code', `${effective.issuer} 2FA code`)}
              className="inline-flex items-center gap-1 rounded border border-default bg-surface-low px-2 py-1 text-xs font-medium text-fg-secondary hover:text-fg-primary transition-colors cursor-pointer"
            >
              {copiedField === 'code' ? (
                <>
                  <Check size={12} weight="bold" className="text-primary" />
                  <span className="text-primary">Copied</span>
                </>
              ) : (
                <>
                  <Copy size={12} />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
          {live.remainingSeconds <= 5 && (
            <div className="mt-1 font-mono text-[11px] text-fg-muted tabular-nums">
              Next: {live.nextFormattedCode}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <TotpCountdownRing
            remainingSeconds={live.remainingSeconds}
            progressPercent={live.progressPercent}
            size="md"
          />
          <button
            type="button"
            onClick={() => setIsEditingName((prev) => !prev)}
            title="Rename"
            aria-label="Rename"
            className="inline-flex h-6 w-6 items-center justify-center rounded text-fg-muted hover:text-fg-primary hover:bg-surface-high cursor-pointer"
          >
            <PencilSimple size={13} />
          </button>
          <button
            type="button"
            onClick={() => onTogglePin(token.id)}
            aria-label={isPinned ? 'Unpin' : 'Pin'}
            title={isPinned ? 'Unpin' : 'Pin'}
            className={`inline-flex h-6 w-6 items-center justify-center rounded cursor-pointer ${
              isPinned
                ? 'text-amber-500 dark:text-amber-400 bg-amber-500/10'
                : 'text-fg-muted hover:text-fg-primary hover:bg-surface-high'
            }`}
          >
            <Star size={13} weight={isPinned ? 'fill' : 'regular'} />
          </button>
        </div>
      </div>

      {/* Linked Login Row */}
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="text-fg-secondary font-medium">Linked login</span>
          <div className="flex items-center gap-2 min-w-0">
            {linkedCredential ? (
              <span className="inline-flex items-center gap-1 text-fg-primary font-medium truncate">
                <LinkSimple size={12} weight="bold" className="text-primary shrink-0" />
                <span className="truncate">{linkedDomain || linkedCredential.siteName}</span>
                {linkedCredential.websiteUrl && (
                  <a
                    href={
                      linkedCredential.websiteUrl.startsWith('http')
                        ? linkedCredential.websiteUrl
                        : `https://${linkedCredential.websiteUrl}`
                    }
                    target="_blank"
                    rel="noreferrer"
                    title="Open website"
                    className="text-fg-muted hover:text-primary"
                  >
                    <ArrowSquareOut size={12} />
                  </a>
                )}
              </span>
            ) : (
              <span className="text-fg-muted">Unlinked</span>
            )}

            {credentials.length > 0 && (
              <button
                type="button"
                onClick={() => setIsChangingLink((prev) => !prev)}
                className="rounded border border-default bg-surface-container px-2 py-0.5 text-[11px] font-medium text-fg-secondary hover:text-fg-primary cursor-pointer shrink-0"
              >
                {isChangingLink ? 'Cancel' : linkedCredential ? 'Change' : 'Link'}
              </button>
            )}
          </div>
        </div>

        {isChangingLink && (
          <CustomSelect<string>
            compact
            value={linkedCredential?.id ?? ''}
            options={linkOptions}
            onChange={(val) => {
              void onLinkCredential(token.id, val || null);
              setIsChangingLink(false);
            }}
            icon={<LinkSimple size={13} weight="bold" />}
          />
        )}
      </div>

      {/* Single-line Created + Last Used */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-default bg-surface-lowest/70 px-2.5 py-1.5 text-[11px]">
        <div className="text-fg-secondary">
          <span className="text-fg-muted">Created </span>
          <span className="font-mono text-fg-primary">{createdLine}</span>
        </div>
        <div className="text-fg-secondary">
          <span className="text-fg-muted">Last used </span>
          <span className="font-mono text-fg-primary">{lastUsedLine}</span>
        </div>
      </div>

      {/* Secret key with Reveal + Copy inside the field */}
      <div className="space-y-1">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-fg-secondary">
          <Key size={13} weight="duotone" />
          <span>Secret key</span>
        </span>
        <MaskedValueField
          value={token.secret}
          maskedText="••••••••••••••••"
          secondsLeft={secretSecondsLeft}
          copied={copiedField === 'secret'}
          onToggleReveal={() => toggle(setSecretSecondsLeft)}
          onCopy={() => handleCopy(token.secret, 'secret', 'Secret key')}
        />
      </div>

      {/* Auto-growing Note */}
      <div className="space-y-1">
        <label htmlFor="details-note" className="block text-xs font-medium text-fg-secondary">
          Note
        </label>
        <div className="relative">
          <textarea
            ref={noteRef}
            id="details-note"
            rows={1}
            value={noteDraft}
            maxLength={500}
            onChange={(e) => {
              const val = e.target.value;
              setNoteDraft(val);
              onUpdateMeta(token.id, { note: val });
            }}
            placeholder="What is this account for?"
            className="w-full rounded-md border border-default bg-surface-lowest pl-2.5 pr-7 py-1 text-xs text-fg-primary placeholder:text-fg-placeholder focus:border-focus focus:outline-none resize-none leading-relaxed overflow-y-auto"
          />
          <button
            type="button"
            onClick={() => setIsNoteExpanded((prev) => !prev)}
            title={isNoteExpanded ? 'Compact note' : 'Expand note'}
            className="absolute right-1.5 top-1 p-1 rounded text-fg-muted hover:text-fg-primary hover:bg-surface-high cursor-pointer"
          >
            {isNoteExpanded ? <ArrowsInSimple size={12} /> : <ArrowsOutSimple size={12} />}
          </button>
        </div>
      </div>

      {/* Advanced */}
      <div className="rounded-lg border border-default bg-surface-lowest/60">
        <div className="flex items-center justify-between gap-2 px-2.5 py-1.5">
          <button
            type="button"
            onClick={() => setShowAdvanced((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-fg-secondary hover:text-fg-primary cursor-pointer min-w-0"
          >
            {showAdvanced ? <CaretDown size={12} weight="bold" /> : <CaretRight size={12} weight="bold" />}
            <span>Advanced</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowAdvanced(true);
              toggle(setQrSecondsLeft);
            }}
            className="inline-flex items-center gap-1 rounded border border-default bg-surface-container px-2 py-0.5 text-[11px] font-medium text-fg-secondary hover:text-fg-primary shrink-0 cursor-pointer"
          >
            <QrCode size={12} />
            <span>{qrSecondsLeft > 0 ? `Hide QR (${qrSecondsLeft}s)` : 'Show QR'}</span>
          </button>
        </div>

        {showAdvanced && (
          <div className="space-y-1.5 px-2.5 pb-2.5 pt-1.5 border-t border-subtle">
            <div className="font-mono text-[11px] text-fg-muted">
              {token.algorithm} · {token.digits} digits · {token.period}s · RFC 6238
            </div>
            <div className="space-y-1">
              <span className="block text-[11px] text-fg-muted">TOTP URI</span>
              <MaskedValueField
                small
                value={token.otpauthUri}
                maskedText="otpauth://totp/••••••••••••••••••••"
                secondsLeft={uriSecondsLeft}
                copied={copiedField === 'uri'}
                onToggleReveal={() => toggle(setUriSecondsLeft)}
                onCopy={() => handleCopy(token.otpauthUri, 'uri', 'TOTP URI')}
              />
            </div>

            {qrMatrix && (
              <div className="flex flex-col items-center gap-1.5 rounded-lg border border-default bg-white p-2.5">
                <svg
                  viewBox={`0 0 ${qrMatrix.length + 4} ${qrMatrix.length + 4}`}
                  className="h-28 w-28"
                  shapeRendering="crispEdges"
                  aria-label="TOTP QR code"
                >
                  <rect
                    x="0"
                    y="0"
                    width={qrMatrix.length + 4}
                    height={qrMatrix.length + 4}
                    fill="#ffffff"
                  />
                  {qrMatrix.map((row, rIdx) =>
                    row.map((cell, cIdx) =>
                      cell ? (
                        <rect
                          key={`${rIdx}-${cIdx}`}
                          x={cIdx + 2}
                          y={rIdx + 2}
                          width={1}
                          height={1}
                          fill="#111413"
                        />
                      ) : null
                    )
                  )}
                </svg>
                <span className="font-mono text-[11px] text-neutral-600">
                  Auto-hides in {qrSecondsLeft}s
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer Actions */}
      <div className="flex items-center justify-between pt-2 border-t border-subtle">
        <button
          type="button"
          onClick={() => onRequestRemove(token)}
          className="inline-flex items-center justify-center gap-1.5 rounded-md border border-default bg-elevated px-2.5 py-1 text-xs font-medium text-danger hover:border-strong transition-colors cursor-pointer"
        >
          <Trash size={13} weight="duotone" />
          <span className="leading-none">Remove</span>
        </button>

        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center justify-center rounded-md bg-primary hover:bg-primary-container text-on-primary px-3.5 py-1 text-xs font-semibold transition-colors cursor-pointer"
        >
          Done
        </button>
      </div>
    </div>
  );
};
