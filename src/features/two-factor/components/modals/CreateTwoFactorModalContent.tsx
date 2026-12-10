import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as OTPAuth from 'otpauth';
import {
  ArrowsInSimple,
  ArrowsOutSimple,
  Camera,
  CaretDown,
  CaretRight,
  Check,
  CheckCircle,
  Copy,
  Key,
  LinkSimple,
  QrCode,
  UploadSimple,
  WarningCircle,
} from '@phosphor-icons/react';
import { CustomSelect, type SelectOption } from '../../../../shared/components/forms';
import type { PasswordCredential } from '../../../passwords/types/passwords.types';
import { twoFactorService } from '../../services/two-factor.service';
import type {
  CreateTwoFactorPayload,
  TwoFactorInputMethod,
  TwoFactorTokenItem,
} from '../../types/two-factor.types';
import {
  extractCredentialDomain,
  suggestMatchingCredentials,
} from '../../utils/two-factor-coverage.utils';
import { parseGoogleAuthMigrationUri } from '../../utils/two-factor-import-export.utils';
import { resolveIssuerTheme } from '../../utils/two-factor-icon.utils';
import { CameraQrScannerModal } from '../CameraQrScannerModal';
import { TotpCountdownRing } from '../TotpCountdownRing';
import { TwoFactorIssuerIcon } from '../TwoFactorIssuerIcon';

interface CreateTwoFactorModalContentProps {
  nowMs: number;
  credentials: PasswordCredential[];
  initialLinkCredentialId?: string | null;
  onCancel: () => void;
  onCreate: (
    payload: CreateTwoFactorPayload,
    options: {
      linkedCredentialId: string | null;
      note?: string;
    }
  ) => Promise<void>;
  onUseOnceCopied: (rawCode: string, issuerLabel: string) => void;
}

const ALGORITHM_OPTIONS: SelectOption<'SHA1' | 'SHA256' | 'SHA512'>[] = [
  { value: 'SHA1', label: 'SHA1 (Standard)' },
  { value: 'SHA256', label: 'SHA256' },
  { value: 'SHA512', label: 'SHA512' },
];

const DIGITS_OPTIONS: SelectOption<string>[] = [
  { value: '6', label: '6 digits' },
  { value: '8', label: '8 digits' },
];

const PERIOD_OPTIONS: SelectOption<string>[] = [
  { value: '30', label: '30s' },
  { value: '60', label: '60s' },
];

export const CreateTwoFactorModalContent: React.FC<
  CreateTwoFactorModalContentProps
> = ({
  nowMs,
  credentials,
  initialLinkCredentialId = null,
  onCancel,
  onCreate,
  onUseOnceCopied,
}) => {
  const [method, setMethod] = useState<TwoFactorInputMethod>('qr-image');
  const [isDragging, setIsDragging] = useState(false);
  const [qrFileName, setQrFileName] = useState<string | null>(null);

  const [manualInput, setManualInput] = useState('');
  const [issuerInput, setIssuerInput] = useState('');
  const [labelInput, setLabelInput] = useState('');

  const [algorithm, setAlgorithm] = useState<'SHA1' | 'SHA256' | 'SHA512'>('SHA1');
  const [digits, setDigits] = useState<number>(6);
  const [period, setPeriod] = useState<number>(30);

  const [linkedCredentialId, setLinkedCredentialId] = useState<string>(
    initialLinkCredentialId || ''
  );
  const [hasManualLinkChoice, setHasManualLinkChoice] = useState<boolean>(
    Boolean(initialLinkCredentialId)
  );

  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showOptionalMeta, setShowOptionalMeta] = useState(false);
  const [note, setNote] = useState('');
  const [isNoteExpanded, setIsNoteExpanded] = useState(false);

  const [decodedToken, setDecodedToken] = useState<TwoFactorTokenItem | null>(null);
  const [copiedLive, setCopiedLive] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isCameraOpen, setIsCameraOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const issuerRef = useRef<HTMLInputElement>(null);
  const noteRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = noteRef.current;
    if (!el) return;
    if (isNoteExpanded) {
      el.style.height = '136px';
      return;
    }
    el.style.height = 'auto';
    el.style.height = `${Math.min(Math.max(34, el.scrollHeight), 96)}px`;
  }, [note, isNoteExpanded]);

  const applyDetectedToken = useCallback((token: TwoFactorTokenItem) => {
    setDecodedToken(token);
    setAlgorithm(token.algorithm);
    setDigits(token.digits);
    setPeriod(token.period);
    if (token.issuer) setIssuerInput(token.issuer);
    if (token.label) setLabelInput(token.label);
  }, []);

  const processQrFile = useCallback(
    async (file: File) => {
      setErrorMessage(null);
      setQrFileName(file.name);
      try {
        const rawQrData = await twoFactorService.decodeQrImageFile(file);
        if (rawQrData.trim().startsWith('otpauth-migration://')) {
          const batch = parseGoogleAuthMigrationUri(rawQrData);
          if (batch.length === 0) {
            throw new Error('No TOTP accounts found in migration QR.');
          }
          const first = batch[0];
          const parsed = twoFactorService.parseOtpInput(
            first.otpauthUri,
            first.issuer === 'Unknown' ? '' : first.issuer,
            first.label
          );
          applyDetectedToken(parsed);
          if (batch.length > 1) {
            setErrorMessage(
              `This Google Authenticator export contains ${batch.length} accounts. Loaded the first one here — use ⋯ → Import to import all ${batch.length} at once.`
            );
          }
          return;
        }
        const token = twoFactorService.parseOtpInput(rawQrData);
        applyDetectedToken(token);
      } catch (err) {
        setDecodedToken(null);
        setErrorMessage(
          err instanceof Error ? err.message : 'Unable to decode QR code image.'
        );
      }
    },
    [applyDetectedToken]
  );

  const handleManualInputChange = useCallback(
    (value: string) => {
      setManualInput(value);
      setErrorMessage(null);

      const trimmed = value.trim();
      if (trimmed.length < 8) {
        setDecodedToken(null);
        return;
      }

      try {
        const parsed = twoFactorService.parseOtpInput(trimmed);
        applyDetectedToken(parsed);
      } catch {
        // Fallback for non-standard/partial secret inputs via generateFromRawInput
        const preview = twoFactorService.generateFromRawInput(trimmed, Date.now());
        if (preview) {
          const synthetic: TwoFactorTokenItem = {
            id: 'preview',
            issuer: preview.issuer,
            label: preview.label,
            secret: preview.cleanSecret,
            algorithm: preview.algorithm,
            digits: preview.digits,
            period: preview.period,
            otpauthUri: '',
            createdDate: '',
            createdTime: '',
          };
          setDecodedToken(synthetic);
          setAlgorithm(preview.algorithm);
          setDigits(preview.digits);
          setPeriod(preview.period);
          if (preview.issuer) setIssuerInput(preview.issuer);
          if (preview.label) setLabelInput(preview.label);
        } else {
          setDecodedToken(null);
        }
      }
    },
    [applyDetectedToken]
  );

  // Global paste listener anywhere inside the modal
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (items) {
        for (let i = 0; i < items.length; i++) {
          const item = items[i];
          if (item.type.startsWith('image/')) {
            const file = item.getAsFile();
            if (file) {
              e.preventDefault();
              setMethod('qr-image');
              void processQrFile(file);
              return;
            }
          }
        }
      }

      const activeTag = document.activeElement?.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;

      const text = e.clipboardData?.getData('text/plain')?.trim();
      if (text && (text.toLowerCase().startsWith('otpauth://') || /^[A-Z2-7\s-]{16,}$/i.test(text))) {
        e.preventDefault();
        setMethod('manual-url');
        handleManualInputChange(text);
      }
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [processQrFile, handleManualInputChange]);

  const handleCameraDetected = useCallback(
    (token: TwoFactorTokenItem) => {
      setErrorMessage(null);
      applyDetectedToken(token);
      setIsCameraOpen(false);
    },
    [applyDetectedToken]
  );

  // Build effective preview token using current Advanced overrides
  const effectiveToken = useMemo<TwoFactorTokenItem | null>(() => {
    if (!decodedToken) return null;
    try {
      const secretObj = OTPAuth.Secret.fromBase32(
        decodedToken.secret.replace(/\s+/g, '').toUpperCase()
      );
      const effectiveIssuer = issuerInput.trim() || decodedToken.issuer.trim();
      const effectiveLabel = labelInput.trim() || decodedToken.label.trim();
      const totp = new OTPAuth.TOTP({
        issuer: effectiveIssuer || undefined,
        label: effectiveLabel || 'Account',
        algorithm,
        digits,
        period,
        secret: secretObj,
      });
      return {
        ...decodedToken,
        issuer: effectiveIssuer,
        label: effectiveLabel,
        algorithm,
        digits,
        period,
        otpauthUri: totp.toString(),
      };
    } catch {
      return decodedToken;
    }
  }, [decodedToken, issuerInput, labelInput, algorithm, digits, period]);

  const livePreview = useMemo(() => {
    if (!effectiveToken) return null;
    return twoFactorService.generateLiveCode(effectiveToken, nowMs);
  }, [effectiveToken, nowMs]);

  const suggestedCredentials = useMemo(
    () =>
      suggestMatchingCredentials(
        issuerInput || decodedToken?.issuer || '',
        labelInput || decodedToken?.label || '',
        credentials,
        false
      ),
    [issuerInput, labelInput, decodedToken, credentials]
  );

  // Auto-suggest top unlinked match when detected
  useEffect(() => {
    if (hasManualLinkChoice || initialLinkCredentialId) return;
    if (!decodedToken) return;
    const topUnlinked = suggestedCredentials.find((c) => !c.linkedTwoFactorId);
    if (topUnlinked) {
      const issuerLower = (issuerInput || decodedToken.issuer || '').toLowerCase();
      const siteLower = topUnlinked.siteName.toLowerCase();
      const hostLower = extractCredentialDomain(topUnlinked);
      if (
        issuerLower &&
        (siteLower.includes(issuerLower) || hostLower.includes(issuerLower))
      ) {
        setLinkedCredentialId(topUnlinked.id);
      }
    }
  }, [
    decodedToken,
    suggestedCredentials,
    hasManualLinkChoice,
    initialLinkCredentialId,
    issuerInput,
  ]);

  const linkOptions = useMemo<SelectOption<string>[]>(() => {
    const opts: SelectOption<string>[] = [
      { value: '', label: "Don't link yet" },
    ];
    for (const cred of suggestedCredentials) {
      const domain = extractCredentialDomain(cred);
      const userPart = cred.username ? ` · ${cred.username}` : '';
      const linkedTag = cred.linkedTwoFactorId ? ' (already has 2FA)' : '';
      opts.push({
        value: cred.id,
        label: `${domain || cred.siteName}${userPart}${linkedTag}`,
      });
    }
    return opts;
  }, [suggestedCredentials]);

  const handleMethodChange = (next: TwoFactorInputMethod) => {
    setMethod(next);
    setErrorMessage(null);
    if (next === 'camera' && !decodedToken) {
      setIsCameraOpen(true);
    }
  };

  const handleCopyLiveCode = () => {
    if (!livePreview) return;
    navigator.clipboard.writeText(livePreview.rawCode).catch(() => {});
    setCopiedLive(true);
    window.setTimeout(() => setCopiedLive(false), 1400);
  };

  const handleUseOnce = () => {
    if (!livePreview) return;
    const label = issuerInput.trim() || decodedToken?.issuer || '2FA Preview';
    onUseOnceCopied(livePreview.rawCode, label);
  };

  const canSave = Boolean(effectiveToken && effectiveToken.secret);
  const isMissingIssuer = Boolean(decodedToken && !issuerInput.trim());

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    if (!effectiveToken) return;

    const finalIssuer = issuerInput.trim() || effectiveToken.issuer.trim() || 'Unknown';
    const finalLabel = labelInput.trim() || effectiveToken.label.trim() || 'Account';

    try {
      setIsSubmitting(true);
      await onCreate(
        {
          issuer: finalIssuer,
          label: finalLabel,
          secret: effectiveToken.secret,
          algorithm: effectiveToken.algorithm,
          digits: effectiveToken.digits,
          period: effectiveToken.period,
          otpauthUri: effectiveToken.otpauthUri,
        },
        {
          linkedCredentialId: linkedCredentialId || null,
          note: note.trim() || undefined,
        }
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to save authenticator.');
      setIsSubmitting(false);
    }
  };

  const tabs: Array<{ id: TwoFactorInputMethod; label: string; icon: React.ReactNode }> = [
    { id: 'qr-image', label: 'QR image', icon: <QrCode size={13} weight="duotone" /> },
    { id: 'camera', label: 'Camera', icon: <Camera size={13} weight="duotone" /> },
    { id: 'manual-url', label: 'Key or URL', icon: <Key size={13} weight="duotone" /> },
  ];

  const previewTheme = resolveIssuerTheme(issuerInput || decodedToken?.issuer || '');

  return (
    <form onSubmit={handleSubmit} className="space-y-2.5">
      {/* Segmented Tabs (not a dropdown) */}
      <div
        role="tablist"
        aria-label="Add authenticator method"
        className="grid grid-cols-3 gap-1 rounded-lg border border-default bg-surface-lowest p-1"
      >
        {tabs.map((tab) => {
          const active = method === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => handleMethodChange(tab.id)}
              className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                active
                  ? 'bg-surface-low text-fg-primary shadow-xs border border-default'
                  : 'text-fg-secondary hover:text-fg-primary'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg bg-elevated border border-default px-3 py-2 text-xs font-medium text-danger"
        >
          <WarningCircle size={15} weight="fill" className="shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Method A: QR Image Dropzone (visible immediately) */}
      {method === 'qr-image' && (
        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void processQrFile(file);
            }}
            className="hidden"
          />
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const file = e.dataTransfer.files?.[0];
              if (file) void processQrFile(file);
            }}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`flex flex-col items-center justify-center rounded-xl border border-dashed p-3 text-center transition-all duration-150 cursor-pointer ${
              isDragging
                ? 'border-focus bg-elevated scale-[0.99]'
                : decodedToken
                ? 'border-primary/50 bg-primary/5'
                : 'border-default bg-elevated/30 hover:bg-elevated/60 hover:border-strong'
            }`}
          >
            <div className="mb-1.5 flex h-8 w-8 items-center justify-center rounded-lg bg-surface-solid border border-default text-fg-primary">
              {decodedToken ? (
                <CheckCircle size={17} weight="duotone" className="text-primary" />
              ) : (
                <UploadSimple size={17} weight="duotone" />
              )}
            </div>
            <p className="text-xs font-medium text-fg-primary">
              {qrFileName
                ? `Loaded: ${qrFileName}`
                : 'Drop a QR image here, or paste a screenshot (Ctrl+V)'}
            </p>
            <p className="mt-0.5 text-[11px] text-fg-muted">
              Click to browse · Paste works anywhere in this dialog
            </p>
          </div>
        </div>
      )}

      {/* Method B: Camera */}
      {method === 'camera' && (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-default bg-elevated/30 p-3 text-center">
          <p className="text-xs font-medium text-fg-primary">
            {decodedToken
              ? '2FA QR code scanned successfully'
              : 'Scan 2FA QR code with your device camera'}
          </p>
          <button
            type="button"
            onClick={() => setIsCameraOpen(true)}
            className="mt-2.5 inline-flex items-center gap-1.5 rounded-md border border-default bg-elevated px-3 py-1.5 text-xs font-medium text-fg-primary hover:border-strong cursor-pointer"
          >
            <Camera size={14} weight="duotone" />
            <span>{decodedToken ? 'Scan Again' : 'Open Camera Scanner'}</span>
          </button>
        </div>
      )}

      {/* Method C: Key or URL */}
      {method === 'manual-url' && (
        <div className="space-y-1.5">
          <label htmlFor="otp-manual-url" className="block text-xs font-medium text-fg-secondary">
            Secret key or otpauth:// URL
          </label>
          <div className="relative flex items-center">
            <span className="pointer-events-none absolute left-3 inline-flex items-center justify-center text-fg-muted">
              <Key size={14} weight="duotone" />
            </span>
            <input
              id="otp-manual-url"
              type="text"
              autoFocus
              value={manualInput}
              onChange={(e) => handleManualInputChange(e.target.value)}
              placeholder="Paste secret key (e.g. JBSWY3DPEHPK3PXP) or otpauth://totp/..."
              spellCheck={false}
              autoComplete="off"
              className="w-full rounded-md bg-input hover:bg-input-hover focus:bg-surface-solid pl-8 pr-3 py-2 font-mono text-xs text-fg-primary placeholder:text-fg-placeholder border border-default focus:border-focus focus:outline-none"
            />
          </div>
        </div>
      )}

      {/* Live Detected Code Card (appears immediately once secret parses) */}
      {livePreview && effectiveToken && (
        <div className="rounded-xl border border-primary/35 bg-surface-container p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md border p-1 ${previewTheme.bg} ${previewTheme.border} ${previewTheme.text}`}
              >
                <TwoFactorIssuerIcon issuer={issuerInput || effectiveToken.issuer} size="sm" />
              </div>
              <div className="flex items-center gap-1.5 min-w-0 text-xs font-semibold text-fg-primary">
                {issuerInput.trim() ? (
                  <span className="truncate">{issuerInput.trim()}</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => issuerRef.current?.focus()}
                    className="inline-flex items-center rounded bg-surface-high px-1.5 py-0.5 text-[11px] font-medium text-fg-secondary hover:text-fg-primary cursor-pointer"
                  >
                    Unknown
                  </button>
                )}
                {(labelInput.trim() || effectiveToken.label) && (
                  <>
                    <span className="text-fg-muted">·</span>
                    <span className="font-mono font-normal text-fg-secondary truncate">
                      {labelInput.trim() || effectiveToken.label}
                    </span>
                  </>
                )}
              </div>
            </div>

            <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-semibold text-primary shrink-0">
              <span className="h-1.5 w-1.5 rounded-full bg-primary" />
              Detected
            </span>
          </div>

          <div className="flex items-center justify-between gap-2.5 rounded-lg bg-surface-lowest border border-default px-2.5 py-2">
            <div className="min-w-0">
              <div className="text-[11px] text-fg-muted leading-none mb-1">Live code</div>
              <div className="flex items-center gap-2.5">
                <span className="font-mono text-xl font-bold tracking-[0.14em] text-fg-primary tabular-nums leading-none">
                  {livePreview.formattedCode}
                </span>
                <button
                  type="button"
                  onClick={handleCopyLiveCode}
                  className="inline-flex items-center gap-1 rounded border border-default bg-surface-low px-2 py-1 text-[11px] font-medium text-fg-secondary hover:text-fg-primary cursor-pointer"
                >
                  {copiedLive ? (
                    <>
                      <Check size={11} weight="bold" className="text-primary" />
                      <span className="text-primary">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy size={11} />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
              {livePreview.remainingSeconds <= 5 && (
                <div className="mt-1 font-mono text-[11px] text-fg-muted tabular-nums">
                  Next: {livePreview.nextFormattedCode}
                </div>
              )}
            </div>

            <TotpCountdownRing
              remainingSeconds={livePreview.remainingSeconds}
              progressPercent={livePreview.progressPercent}
              size="md"
            />
          </div>

          <p className="text-[11px] text-fg-muted">
            Enter this code on the site to finish setting up 2FA.
          </p>
        </div>
      )}

      {/* Service & Account */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-1">
            <label htmlFor="otp-issuer" className="block text-xs font-medium text-fg-secondary">
              Service
            </label>
            {isMissingIssuer && (
              <span className="rounded bg-surface-high px-1.5 py-0.5 text-[10px] font-medium text-fg-muted leading-none">
                Unknown
              </span>
            )}
          </div>
          <input
            ref={issuerRef}
            id="otp-issuer"
            type="text"
            value={issuerInput}
            onChange={(e) => setIssuerInput(e.target.value)}
            placeholder="e.g. GitHub"
            className="w-full rounded-md bg-input hover:bg-input-hover focus:bg-surface-solid px-2.5 py-1.5 text-xs text-fg-primary placeholder:text-fg-placeholder border border-default focus:border-focus focus:outline-none"
          />
        </div>

        <div className="space-y-1">
          <label htmlFor="otp-label" className="block text-xs font-medium text-fg-secondary">
            Account
          </label>
          <input
            id="otp-label"
            type="text"
            value={labelInput}
            onChange={(e) => setLabelInput(e.target.value)}
            placeholder="e.g. username or email"
            className="w-full rounded-md bg-input hover:bg-input-hover focus:bg-surface-solid px-2.5 py-1.5 text-xs text-fg-primary placeholder:text-fg-placeholder border border-default focus:border-focus focus:outline-none"
          />
        </div>
      </div>

      {/* Link to login */}
      {credentials.length > 0 && (
        <div className="space-y-1">
          <label className="block text-xs font-medium text-fg-secondary">
            Link to login
          </label>
          <CustomSelect<string>
            value={linkedCredentialId}
            options={linkOptions}
            onChange={(val) => {
              setHasManualLinkChoice(true);
              setLinkedCredentialId(val);
            }}
            icon={<LinkSimple size={13} weight="bold" />}
          />
        </div>
      )}

      {/* Collapsible Advanced */}
      <div className="rounded-lg border border-default bg-surface-lowest/60">
        <button
          type="button"
          onClick={() => setShowAdvanced((prev) => !prev)}
          className="w-full flex items-center justify-between px-3 py-2 text-xs text-fg-secondary hover:text-fg-primary cursor-pointer"
        >
          <span className="inline-flex items-center gap-1.5 font-medium">
            {showAdvanced ? <CaretDown size={12} weight="bold" /> : <CaretRight size={12} weight="bold" />}
            <span>Advanced</span>
          </span>
          <span className="font-mono text-[11px] text-fg-muted">
            {algorithm} · {digits} digits · {period}s
          </span>
        </button>

        {showAdvanced && (
          <div className="grid grid-cols-3 gap-2 px-3 pb-3 pt-1 border-t border-subtle">
            <div className="space-y-1">
              <span className="block text-[11px] text-fg-muted">Algorithm</span>
              <CustomSelect<'SHA1' | 'SHA256' | 'SHA512'>
                value={algorithm}
                options={ALGORITHM_OPTIONS}
                onChange={setAlgorithm}
              />
            </div>
            <div className="space-y-1">
              <span className="block text-[11px] text-fg-muted">Digits</span>
              <CustomSelect<string>
                value={String(digits)}
                options={DIGITS_OPTIONS}
                onChange={(v) => setDigits(Number(v) || 6)}
              />
            </div>
            <div className="space-y-1">
              <span className="block text-[11px] text-fg-muted">Period</span>
              <CustomSelect<string>
                value={String(period)}
                options={PERIOD_OPTIONS}
                onChange={(v) => setPeriod(Number(v) || 30)}
              />
            </div>
          </div>
        )}
      </div>

      {/* Collapsible Recovery codes and note */}
      <div className="rounded-lg border border-default bg-surface-lowest/60">
        <button
          type="button"
          onClick={() => setShowOptionalMeta((prev) => !prev)}
          className="w-full flex items-center justify-between px-3 py-2 text-xs text-fg-secondary hover:text-fg-primary cursor-pointer"
        >
          <span className="inline-flex items-center gap-1.5 font-medium">
            {showOptionalMeta ? <CaretDown size={12} weight="bold" /> : <CaretRight size={12} weight="bold" />}
            <span>Note (optional)</span>
          </span>
        </button>

        {showOptionalMeta && (
          <div className="space-y-2.5 px-3 pb-3 pt-1 border-t border-subtle">
            <div className="space-y-1">
              <label htmlFor="otp-note" className="block text-[11px] text-fg-muted">
                Note
              </label>
              <div className="relative">
                <textarea
                  ref={noteRef}
                  id="otp-note"
                  rows={1}
                  value={note}
                  maxLength={500}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="What is this account for?"
                  className="w-full rounded-md border border-default bg-input pl-2.5 pr-8 py-1.5 text-xs text-fg-primary placeholder:text-fg-placeholder focus:border-focus focus:outline-none resize-none leading-relaxed overflow-y-auto"
                />
                <button
                  type="button"
                  onClick={() => setIsNoteExpanded((prev) => !prev)}
                  title={isNoteExpanded ? 'Compact note' : 'Expand note'}
                  className="absolute right-1.5 top-1.5 p-1 rounded text-fg-muted hover:text-fg-primary cursor-pointer"
                >
                  {isNoteExpanded ? <ArrowsInSimple size={12} /> : <ArrowsOutSimple size={12} />}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Footer Actions */}
      <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-subtle">
        <button
          type="button"
          onClick={onCancel}
          disabled={isSubmitting}
          className="inline-flex items-center justify-center rounded-md border border-default bg-elevated px-3 py-1.5 text-xs font-medium text-fg-secondary hover:text-fg-primary disabled:opacity-50 cursor-pointer"
        >
          Cancel
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!canSave || isSubmitting}
            onClick={handleUseOnce}
            title="Copy the live code without saving this authenticator"
            className="inline-flex items-center justify-center rounded-md border border-default bg-surface-container hover:bg-surface-high px-3 py-1.5 text-xs font-medium text-fg-primary disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
          >
            Use once
          </button>

          <button
            type="submit"
            disabled={!canSave || isSubmitting}
            className="inline-flex items-center justify-center rounded-md bg-primary hover:bg-primary-container text-on-primary px-3.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
          >
            {isSubmitting ? 'Saving…' : 'Save 2FA'}
          </button>
        </div>
      </div>

      <CameraQrScannerModal
        isOpen={isCameraOpen}
        onClose={() => setIsCameraOpen(false)}
        onDetected={handleCameraDetected}
      />
    </form>
  );
};
