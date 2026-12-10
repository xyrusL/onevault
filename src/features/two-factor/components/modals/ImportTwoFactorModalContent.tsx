import React, { useMemo, useRef, useState } from 'react';
import { CheckCircle, UploadSimple, WarningCircle } from '@phosphor-icons/react';
import { twoFactorService } from '../../services/two-factor.service';
import type { ParsedImportToken, TwoFactorTokenItem } from '../../types/two-factor.types';
import { parseTwoFactorImportText } from '../../utils/two-factor-import-export.utils';

interface ImportTwoFactorModalContentProps {
  existingTokens: TwoFactorTokenItem[];
  onImportTokens: (tokens: ParsedImportToken[]) => Promise<number>;
  onClose: () => void;
}

export const ImportTwoFactorModalContent: React.FC<
  ImportTwoFactorModalContentProps
> = ({ existingTokens, onImportTokens, onClose }) => {
  const [rawText, setRawText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [importedCount, setImportedCount] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const existingSecrets = useMemo(
    () => new Set(existingTokens.map((t) => t.secret.replace(/\s+/g, '').toUpperCase())),
    [existingTokens]
  );

  const parsed = useMemo(() => {
    if (!rawText.trim()) return [];
    return parseTwoFactorImportText(rawText);
  }, [rawText]);

  const newItems = useMemo(
    () => parsed.filter((item) => !existingSecrets.has(item.secret)),
    [parsed, existingSecrets]
  );

  const duplicateCount = parsed.length - newItems.length;

  const handleFile = async (file: File) => {
    setError(null);
    try {
      if (file.type.startsWith('image/')) {
        const qrData = await twoFactorService.decodeQrImageFile(file);
        setRawText((prev) => (prev ? `${prev}\n${qrData}` : qrData));
      } else {
        const text = await file.text();
        setRawText(text);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read import file.');
    }
  };

  const handleImport = async () => {
    if (newItems.length === 0 || isImporting) return;
    setError(null);
    setIsImporting(true);
    try {
      const count = await onImportTokens(newItems);
      setImportedCount(count);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div className="space-y-3.5">
      <p className="text-xs text-fg-secondary">
        Import from a <strong>Google Authenticator</strong> export QR image,{' '}
        <strong>Aegis</strong> JSON, <strong>2FAS</strong> JSON, or{' '}
        <code className="font-mono">otpauth://</code> links.
      </p>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,.json,.txt"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void handleFile(file);
        }}
        className="hidden"
      />

      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const file = e.dataTransfer.files?.[0];
          if (file) void handleFile(file);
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
        className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-default hover:border-strong bg-elevated/30 hover:bg-elevated/60 px-4 py-4 text-xs font-medium text-fg-primary cursor-pointer"
      >
        <UploadSimple size={16} weight="duotone" />
        <span>Drop Google Auth QR image or Aegis / 2FAS JSON file</span>
      </div>

      <div className="space-y-1">
        <label htmlFor="import-2fa-text" className="block text-xs font-medium text-fg-secondary">
          Or paste migration URI / JSON / otpauth:// lines
        </label>
        <textarea
          id="import-2fa-text"
          rows={4}
          value={rawText}
          onChange={(e) => {
            setRawText(e.target.value);
            setImportedCount(null);
          }}
          placeholder="otpauth-migration://offline?data=... or Aegis / 2FAS JSON"
          className="w-full rounded-md border border-default bg-input px-2.5 py-2 font-mono text-xs text-fg-primary placeholder:text-fg-placeholder focus:border-focus focus:outline-none"
        />
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-default bg-elevated px-3 py-2 text-xs text-danger">
          <WarningCircle size={15} weight="fill" className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {importedCount !== null ? (
        <div className="flex items-center gap-2 rounded-lg border border-primary/40 bg-primary/10 px-3 py-2.5 text-xs font-medium text-primary">
          <CheckCircle size={16} weight="fill" className="shrink-0" />
          <span>Imported {importedCount} authenticators into your vault.</span>
        </div>
      ) : parsed.length > 0 ? (
        <div className="rounded-lg border border-default bg-surface-container px-3 py-2.5 text-xs space-y-1">
          <div className="font-semibold text-fg-primary">
            Found {parsed.length} {parsed.length === 1 ? 'account' : 'accounts'}
          </div>
          <div className="text-fg-secondary">
            Ready to import: <strong>{newItems.length}</strong>
            {duplicateCount > 0 && (
              <span className="text-fg-muted"> · {duplicateCount} already in vault (skipped)</span>
            )}
          </div>
        </div>
      ) : null}

      <div className="flex items-center justify-end gap-2 pt-2 border-t border-subtle">
        <button
          type="button"
          onClick={onClose}
          className="rounded-md border border-default bg-elevated px-3 py-1.5 text-xs font-medium text-fg-secondary hover:text-fg-primary cursor-pointer"
        >
          {importedCount !== null ? 'Done' : 'Cancel'}
        </button>
        {importedCount === null && (
          <button
            type="button"
            disabled={newItems.length === 0 || isImporting}
            onClick={() => void handleImport()}
            className="rounded-md bg-primary hover:bg-primary-container text-on-primary px-3.5 py-1.5 text-xs font-semibold disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
          >
            {isImporting ? 'Importing…' : `Import (${newItems.length})`}
          </button>
        )}
      </div>
    </div>
  );
};
