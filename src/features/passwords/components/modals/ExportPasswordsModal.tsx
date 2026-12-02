import React, { useEffect, useState } from 'react';
import { DownloadSimple, Warning } from '@phosphor-icons/react';
import { OneVaultLogo } from '../../../../shared/components/brand/OneVaultLogo';
import { CustomSelect, SelectOption } from '../../../../shared/components/forms';
import { TwoFactorIssuerIcon } from '../../../two-factor/components/TwoFactorIssuerIcon';
import {
  BaseModal,
  ModalAlert,
  ModalButton,
} from '../../../../shared/components/modals';
import type { ExportFormat, PasswordCredential } from '../../types/passwords.types';
import {
  exportCredentialsToFormat,
  triggerFileDownload,
} from '../../utils/password-import-export.utils';

interface ExportPasswordsModalProps {
  isOpen: boolean;
  credentials: PasswordCredential[];
  onClose: () => void;
  onVerifyPassword: (password: string) => Promise<boolean>;
}

const EXPORT_FORMAT_OPTIONS: SelectOption<ExportFormat>[] = [
  {
    value: 'ovault',
    label: 'OneVault Encrypted (.ovault · AES-GCM-256)',
    badge: 'Encrypted',
    icon: <OneVaultLogo size="sm" className="!h-3.5 !w-3.5" />,
  },
  {
    value: 'edge-csv',
    label: 'Microsoft Edge (.csv)',
    icon: <TwoFactorIssuerIcon issuer="edge" size="sm" />,
  },
  {
    value: 'chrome-csv',
    label: 'Google Chrome / Brave (.csv)',
    icon: <TwoFactorIssuerIcon issuer="chrome" size="sm" />,
  },
  {
    value: 'google-csv',
    label: 'Google Password Manager (.csv)',
    icon: <TwoFactorIssuerIcon issuer="google" size="sm" />,
  },
  {
    value: 'firefox-csv',
    label: 'Firefox Lockwise (.csv)',
    icon: <TwoFactorIssuerIcon issuer="firefox" size="sm" />,
  },
  {
    value: '1password-csv',
    label: '1Password (.csv)',
    icon: <TwoFactorIssuerIcon issuer="1password" size="sm" />,
  },
  {
    value: 'bitwarden-json',
    label: 'Bitwarden (.json)',
    icon: <TwoFactorIssuerIcon issuer="bitwarden" size="sm" />,
  },
  {
    value: 'bitwarden-csv',
    label: 'Bitwarden (.csv)',
    icon: <TwoFactorIssuerIcon issuer="bitwarden" size="sm" />,
  },
  {
    value: 'icloud-csv',
    label: 'Apple iCloud Keychain (.csv)',
    icon: <TwoFactorIssuerIcon issuer="apple" size="sm" />,
  },
  {
    value: 'keepass-csv',
    label: 'KeePass (.csv)',
    icon: <TwoFactorIssuerIcon issuer="keepass" size="sm" />,
  },
];

export const ExportPasswordsModal: React.FC<ExportPasswordsModalProps> = ({
  isOpen,
  credentials,
  onClose,
  onVerifyPassword,
}) => {
  const [format, setFormat] = useState<ExportFormat>('ovault');
  const [masterPassword, setMasterPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setMasterPassword('');
    setErrorMsg(null);
  }, [isOpen]);

  const handleExport = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!masterPassword) {
      setErrorMsg('Please enter your master password to authorize export.');
      return;
    }

    setIsExporting(true);
    try {
      const verified = await onVerifyPassword(masterPassword);
      if (!verified) {
        setErrorMsg('Invalid master password.');
        return;
      }

      const { filename, content, mimeType } = await exportCredentialsToFormat(
        credentials,
        format,
        masterPassword
      );
      triggerFileDownload(filename, content, mimeType);
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Master password verification failed.'
      );
    } finally {
      setIsExporting(false);
    }
  };

  const isPlaintextExport = format !== 'ovault';

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={onClose}
      title="Export Vault"
      subtitle="Master password authorization required"
      iconTone="tertiary"
      icon={<DownloadSimple size={15} weight="bold" />}
      maxWidthClass="max-w-lg"
      footer={
        <>
          <ModalButton variant="secondary" onClick={onClose} disabled={isExporting}>
            Cancel
          </ModalButton>
          <ModalButton
            variant="primary"
            type="submit"
            form="export-vault-form"
            disabled={isExporting || credentials.length === 0}
          >
            {isExporting
              ? 'Exporting...'
              : `Export ${credentials.length} Logins`}
          </ModalButton>
        </>
      }
    >
      <form id="export-vault-form" onSubmit={(e) => void handleExport(e)} className="space-y-3">
        {errorMsg && <ModalAlert tone="error">{errorMsg}</ModalAlert>}

        <div className="flex flex-col gap-1">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-fg-muted">
            Export Format
          </span>
          <CustomSelect
            value={format}
            options={EXPORT_FORMAT_OPTIONS}
            onChange={(val) => setFormat(val)}
          />
        </div>

        {isPlaintextExport && (
          <ModalAlert
            tone="warning"
            icon={<Warning size={14} weight="fill" />}
            title="Plaintext Export Warning"
          >
            Unencrypted {format.endsWith('json') ? 'JSON' : 'CSV'} exposes plaintext passwords. Delete the file immediately after importing.
          </ModalAlert>
        )}

        <label className="flex flex-col gap-1">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-fg-muted">
            Confirm Master Password
          </span>
          <input
            type="password"
            value={masterPassword}
            onChange={(e) => setMasterPassword(e.target.value)}
            placeholder="Enter master password to authorize export"
            required
            className="rounded-md bg-surface-lowest border border-default px-3 py-1.5 font-mono text-xs text-fg-primary focus:border-focus focus:outline-none"
          />
        </label>
      </form>
    </BaseModal>
  );
};
