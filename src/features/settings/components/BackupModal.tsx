import React, { useEffect, useMemo, useState } from 'react';
import {
  CaretDown,
  CaretRight,
  CheckCircle,
  CircleNotch,
  CloudArrowDown,
  Eye,
  EyeSlash,
  ShieldCheck,
  Warning,
  WarningCircle,
} from '@phosphor-icons/react';
import { CustomCheckbox } from '../../../shared/components/forms';
import { BaseModal, ModalAlert, ModalButton } from '../../../shared/components/modals';
import {
  encryptVault,
  exportToCsv,
  scorePassphraseStrength,
  verifyBackupArchive,
} from '../services/backup-crypto';
import { preferencesService } from '../services/preferences.service';
import { settingsService } from '../services/settings.service';
import type { BackupFormat, VaultExportData, VaultStats } from '../types/settings.types';

interface BackupModalProps {
  isOpen: boolean;
  onClose: () => void;
  stats: VaultStats | null;
}

type BackupMode = 'ovault' | 'plain';
type PlainSubFormat = 'json' | 'csv';

interface IncludeGroups {
  passwords: boolean;
  mail: boolean;
  domains: boolean;
  dns: boolean;
  twoFactor: boolean;
  passkeys: boolean;
  notes: boolean;
}

function formatApproxSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

function buildDefaultFilename(ext: BackupFormat): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  return `onevault-backup-${yyyy}-${mm}-${dd}-${hh}${min}.${ext}`;
}

export const BackupModal: React.FC<BackupModalProps> = ({
  isOpen,
  onClose,
  stats,
}) => {
  const [include, setInclude] = useState<IncludeGroups>({
    passwords: true,
    mail: true,
    domains: true,
    dns: true,
    twoFactor: true,
    passkeys: true,
    notes: true,
  });
  const [mode, setMode] = useState<BackupMode>('ovault');
  const [plainSubFormat, setPlainSubFormat] = useState<PlainSubFormat>('json');

  // Encrypted backup passphrase
  const [passphrase, setPassphrase] = useState('');
  const [confirmPassphrase, setConfirmPassphrase] = useState('');
  const [showPassphrase, setShowPassphrase] = useState(false);
  const [showSiteKeySection, setShowSiteKeySection] = useState(false);
  const [useSiteKeyOnly, setUseSiteKeyOnly] = useState(false);

  // Plain export master password verification
  const [masterPassword, setMasterPassword] = useState('');
  const [showMasterPassword, setShowMasterPassword] = useState(false);

  const [filename, setFilename] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Post-creation & verification state
  const [createdCount, setCreatedCount] = useState<number | null>(null);
  const [createdPayload, setCreatedPayload] = useState<string | null>(null);
  const [createdPassphrase, setCreatedPassphrase] = useState<string | undefined>(undefined);
  const [isVerifying, setIsVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const activeExt: BackupFormat = mode === 'ovault' ? 'ovault' : plainSubFormat;

  useEffect(() => {
    if (isOpen) {
      setInclude({
        passwords: true,
        mail: true,
        domains: true,
        dns: true,
        twoFactor: true,
        passkeys: true,
        notes: true,
      });
      setMode('ovault');
      setPlainSubFormat('json');
      setPassphrase('');
      setConfirmPassphrase('');
      setShowPassphrase(false);
      setShowSiteKeySection(false);
      setUseSiteKeyOnly(false);
      setMasterPassword('');
      setShowMasterPassword(false);
      setFilename(buildDefaultFilename('ovault'));
      setIsProcessing(false);
      setErrorMsg(null);
      setCreatedCount(null);
      setCreatedPayload(null);
      setCreatedPassphrase(undefined);
      setIsVerifying(false);
      setVerifyResult(null);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    setFilename((prev) => {
      if (!prev) return buildDefaultFilename(activeExt);
      return prev.replace(/\.(ovault|json|csv)$/i, `.${activeExt}`);
    });
  }, [activeExt, isOpen]);

  const counts = useMemo(() => {
    const passwords = stats?.passwordCredentials ?? 0;
    const mail = (stats?.mailAccounts ?? 0) + (stats?.mailMessages ?? 0);
    const domainsDisplay =
      stats?.domainsCount ?? (stats?.customDomains ?? 0) + (stats?.mailSubdomains ?? 0);
    const dnsRecords = stats?.domainDnsRecords ?? 0;
    const twoFactor = stats?.twoFactorTokens ?? 0;
    const passkeys = stats?.passkeys ?? 0;
    const notes = (stats?.notes ?? 0) + (stats?.noteFolders ?? 0);

    const selectedTotal =
      (include.passwords ? passwords : 0) +
      (include.mail ? mail : 0) +
      (include.domains ? domainsDisplay : 0) +
      (include.dns ? dnsRecords : 0) +
      (include.twoFactor ? twoFactor : 0) +
      (include.passkeys ? passkeys : 0) +
      (include.notes ? notes : 0);

    const estBytes =
      (include.passwords ? passwords * 5120 : 0) +
      (include.mail ? mail * 5500 : 0) +
      (include.domains ? domainsDisplay * 1024 : 0) +
      (include.dns ? dnsRecords * 8000 : 0) +
      (include.passkeys ? passkeys * 16384 : 0) +
      (include.twoFactor ? twoFactor * 12288 : 0) +
      (include.notes ? notes * 4096 : 0);

    return {
      passwords,
      mail,
      domainsDisplay,
      dnsRecords,
      twoFactor,
      passkeys,
      notes,
      selectedTotal,
      estBytes,
    };
  }, [stats, include]);

  const strength = scorePassphraseStrength(passphrase);

  const anySelected = Object.values(include).some(Boolean);

  const filterCollections = (raw: VaultExportData): VaultExportData => {
    const filtered: Record<string, any[]> = {};
    const nextCounts: Record<string, number> = {};
    let total = 0;

    const addIf = (enabled: boolean, keys: string[]) => {
      if (!enabled) return;
      for (const k of keys) {
        const rows = raw.collections[k];
        if (Array.isArray(rows)) {
          filtered[k] = rows;
          nextCounts[k] = rows.length;
          total += rows.length;
        }
      }
    };

    addIf(include.passwords, ['passwordCredentials']);
    addIf(include.mail, ['mailAccounts', 'mailMessages', 'mailSubdomains']);
    addIf(include.domains, ['customDomains']);
    addIf(include.dns, ['domainDnsRecords']);
    addIf(include.twoFactor, ['twoFactorTokens']);
    addIf(include.passkeys, ['passkeys']);
    addIf(include.notes, ['notes', 'noteFolders']);

    return {
      ...raw,
      counts: { ...nextCounts, total },
      collections: filtered,
    };
  };

  const handleStartBackup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!anySelected) {
      setErrorMsg('Select at least one collection to include.');
      return;
    }

    if (mode === 'ovault' && !useSiteKeyOnly) {
      if (!passphrase.trim()) {
        setErrorMsg('Enter a passphrase to encrypt this backup.');
        return;
      }
      if (passphrase.length < 6) {
        setErrorMsg('Passphrase should be at least 6 characters.');
        return;
      }
      if (passphrase !== confirmPassphrase) {
        setErrorMsg('Passphrase and confirmation do not match.');
        return;
      }
    }

    if (mode === 'plain') {
      if (!masterPassword) {
        setErrorMsg('Enter your master password to authorize a plain unencrypted export.');
        return;
      }
    }

    try {
      setIsProcessing(true);

      if (mode === 'plain') {
        const ok = await settingsService.verifyMasterPassword(masterPassword);
        if (!ok) {
          throw new Error('Master password is incorrect.');
        }
      }

      const rawVault = await settingsService.exportVaultData();
      const filteredVault = filterCollections(rawVault);
      const recordCount = filteredVault.counts.total ?? 0;

      let fileContent = '';
      let mimeType = 'application/json';
      let usedPass: string | undefined;

      if (mode === 'ovault') {
        usedPass = useSiteKeyOnly ? undefined : passphrase.trim();
        fileContent = await encryptVault(filteredVault, usedPass, 'ovault');
        mimeType = 'application/octet-stream';
      } else if (plainSubFormat === 'csv') {
        fileContent = exportToCsv(filteredVault);
        mimeType = 'text/csv;charset=utf-8;';
      } else {
        fileContent = JSON.stringify(filteredVault, null, 2);
        mimeType = 'application/json';
      }

      const blob = new Blob([fileContent], { type: mimeType });
      const downloadUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = filename.trim() || buildDefaultFilename(activeExt);
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(downloadUrl);

      preferencesService.recordBackupCompleted(recordCount, activeExt);
      setCreatedCount(recordCount);
      setCreatedPayload(fileContent);
      setCreatedPassphrase(usedPass);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to create backup.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleVerifyBackup = async () => {
    if (!createdPayload) return;
    try {
      setIsVerifying(true);
      setVerifyResult(null);
      const verified = await verifyBackupArchive(createdPayload, createdPassphrase);
      setVerifyResult({
        ok: true,
        message: `Verified · Decrypted and checked ${verified.recordCount} records (0 errors).`,
      });
    } catch (err: any) {
      setVerifyResult({
        ok: false,
        message: err.message || 'Verification failed.',
      });
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={isProcessing ? () => {} : onClose}
      title="Create backup"
      subtitle="Export your vault locally with client-side encryption"
      icon={<CloudArrowDown size={17} weight="duotone" />}
      iconTone="primary"
      maxWidthClass="max-w-xl"
      footer={
        createdCount !== null ? (
          <div className="flex items-center justify-between gap-2 w-full">
            <button
              type="button"
              onClick={handleVerifyBackup}
              disabled={isVerifying}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-default bg-surface-container hover:bg-surface-high text-xs font-semibold text-fg-primary transition-colors cursor-pointer disabled:opacity-50"
            >
              {isVerifying ? (
                <>
                  <CircleNotch size={13} className="animate-spin" />
                  <span>Verifying...</span>
                </>
              ) : (
                <>
                  <ShieldCheck size={14} className="text-primary" />
                  <span>Verify</span>
                </>
              )}
            </button>

            <ModalButton variant="primary" onClick={onClose}>
              Done
            </ModalButton>
          </div>
        ) : (
          <>
            <ModalButton variant="secondary" onClick={onClose} disabled={isProcessing}>
              Cancel
            </ModalButton>
            <ModalButton
              variant="primary"
              type="submit"
              form="create-backup-form"
              disabled={isProcessing || !anySelected}
            >
              {isProcessing ? (
                <>
                  <CircleNotch size={14} className="animate-spin" />
                  <span>Creating...</span>
                </>
              ) : (
                <span>Create backup</span>
              )}
            </ModalButton>
          </>
        )
      }
    >
      {createdCount !== null ? (
        <div className="space-y-4">
          <ModalAlert tone="success" icon={<CheckCircle size={16} weight="fill" />}>
            <span className="font-semibold">
              Backup created · {createdCount} records
            </span>
          </ModalAlert>

          <p className="text-xs text-fg-secondary">
            Saved as <span className="font-mono text-fg-primary">{filename}</span>. Click{' '}
            <strong>Verify</strong> to test-open the exported file and confirm it can be restored cleanly.
          </p>

          {verifyResult && (
            <ModalAlert
              tone={verifyResult.ok ? 'success' : 'error'}
              icon={
                verifyResult.ok ? (
                  <CheckCircle size={15} weight="fill" />
                ) : (
                  <WarningCircle size={15} weight="fill" />
                )
              }
            >
              <span className="text-xs">{verifyResult.message}</span>
            </ModalAlert>
          )}
        </div>
      ) : (
        <form id="create-backup-form" onSubmit={handleStartBackup} className="space-y-2">
          {errorMsg && (
            <ModalAlert tone="error" icon={<WarningCircle size={15} weight="fill" />}>
              {errorMsg}
            </ModalAlert>
          )}

          {/* Include Section: proportional bar + compact pill toggles with sizes */}
          {(() => {
            const items: Array<{
              key: keyof IncludeGroups;
              label: string;
              count: number;
              bytes: number;
              dotClass: string;
              barClass: string;
            }> = [
              { key: 'passwords', label: 'Passwords', count: counts.passwords, bytes: counts.passwords * 5120, dotClass: 'bg-primary', barClass: 'bg-primary' },
              { key: 'mail', label: 'Mail', count: counts.mail, bytes: counts.mail * 5500, dotClass: 'bg-cyan-400', barClass: 'bg-cyan-400' },
              { key: 'domains', label: 'Domains', count: counts.domainsDisplay, bytes: counts.domainsDisplay * 1024, dotClass: 'bg-violet-400', barClass: 'bg-violet-400' },
              { key: 'dns', label: 'DNS', count: counts.dnsRecords, bytes: counts.dnsRecords * 8000, dotClass: 'bg-fuchsia-400', barClass: 'bg-fuchsia-400' },
              { key: 'passkeys', label: 'Passkeys', count: counts.passkeys, bytes: counts.passkeys * 16384, dotClass: 'bg-blue-400', barClass: 'bg-blue-400' },
              { key: 'twoFactor', label: '2FA', count: counts.twoFactor, bytes: counts.twoFactor * 12288, dotClass: 'bg-amber-400', barClass: 'bg-amber-400' },
              { key: 'notes', label: 'Notes', count: counts.notes, bytes: counts.notes * 4096, dotClass: 'bg-fg-muted', barClass: 'bg-fg-muted' },
            ];

            return (
              <div className="rounded-md bg-surface-container border border-default p-2 space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-fg-primary">Include</span>
                  <span className="font-mono text-fg-secondary tabular-nums">
                    {counts.selectedTotal} records · {formatApproxSize(counts.estBytes)}
                  </span>
                </div>

                {/* Proportional storage bar */}
                <div className="h-1.5 w-full rounded-full overflow-hidden flex bg-surface-lowest gap-px">
                  {counts.selectedTotal > 0 ? (
                    items
                      .filter((it) => include[it.key] && it.count > 0)
                      .map((it) => (
                        <div
                          key={it.key}
                          className={`h-full ${it.barClass} transition-all duration-200`}
                          style={{ width: `${(it.count / counts.selectedTotal) * 100}%` }}
                          title={`${it.label}: ${it.count} (${formatApproxSize(it.bytes)})`}
                        />
                      ))
                  ) : (
                    <div className="h-full w-full bg-surface-high" />
                  )}
                </div>

                {/* Compact pill toggles */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1">
                  {items.map((it) => {
                    const checked = include[it.key];
                    return (
                      <button
                        key={it.key}
                        type="button"
                        disabled={isProcessing}
                        aria-pressed={checked}
                        onClick={() =>
                          setInclude((p) => ({ ...p, [it.key]: !p[it.key] }))
                        }
                        className={`flex items-center justify-between gap-1.5 px-2 py-1 rounded-md border text-[11px] transition-colors cursor-pointer disabled:opacity-50 ${
                          checked
                            ? 'border-default bg-surface-lowest text-fg-primary'
                            : 'border-subtle bg-surface-lowest/40 text-fg-muted opacity-55 hover:opacity-80'
                        }`}
                      >
                        <span className="flex items-center gap-1.5 min-w-0 truncate">
                          <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${it.dotClass}`} />
                          <span className="truncate font-medium">{it.label}</span>
                        </span>
                        <span className="font-mono tabular-nums text-[10px] text-fg-secondary shrink-0">
                          {it.count} · {formatApproxSize(it.bytes)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {/* Format Selection: 2-column side-by-side */}
          <div className="space-y-1">
            <div className="text-[11px] font-semibold text-fg-primary">Format</div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              <label
                className={`flex items-start gap-2 px-2.5 py-2 rounded-md border cursor-pointer transition-colors ${
                  mode === 'ovault'
                    ? 'border-primary bg-on-primary/25'
                    : 'border-default bg-surface-lowest hover:bg-surface-container/60'
                }`}
              >
                <input
                  type="radio"
                  name="backup-format-mode"
                  checked={mode === 'ovault'}
                  onChange={() => setMode('ovault')}
                  className="mt-0.5 accent-primary shrink-0"
                />
                <div className="min-w-0 flex-1 text-xs">
                  <div className="font-semibold text-fg-primary truncate leading-tight">
                    OneVault (.ovault)
                  </div>
                  <div className="text-[11px] text-fg-secondary mt-0.5 leading-tight">
                    Encrypted (AES-256)
                  </div>
                </div>
              </label>

              <label
                className={`flex items-start gap-2 px-2.5 py-2 rounded-md border cursor-pointer transition-colors ${
                  mode === 'plain'
                    ? 'border-tertiary bg-on-tertiary/20'
                    : 'border-default bg-surface-lowest hover:bg-surface-container/60'
                }`}
              >
                <input
                  type="radio"
                  name="backup-format-mode"
                  checked={mode === 'plain'}
                  onChange={() => setMode('plain')}
                  className="mt-0.5 accent-primary shrink-0"
                />
                <div className="min-w-0 flex-1 text-xs">
                  <div className="flex items-center justify-between gap-1.5 leading-tight">
                    <span className="font-semibold text-fg-primary flex items-center gap-1 truncate">
                      <span>Plain JSON, CSV</span>
                      <Warning size={11} weight="fill" className="text-tertiary shrink-0" />
                    </span>

                    {mode === 'plain' && (
                      <div className="inline-flex rounded-sm border border-default bg-surface-lowest p-0.5 shrink-0">
                        {(['json', 'csv'] as PlainSubFormat[]).map((sub) => (
                          <button
                            key={sub}
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              setPlainSubFormat(sub);
                            }}
                            className={`px-1.5 py-0.5 rounded-xs font-mono text-[10px] uppercase cursor-pointer ${
                              plainSubFormat === sub
                                ? 'bg-fg-primary text-canvas font-semibold'
                                : 'text-fg-secondary hover:text-fg-primary'
                            }`}
                          >
                            {sub}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="text-[11px] text-fg-secondary mt-0.5 leading-tight">
                    Unencrypted
                  </div>
                </div>
              </label>
            </div>
          </div>

          {/* Encryption Passphrase (for .ovault) OR Master Password (for Plain) */}
          {mode === 'ovault' ? (
            <div className="rounded-md bg-surface-container border border-default p-2 space-y-1.5">
              {!useSiteKeyOnly && (
                <>
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-semibold text-fg-primary">
                      Passphrase
                    </label>
                    <span className="font-mono text-[11px] text-fg-secondary flex items-center gap-1.5">
                      <span className="inline-flex gap-0.5">
                        {[1, 2, 3, 4].map((bar) => (
                          <span
                            key={bar}
                            className={`h-1.5 w-1.5 rounded-xs ${
                              bar <= strength.score
                                ? strength.score >= 3
                                  ? 'bg-primary'
                                  : strength.score === 2
                                    ? 'bg-tertiary'
                                    : 'bg-error'
                                : 'bg-surface-high'
                            }`}
                          />
                        ))}
                      </span>
                      <span>{strength.label}</span>
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    <div className="relative">
                      <input
                        type={showPassphrase ? 'text' : 'password'}
                        value={passphrase}
                        onChange={(e) => setPassphrase(e.target.value)}
                        disabled={isProcessing}
                        placeholder="Enter passphrase"
                        autoComplete="new-password"
                        className="w-full px-2.5 pr-7 py-1 rounded-md bg-surface-lowest border border-default text-xs text-fg-primary font-mono focus:border-focus focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassphrase((p) => !p)}
                        className="absolute inset-y-0 right-0 pr-2 flex items-center text-fg-muted hover:text-fg-primary cursor-pointer"
                      >
                        {showPassphrase ? <EyeSlash size={12} /> : <Eye size={12} />}
                      </button>
                    </div>

                    <input
                      type={showPassphrase ? 'text' : 'password'}
                      value={confirmPassphrase}
                      onChange={(e) => setConfirmPassphrase(e.target.value)}
                      disabled={isProcessing}
                      placeholder="Confirm passphrase"
                      autoComplete="new-password"
                      className="w-full px-2.5 py-1 rounded-md bg-surface-lowest border border-default text-xs text-fg-primary font-mono focus:border-focus focus:outline-none"
                    />
                  </div>

                  <p className="text-[10px] text-fg-muted">
                    Cannot be recovered if lost.
                  </p>
                </>
              )}

              {/* Collapsed Site Key Option */}
              <div className="pt-1 border-t border-subtle">
                <button
                  type="button"
                  onClick={() => setShowSiteKeySection((p) => !p)}
                  className="inline-flex items-center gap-1 text-[11px] text-fg-muted hover:text-fg-primary cursor-pointer"
                >
                  {showSiteKeySection ? <CaretDown size={11} /> : <CaretRight size={11} />}
                  <span>Use site key only (not recommended)</span>
                </button>

                {showSiteKeySection && (
                  <div className="mt-1.5 space-y-1 pl-2.5 border-l border-default">
                    <CustomCheckbox
                      checked={useSiteKeyOnly}
                      onChange={setUseSiteKeyOnly}
                      disabled={isProcessing}
                      label="Lock with this OneVault deployment's site key instead of a passphrase"
                    />
                    <p className="text-[10px] text-tertiary">
                      If this OneVault deployment is lost, a site-key backup cannot be decrypted on a new server.
                    </p>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              <div className="flex items-start gap-2 rounded-md border border-tertiary/35 bg-on-tertiary/45 px-2.5 py-2 text-[11px] leading-snug text-fg-primary">
                <Warning size={13} weight="fill" className="text-tertiary shrink-0 mt-0.5" />
                <span>
                  This {plainSubFormat.toUpperCase()} file is NOT encrypted. Anyone with access to it can read your secrets in plain text.
                </span>
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-fg-primary">
                  Confirm master password
                </label>
                <div className="relative">
                  <input
                    type={showMasterPassword ? 'text' : 'password'}
                    value={masterPassword}
                    onChange={(e) => setMasterPassword(e.target.value)}
                    disabled={isProcessing}
                    placeholder="Enter your master password to authorize plain export"
                    autoComplete="current-password"
                    className="w-full px-2.5 pr-7 py-1 rounded-md bg-surface-lowest border border-default text-xs text-fg-primary font-mono focus:border-focus focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowMasterPassword((p) => !p)}
                    className="absolute inset-y-0 right-0 pr-2 flex items-center text-fg-muted hover:text-fg-primary cursor-pointer"
                  >
                    {showMasterPassword ? <EyeSlash size={12} /> : <Eye size={12} />}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* File name */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-1.5">
            <label className="text-[11px] font-semibold text-fg-primary whitespace-nowrap shrink-0">
              File name
            </label>
            <input
              type="text"
              value={filename}
              onChange={(e) => setFilename(e.target.value)}
              disabled={isProcessing}
              placeholder="onevault-backup-YYYY-MM-DD-HHmm.ovault"
              className="w-full px-2.5 py-1 rounded-md bg-surface-lowest border border-default text-xs text-fg-primary font-mono focus:border-focus focus:outline-none"
            />
          </div>
        </form>
      )}
    </BaseModal>
  );
};
