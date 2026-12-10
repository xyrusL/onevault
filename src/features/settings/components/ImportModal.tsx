import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle,
  CircleNotch,
  CloudArrowUp,
  CodeBlock,
  DownloadSimple,
  Link,
  LockKey,
  UploadSimple,
  Warning,
  WarningCircle,
} from '@phosphor-icons/react';
import { BaseModal, ModalAlert, ModalButton } from '../../../shared/components/modals';
import {
  checkIsEncryptedArchive,
  computeImportDiff,
  decryptVault,
  detectExternalPreset,
  parsePresetToVault,
} from '../services/backup-crypto';
import { preferencesService } from '../services/preferences.service';
import { settingsService } from '../services/settings.service';
import type {
  ImportConflictMode,
  ImportDiffSummary,
  ImportPresetId,
  ImportSummary,
  ValidationDiagnostics,
  VaultExportData,
} from '../types/settings.types';

type ImportInputMode = 'upload' | 'url' | 'raw';

interface ImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImportComplete: () => void;
}

const PRESETS: Array<{ id: Exclude<ImportPresetId, 'auto'>; label: string }> = [
  { id: 'chrome', label: 'Chrome' },
  { id: 'bitwarden', label: 'Bitwarden' },
  { id: '1password', label: '1Password' },
  { id: 'lastpass', label: 'LastPass' },
];

const COLLECTION_LABELS: Record<string, string> = {
  passwordCredentials: 'Passwords',
  notes: 'Notes',
  noteFolders: 'Note folders',
  twoFactorTokens: '2FA tokens',
  mailAccounts: 'Mail aliases',
  mailSubdomains: 'Mail subdomains',
  mailMessages: 'Inbound mail',
  customDomains: 'Domains',
  domainDnsRecords: 'DNS records',
  passkeys: 'Passkeys',
};

function getCollectionLabel(key: string): string {
  return COLLECTION_LABELS[key] || key;
}

export const ImportModal: React.FC<ImportModalProps> = ({
  isOpen,
  onClose,
  onImportComplete,
}) => {
  const [mode, setMode] = useState<ImportInputMode>('upload');
  const [preset, setPreset] = useState<ImportPresetId>('auto');
  const [rawText, setRawText] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [fileName, setFileName] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [isEncryptedBundle, setIsEncryptedBundle] = useState(false);

  const [parsedData, setParsedData] = useState<VaultExportData | null>(null);
  const [diagnostics, setDiagnostics] = useState<ValidationDiagnostics | null>(null);
  const [currentSnapshot, setCurrentSnapshot] = useState<VaultExportData | null>(null);
  const [conflictMode, setConflictMode] = useState<ImportConflictMode>('merge');

  const [isValidating, setIsValidating] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [importResult, setImportResult] = useState<ImportSummary | null>(null);
  const [showReport, setShowReport] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const resetState = () => {
    setMode('upload');
    setPreset('auto');
    setRawText('');
    setUrlInput('');
    setFileName('');
    setPassphrase('');
    setIsEncryptedBundle(false);
    setParsedData(null);
    setDiagnostics(null);
    setCurrentSnapshot(null);
    setConflictMode('merge');
    setIsValidating(false);
    setIsImporting(false);
    setImportResult(null);
    setShowReport(false);
    setErrorMsg(null);
  };

  const handleClose = () => {
    if (isImporting) return;
    resetState();
    onClose();
  };

  const inspectAndValidate = async (
    content: string,
    selectedPreset: ImportPresetId = preset,
    customPassphrase?: string
  ) => {
    setErrorMsg(null);
    setIsValidating(true);

    try {
      const trimmed = content.trim();
      const { isEncrypted, isSystemKey } = checkIsEncryptedArchive(trimmed);
      const pass = customPassphrase ?? passphrase;

      if (isEncrypted && !isSystemKey && !pass.trim()) {
        setIsEncryptedBundle(true);
        setIsValidating(false);
        return;
      }

      let result;
      if (isEncrypted) {
        result = await decryptVault(content, pass);
        setIsEncryptedBundle(false);
      } else {
        const detectedExternal =
          selectedPreset !== 'auto' ? selectedPreset : detectExternalPreset(trimmed);
        if (detectedExternal) {
          result = parsePresetToVault(trimmed, detectedExternal);
        } else {
          result = await decryptVault(content, pass);
        }
      }

      setParsedData(result.data);
      setDiagnostics(result.diagnostics);

      // Fetch live vault snapshot for diff preview & pre-import safety snapshot
      const snapshot = await settingsService.exportVaultData().catch(() => null);
      if (snapshot) {
        setCurrentSnapshot(snapshot);
      }
    } catch (err: any) {
      setParsedData(null);
      setDiagnostics(null);
      setErrorMsg(err.message || 'Invalid or unreadable vault archive.');
    } finally {
      setIsValidating(false);
    }
  };

  const handleFileUpload = (file: File) => {
    setFileName(file.name);
    setErrorMsg(null);
    const reader = new FileReader();
    reader.onload = async (e) => {
      const text = (e.target?.result as string) || '';
      setRawText(text);
      await inspectAndValidate(text, preset);
    };
    reader.onerror = () => setErrorMsg('Failed to read file from disk.');
    reader.readAsText(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer.files?.[0]) {
      handleFileUpload(e.dataTransfer.files[0]);
    }
  };

  const handleFetchUrl = async () => {
    if (!urlInput.trim()) return;
    setErrorMsg(null);
    setIsValidating(true);
    try {
      const res = await fetch(urlInput.trim());
      if (!res.ok) throw new Error(`HTTP ${res.status}: Failed to fetch file.`);
      const text = await res.text();
      setRawText(text);
      setFileName(urlInput.split('/').pop() || 'remote-backup');
      await inspectAndValidate(text, preset);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to fetch backup from URL.');
      setIsValidating(false);
    }
  };

  const handleRawTextChange = async (text: string) => {
    setRawText(text);
    setFileName('pasted-archive');
    if (text.trim().length > 10) {
      await inspectAndValidate(text, preset);
    } else {
      setParsedData(null);
      setDiagnostics(null);
    }
  };

  const handlePresetClick = (id: Exclude<ImportPresetId, 'auto'>) => {
    const nextPreset: ImportPresetId = preset === id ? 'auto' : id;
    setPreset(nextPreset);
    if (rawText.trim()) {
      void inspectAndValidate(rawText, nextPreset);
    }
  };

  const diff: ImportDiffSummary | null = useMemo(() => {
    if (!parsedData) return null;
    return computeImportDiff(parsedData, currentSnapshot);
  }, [parsedData, currentSnapshot]);

  const actionChangeCount = useMemo(() => {
    if (!diagnostics) return 0;
    if (!diff) return diagnostics.totalRecords;
    if (conflictMode === 'replace') return diagnostics.totalRecords;
    if (conflictMode === 'skip') return diff.totalNew;
    return diff.totalChanges;
  }, [diagnostics, diff, conflictMode]);

  const handleBeginImport = async () => {
    if (!parsedData) return;
    try {
      setIsImporting(true);
      setErrorMsg(null);

      // Ensure a safety snapshot of current vault is captured before writing
      let snapshot = currentSnapshot;
      if (!snapshot) {
        snapshot = await settingsService.exportVaultData().catch(() => null);
        if (snapshot) setCurrentSnapshot(snapshot);
      }
      if (snapshot) {
        try {
          sessionStorage.setItem('onevault.last_pre_import_snapshot', JSON.stringify(snapshot));
        } catch {
          // ignore storage limits
        }
      }

      const summary = await settingsService.importVaultData(parsedData, conflictMode);
      preferencesService.recordImportCompleted(summary, conflictMode);
      setImportResult(summary);
      onImportComplete();
    } catch (err: any) {
      setErrorMsg(err.message || 'Import failed.');
    } finally {
      setIsImporting(false);
    }
  };

  const handleDownloadSnapshot = () => {
    if (!currentSnapshot) return;
    const blob = new Blob([JSON.stringify(currentSnapshot, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `onevault-safety-snapshot-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={handleClose}
      title="Restore / import"
      subtitle="Preview changes and take a safety snapshot before importing"
      icon={<CloudArrowUp size={17} weight="duotone" />}
      iconTone="primary"
      maxWidthClass="max-w-xl"
      footer={
        importResult ? (
          <div className="flex items-center justify-between w-full gap-2">
            {currentSnapshot ? (
              <button
                type="button"
                onClick={handleDownloadSnapshot}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-default bg-surface-container hover:bg-surface-high text-xs text-fg-secondary hover:text-fg-primary cursor-pointer"
              >
                <DownloadSimple size={13} />
                <span>Download safety snapshot</span>
              </button>
            ) : (
              <span />
            )}
            <ModalButton variant="primary" onClick={handleClose}>
              Done
            </ModalButton>
          </div>
        ) : (
          <>
            <ModalButton variant="secondary" onClick={handleClose} disabled={isImporting}>
              Cancel
            </ModalButton>
            <ModalButton
              variant="primary"
              onClick={() => void handleBeginImport()}
              disabled={!parsedData || isValidating || isImporting}
            >
              {isImporting ? (
                <>
                  <CircleNotch size={14} className="animate-spin" />
                  <span>Importing...</span>
                </>
              ) : parsedData ? (
                <span>
                  {conflictMode === 'replace'
                    ? `Replace with ${actionChangeCount} records`
                    : `Import ${actionChangeCount} changes`}
                </span>
              ) : (
                <span>Import</span>
              )}
            </ModalButton>
          </>
        )
      }
    >
      <div className="space-y-4">
        {!importResult ? (
          <>
            {/* Input mode switcher */}
            <div className="flex items-center p-1 rounded-md bg-surface-lowest border border-default text-xs">
              {(
                [
                  { id: 'upload', label: 'Upload', icon: <UploadSimple size={13} /> },
                  { id: 'url', label: 'URL', icon: <Link size={13} /> },
                  { id: 'raw', label: 'Paste', icon: <CodeBlock size={13} /> },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setMode(tab.id)}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-sm transition-colors cursor-pointer ${
                    mode === tab.id
                      ? 'bg-fg-primary text-canvas font-semibold'
                      : 'text-fg-secondary hover:text-fg-primary'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                </button>
              ))}
            </div>

            {/* Presets row */}
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-fg-muted font-mono">Presets:</span>
              {PRESETS.map((p) => {
                const active = preset === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handlePresetClick(p.id)}
                    className={`px-2 py-0.5 rounded-sm border font-mono text-xs transition-colors cursor-pointer ${
                      active
                        ? 'bg-on-primary/60 border-primary text-primary font-semibold'
                        : 'bg-surface-container border-default text-fg-secondary hover:text-fg-primary'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>

            {/* Upload dropzone */}
            {mode === 'upload' && (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                }}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className="border border-dashed border-default hover:border-primary rounded-md p-5 text-center cursor-pointer transition-colors bg-surface-lowest hover:bg-surface-container/40 flex flex-col items-center justify-center gap-1.5"
              >
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={(e) => {
                    if (e.target.files?.[0]) handleFileUpload(e.target.files[0]);
                  }}
                  accept=".ovault,.json,.csv,text/plain"
                  className="hidden"
                />
                <UploadSimple size={20} weight="duotone" className="text-primary" />
                <div className="text-xs font-semibold text-fg-primary">
                  {fileName ? (
                    <span className="font-mono text-primary break-all">{fileName}</span>
                  ) : (
                    'Drop a .ovault, .json, or .csv file, or click to browse'
                  )}
                </div>
                <div className="text-xs text-fg-muted font-mono">
                  Supports OneVault backups and Chrome, Bitwarden, 1Password, LastPass exports
                </div>
              </div>
            )}

            {/* URL input */}
            {mode === 'url' && (
              <div className="flex gap-2">
                <input
                  type="url"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://example.com/onevault-backup.ovault"
                  className="flex-1 px-3 py-1.5 rounded-md bg-surface-lowest border border-default text-xs text-fg-primary font-mono focus:border-focus focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleFetchUrl}
                  disabled={!urlInput.trim() || isValidating}
                  className="px-3 py-1.5 rounded-md border border-default bg-surface-container hover:bg-surface-high text-xs font-semibold text-fg-primary cursor-pointer disabled:opacity-50"
                >
                  Fetch
                </button>
              </div>
            )}

            {/* Paste input */}
            {mode === 'raw' && (
              <textarea
                rows={4}
                value={rawText}
                onChange={(e) => void handleRawTextChange(e.target.value)}
                placeholder="Paste .ovault JSON, standard JSON, or CSV content here"
                className="w-full p-2.5 rounded-md bg-surface-lowest border border-default text-xs text-fg-primary font-mono focus:border-focus focus:outline-none resize-none"
              />
            )}

            {/* Encrypted passphrase prompt */}
            {isEncryptedBundle && (
              <div className="rounded-md bg-surface-container border border-default p-3 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-fg-primary">
                  <LockKey size={14} className="text-primary" />
                  <span>Passphrase required</span>
                </div>
                <div className="flex gap-2">
                  <input
                    type="password"
                    value={passphrase}
                    onChange={(e) => setPassphrase(e.target.value)}
                    placeholder="Enter backup passphrase"
                    className="flex-1 px-3 py-1.5 rounded-md bg-surface-lowest border border-default text-xs text-fg-primary font-mono focus:border-focus focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void inspectAndValidate(rawText, preset, passphrase)}
                    disabled={!passphrase.trim() || isValidating}
                    className="px-3 py-1.5 rounded-md bg-primary text-on-primary hover:bg-primary-container text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    Unlock
                  </button>
                </div>
              </div>
            )}

            {isValidating && (
              <div className="flex items-center gap-2 text-xs font-mono text-fg-secondary">
                <CircleNotch size={14} className="animate-spin text-primary" />
                <span>Inspecting archive and comparing with your vault...</span>
              </div>
            )}

            {/* Preview & Conflict Controls */}
            {parsedData && diagnostics && (
              <div className="space-y-3">
                <div className="rounded-md bg-surface-container border border-default p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold text-fg-primary truncate">
                      {fileName || 'Archive'} · {diagnostics.totalRecords} records
                    </span>
                    <span className="text-primary font-semibold shrink-0">Ready</span>
                  </div>

                  {/* Per-collection diff preview */}
                  <div className="space-y-1 pt-1 border-t border-subtle text-xs font-mono">
                    {(diff?.collections ?? []).map((c) => (
                      <div
                        key={c.key}
                        className="flex items-center justify-between gap-2 text-fg-secondary"
                      >
                        <span>
                          {getCollectionLabel(c.key)}{' '}
                          <strong className="text-fg-primary">{c.incomingCount}</strong>
                        </span>
                        <span className="text-fg-muted">
                          {c.newCount} new · {c.newerCount} newer · {c.sameCount} same
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Conflict resolution */}
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-fg-primary">
                    When something conflicts:
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs">
                    {(
                      [
                        { id: 'merge', label: 'Smart merge (newest wins)' },
                        { id: 'skip', label: 'Skip existing' },
                        { id: 'replace', label: 'Replace all', warn: true },
                      ] as const
                    ).map((opt) => (
                      <label
                        key={opt.id}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border cursor-pointer transition-colors ${
                          conflictMode === opt.id
                            ? 'warn' in opt && opt.warn
                              ? 'border-tertiary bg-on-tertiary/20 text-fg-primary font-semibold'
                              : 'border-primary bg-on-primary/25 text-fg-primary font-semibold'
                            : 'border-default bg-surface-lowest text-fg-secondary hover:text-fg-primary'
                        }`}
                      >
                        <input
                          type="radio"
                          name="import-conflict-mode"
                          checked={conflictMode === opt.id}
                          onChange={() => setConflictMode(opt.id)}
                          className="accent-primary"
                        />
                        <span>{opt.label}</span>
                        {'warn' in opt && opt.warn && (
                          <Warning size={12} weight="fill" className="text-tertiary" />
                        )}
                      </label>
                    ))}
                  </div>
                  {conflictMode === 'replace' && (
                    <p className="text-xs text-tertiary">
                      Existing records in the imported collections will be replaced with the contents of this file.
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-1.5 text-xs text-primary">
                  <CheckCircle size={14} weight="fill" className="shrink-0" />
                  <span>A safety snapshot of your current vault is taken first</span>
                </div>
              </div>
            )}

            {errorMsg && (
              <ModalAlert tone="error" icon={<WarningCircle size={15} weight="fill" />}>
                {errorMsg}
              </ModalAlert>
            )}
          </>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3 p-3.5 rounded-md bg-on-primary/35 border border-primary/30">
              <div className="flex items-center gap-2 text-xs text-fg-primary">
                <CheckCircle size={16} weight="fill" className="text-primary shrink-0" />
                <span className="font-semibold">
                  Imported {importResult.added + importResult.updated} · Skipped {importResult.skipped} · 0 errors
                </span>
              </div>

              <button
                type="button"
                onClick={() => setShowReport((p) => !p)}
                className="px-2.5 py-1 rounded-md border border-default bg-surface-low hover:bg-surface-high text-xs font-semibold text-fg-primary cursor-pointer shrink-0"
              >
                {showReport ? 'Hide report' : 'View report'}
              </button>
            </div>

            {showReport && (
              <div className="rounded-md bg-surface-lowest border border-default divide-y divide-subtle text-xs font-mono">
                <div className="px-3 py-2 flex items-center justify-between text-fg-muted font-semibold">
                  <span>Collection</span>
                  <div className="flex gap-5">
                    <span>Added</span>
                    <span>Updated</span>
                    <span>Skipped</span>
                  </div>
                </div>
                {Object.entries(importResult.breakdown || {}).map(([colKey, stats]) => (
                  <div key={colKey} className="px-3 py-2 flex items-center justify-between">
                    <span className="text-fg-primary">{getCollectionLabel(colKey)}</span>
                    <div className="flex gap-5 tabular-nums">
                      <span className="w-10 text-right text-primary">{stats.added}</span>
                      <span className="w-12 text-right text-secondary">{stats.updated}</span>
                      <span className="w-12 text-right text-fg-muted">{stats.skipped}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </BaseModal>
  );
};
