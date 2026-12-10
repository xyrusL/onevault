import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle,
  CircleNotch,
  Copy,
  DownloadSimple,
  Key,
  Warning,
  WarningCircle,
} from '@phosphor-icons/react';
import { BaseModal, ModalAlert, ModalButton, ModalWell } from '../../../../shared/components/modals';
import { CustomCheckbox } from '../../../../shared/components/forms';
import { settingsService } from '../../services/settings.service';
import type { RecoveryKeyResult } from '../../types/settings.types';

interface RecoveryKeyModalProps {
  isOpen: boolean;
  hasExistingKey: boolean;
  onClose: () => void;
  onCreated: (result: RecoveryKeyResult) => void;
}

export const RecoveryKeyModal: React.FC<RecoveryKeyModalProps> = ({
  isOpen,
  hasExistingKey,
  onClose,
  onCreated,
}) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [result, setResult] = useState<RecoveryKeyResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [savedConfirmed, setSavedConfirmed] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setCurrentPassword('');
      setIsGenerating(false);
      setResult(null);
      setCopied(false);
      setSavedConfirmed(false);
      setErrorMsg(null);
    }
  }, [isOpen]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword) {
      setErrorMsg('Enter your current master password to create a recovery key.');
      return;
    }

    try {
      setIsGenerating(true);
      setErrorMsg(null);
      const res = await settingsService.generateRecoveryKey(currentPassword);
      setResult(res);
      onCreated(res);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to generate recovery key.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCopy = () => {
    if (!result) return;
    navigator.clipboard.writeText(result.recoveryKey).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    if (!result) return;
    const text = [
      'OneVault Emergency Recovery Key',
      `Created: ${new Date(result.createdAt).toISOString()}`,
      '',
      `Recovery Key: ${result.recoveryKey}`,
      '',
      'Keep this key offline in a safe place. Anyone with this key can reset your master password.',
    ].join('\n');
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'onevault-recovery-key.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={() => {
        if (!isGenerating && (!result || savedConfirmed)) onClose();
      }}
      title={hasExistingKey ? 'Rotate Recovery Key' : 'Create Recovery Key'}
      subtitle="Emergency fallback if you forget your master password"
      icon={<Key size={17} weight="duotone" />}
      iconTone="primary"
      maxWidthClass="max-w-md"
      footer={
        result ? (
          <ModalButton
            variant="primary"
            disabled={!savedConfirmed}
            onClick={onClose}
          >
            Done
          </ModalButton>
        ) : (
          <>
            <ModalButton variant="secondary" onClick={onClose} disabled={isGenerating}>
              Cancel
            </ModalButton>
            <ModalButton
              variant="primary"
              type="submit"
              form="recovery-key-form"
              disabled={isGenerating || !currentPassword}
            >
              {isGenerating ? (
                <>
                  <CircleNotch size={14} className="animate-spin" />
                  <span>Generating...</span>
                </>
              ) : (
                <span>{hasExistingKey ? 'Replace recovery key' : 'Create recovery key'}</span>
              )}
            </ModalButton>
          </>
        )
      }
    >
      {!result ? (
        <form id="recovery-key-form" onSubmit={handleGenerate} className="space-y-4">
          {hasExistingKey && (
            <ModalAlert tone="warning" icon={<Warning size={15} weight="fill" />}>
              Creating a new recovery key immediately invalidates your previous recovery key.
            </ModalAlert>
          )}

          {errorMsg && (
            <ModalAlert tone="error" icon={<WarningCircle size={15} weight="fill" />}>
              {errorMsg}
            </ModalAlert>
          )}

          <p className="text-xs text-fg-secondary leading-relaxed">
            A recovery key lets you regain access to your account if you forget your master password. Store it offline — we only show it once.
          </p>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-fg-primary">
              Current master password
            </label>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Confirm current master password"
              required
              autoComplete="current-password"
              disabled={isGenerating}
              className="w-full px-3 py-2 rounded-md bg-surface-lowest border border-default text-xs text-fg-primary font-mono focus:border-focus focus:outline-none"
            />
          </div>
        </form>
      ) : (
        <div className="space-y-4">
          <ModalAlert tone="success" icon={<CheckCircle size={15} weight="fill" />}>
            Save this recovery key now. You won&apos;t be able to view it again after closing this dialog.
          </ModalAlert>

          <ModalWell className="space-y-2.5">
            <div className="font-mono text-sm font-bold tracking-wider text-fg-primary text-center py-2 select-all break-all">
              {result.recoveryKey}
            </div>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-default bg-surface-container hover:bg-surface-high text-xs font-medium text-fg-primary cursor-pointer"
              >
                {copied ? <Check size={13} className="text-primary" /> : <Copy size={13} />}
                <span>{copied ? 'Copied' : 'Copy key'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-default bg-surface-container hover:bg-surface-high text-xs font-medium text-fg-primary cursor-pointer"
              >
                <DownloadSimple size={13} />
                <span>Download .txt</span>
              </button>
            </div>
          </ModalWell>

          <CustomCheckbox
            checked={savedConfirmed}
            onChange={setSavedConfirmed}
            label="I have saved this recovery key in a safe place"
          />
        </div>
      )}
    </BaseModal>
  );
};
