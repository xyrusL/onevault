import React, { useEffect, useState } from 'react';
import { CheckCircle, CloudArrowUp, Scan, UploadSimple } from '@phosphor-icons/react';
import { OneVaultLogo } from '../../../../shared/components/brand/OneVaultLogo';
import { CustomSelect, SelectOption } from '../../../../shared/components/forms';
import { TwoFactorIssuerIcon } from '../../../two-factor/components/TwoFactorIssuerIcon';
import {
  BaseModal,
  ModalAlert,
  ModalButton,
  ModalSection,
} from '../../../../shared/components/modals';
import type {
  BulkImportResult,
  DuplicateMode,
  ImportSourceFormat,
  ParsedImportCredential,
} from '../../types/passwords.types';
import {
  detectImportFormat,
  parseImportedCredentials,
} from '../../utils/password-import-export.utils';

interface ImportPasswordsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImport: (
    items: ParsedImportCredential[],
    duplicateMode: DuplicateMode
  ) => Promise<BulkImportResult>;
}

const SOURCE_OPTIONS: SelectOption<ImportSourceFormat>[] = [
  {
    value: 'auto',
    label: 'Auto-detect from file',
    badge: 'Auto',
    icon: <Scan size={14} weight="duotone" className="text-primary" />,
  },
  {
    value: 'google',
    label: 'Google Password Manager (.csv)',
    icon: <TwoFactorIssuerIcon issuer="google" size="sm" />,
  },
  {
    value: 'chrome',
    label: 'Google Chrome / Brave (.csv)',
    icon: <TwoFactorIssuerIcon issuer="chrome" size="sm" />,
  },
  {
    value: 'edge',
    label: 'Microsoft Edge (.csv)',
    icon: <TwoFactorIssuerIcon issuer="edge" size="sm" />,
  },
  {
    value: 'firefox',
    label: 'Firefox Lockwise (.csv)',
    icon: <TwoFactorIssuerIcon issuer="firefox" size="sm" />,
  },
  {
    value: '1password',
    label: '1Password (.csv)',
    icon: <TwoFactorIssuerIcon issuer="1password" size="sm" />,
  },
  {
    value: 'bitwarden',
    label: 'Bitwarden (.json / .csv)',
    icon: <TwoFactorIssuerIcon issuer="bitwarden" size="sm" />,
  },
  {
    value: 'icloud',
    label: 'Apple iCloud Keychain (.csv)',
    icon: <TwoFactorIssuerIcon issuer="apple" size="sm" />,
  },
  {
    value: 'keepass',
    label: 'KeePass (.csv)',
    icon: <TwoFactorIssuerIcon issuer="keepass" size="sm" />,
  },
  {
    value: 'ovault',
    label: 'OneVault Encrypted (.ovault)',
    icon: <OneVaultLogo size="sm" className="!h-3.5 !w-3.5" />,
  },
];

export const ImportPasswordsModal: React.FC<ImportPasswordsModalProps> = ({
  isOpen,
  onClose,
  onImport,
}) => {
  const [sourceFormat, setSourceFormat] = useState<ImportSourceFormat>('auto');
  const [detectedLabel, setDetectedLabel] = useState<string | null>(null);
  const [detectedFormat, setDetectedFormat] =
    useState<Exclude<ImportSourceFormat, 'auto'> | null>(null);
  const [duplicateMode, setDuplicateMode] = useState<DuplicateMode>('skip');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [rawContent, setRawContent] = useState<string>('');
  const [ovaultPassword, setOvaultPassword] = useState('');
  const [parsedItems, setParsedItems] = useState<ParsedImportCredential[] | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isImporting, setIsImporting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setSourceFormat('auto');
    setDetectedLabel(null);
    setDetectedFormat(null);
    setSelectedFile(null);
    setRawContent('');
    setOvaultPassword('');
    setParsedItems(null);
    setIsDragging(false);
    setErrorMsg(null);
  }, [isOpen]);

  const isOvault =
    sourceFormat === 'ovault' ||
    (sourceFormat === 'auto' && detectedFormat === 'ovault') ||
    Boolean(selectedFile?.name.toLowerCase().endsWith('.ovault'));

  const processFileContent = async (
    file: File,
    content: string,
    formatToUse: ImportSourceFormat
  ) => {
    const detected = detectImportFormat(content, file.name);
    setDetectedFormat(detected.format);
    setDetectedLabel(detected.label);

    const effectiveFormat = formatToUse === 'auto' ? detected.format : formatToUse;
    if (effectiveFormat === 'ovault') {
      setParsedItems(null);
      return;
    }

    try {
      const items = await parseImportedCredentials(content, file.name, formatToUse);
      setParsedItems(items);
      setErrorMsg(null);
    } catch (err) {
      setParsedItems(null);
      setErrorMsg(err instanceof Error ? err.message : 'Unable to parse file.');
    }
  };

  const handleFileChange = async (file: File | null) => {
    if (!file) return;
    setSelectedFile(file);
    setErrorMsg(null);
    const text = await file.text();
    setRawContent(text);
    await processFileContent(file, text, sourceFormat);
  };

  const handleFormatChange = (nextFormat: ImportSourceFormat) => {
    setSourceFormat(nextFormat);
    if (selectedFile && rawContent) {
      void processFileContent(selectedFile, rawContent, nextFormat);
    }
  };

  const handleImportSubmit = async () => {
    if (!selectedFile || !rawContent) {
      setErrorMsg('Please select a CSV, JSON, or .ovault file to import.');
      return;
    }

    setErrorMsg(null);
    setIsImporting(true);
    try {
      const items =
        parsedItems ??
        (await parseImportedCredentials(
          rawContent,
          selectedFile.name,
          sourceFormat,
          ovaultPassword
        ));

      if (items.length === 0) {
        setErrorMsg('No valid credentials found in the selected file.');
        return;
      }

      await onImport(items, duplicateMode);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={onClose}
      title="Import Passwords"
      subtitle="Client-side parsing before encrypted vault sync"
      iconTone="secondary"
      icon={<UploadSimple size={15} weight="bold" />}
      maxWidthClass="max-w-lg"
      footer={
        <>
          <ModalButton variant="secondary" onClick={onClose} disabled={isImporting}>
            Cancel
          </ModalButton>
          <ModalButton
            variant="primary"
            onClick={() => void handleImportSubmit()}
            disabled={isImporting || !selectedFile}
          >
            {isImporting
              ? 'Importing...'
              : parsedItems
                ? `Import ${parsedItems.length} Logins`
                : 'Import to Vault'}
          </ModalButton>
        </>
      }
    >
      <div className="space-y-3">
        {errorMsg && <ModalAlert tone="error">{errorMsg}</ModalAlert>}

        <div className="flex flex-col gap-1">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-fg-muted">
            Source Format
          </span>
          <CustomSelect
            value={sourceFormat}
            options={SOURCE_OPTIONS}
            onChange={handleFormatChange}
          />
        </div>

        <label
          htmlFor="import-passwords-file"
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const dropped = e.dataTransfer.files?.[0] ?? null;
            void handleFileChange(dropped);
          }}
          className={`cursor-pointer bg-surface-lowest border border-dashed rounded-md p-5 flex flex-col items-center justify-center gap-1.5 text-center transition-colors ${
            isDragging
              ? 'border-primary bg-on-primary/20'
              : 'border-default hover:border-primary'
          }`}
        >
          <CloudArrowUp size={22} weight="duotone" className="text-secondary" />
          <span className="text-xs font-semibold text-fg-primary">
            {selectedFile
              ? selectedFile.name
              : 'Drop CSV, JSON, or .ovault file here, or click to browse'}
          </span>
          <span className="font-mono text-[11px] text-fg-muted">
            Automatically detects format &amp; parses locally
          </span>
          <input
            id="import-passwords-file"
            type="file"
            accept=".csv,.json,.ovault"
            onChange={(e) => void handleFileChange(e.target.files?.[0] ?? null)}
            className="sr-only"
          />
        </label>

        {isOvault && (
          <label className="flex flex-col gap-1">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-fg-muted">
              Archive Master Password
            </span>
            <input
              type="password"
              value={ovaultPassword}
              onChange={(e) => setOvaultPassword(e.target.value)}
              placeholder="Enter password used to encrypt this .ovault file"
              className="rounded-md bg-surface-lowest border border-default px-3 py-1.5 font-mono text-xs text-fg-primary focus:border-focus focus:outline-none"
            />
          </label>
        )}

        <ModalSection className="flex items-center justify-between gap-2 py-2">
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle size={15} weight="fill" className="text-primary shrink-0" />
            <span className="font-mono text-[11px] text-fg-primary truncate">
              {parsedItems
                ? `${parsedItems.length} credentials ready to import`
                : isOvault && selectedFile
                  ? 'Encrypted archive detected — enter password to unlock'
                  : 'Schema ready: name, url, username, password, note'}
            </span>
          </div>
          <span className="font-mono text-[10px] font-semibold text-primary shrink-0">
            {detectedLabel ?? 'Auto-detect'}
          </span>
        </ModalSection>

        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-fg-muted">
            Duplicates
          </span>
          <div className="inline-flex rounded-md border border-default bg-surface-lowest p-0.5">
            <button
              type="button"
              onClick={() => setDuplicateMode('skip')}
              className={`px-2.5 py-1 rounded-sm font-mono text-[11px] font-medium cursor-pointer ${
                duplicateMode === 'skip'
                  ? 'bg-fg-primary text-canvas'
                  : 'text-fg-secondary hover:text-fg-primary'
              }`}
            >
              Skip existing
            </button>
            <button
              type="button"
              onClick={() => setDuplicateMode('overwrite')}
              className={`px-2.5 py-1 rounded-sm font-mono text-[11px] font-medium cursor-pointer ${
                duplicateMode === 'overwrite'
                  ? 'bg-fg-primary text-canvas'
                  : 'text-fg-secondary hover:text-fg-primary'
              }`}
            >
              Overwrite
            </button>
          </div>
        </div>
      </div>
    </BaseModal>
  );
};
