import React, { useEffect, useState } from 'react';
import {
  CheckCircle,
  CircleNotch,
  Eye,
  EyeSlash,
  LockKey,
  Warning,
  WarningCircle,
} from '@phosphor-icons/react';
import { BaseModal, ModalAlert, ModalButton } from '../../../../shared/components/modals';
import { encryptVault, scorePassphraseStrength } from '../../services/backup-crypto';
import { preferencesService } from '../../services/preferences.service';
import { settingsService } from '../../services/settings.service';

interface ChangePasswordModalProps {
  isOpen: boolean;
  totalRecords: number;
  onClose: () => void;
  onSuccess: () => void;
}

export const ChangePasswordModal: React.FC<ChangePasswordModalProps> = ({
  isOpen,
  totalRecords,
  onClose,
  onSuccess,
}) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);

  const [isSaving, setIsSaving] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressLabel, setProgressLabel] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowCurrent(false);
      setShowNew(false);
      setIsSaving(false);
      setProgress(0);
      setProgressLabel('');
      setErrorMsg(null);
    }
  }, [isOpen]);

  const strength = scorePassphraseStrength(newPassword);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!currentPassword) {
      setErrorMsg('Current master password is required.');
      return;
    }
    if (newPassword.length < 8) {
      setErrorMsg('New master password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('New master password and confirmation do not match.');
      return;
    }
    if (newPassword === currentPassword) {
      setErrorMsg('New master password must be different from your current password.');
      return;
    }

    try {
      setIsSaving(true);
      setProgress(15);
      setProgressLabel('Verifying current master password...');

      const valid = await settingsService.verifyMasterPassword(currentPassword);
      if (!valid) {
        throw new Error('Current master password is incorrect.');
      }

      // Step 1: Take automatic safety backup encrypted with the new password before changing
      setProgress(40);
      setProgressLabel(
        `Taking safety backup of ${totalRecords || 'your'} records...`
      );
      const vaultData = await settingsService.exportVaultData();
      const encryptedSafety = await encryptVault(vaultData, newPassword, 'ovault');

      const now = new Date();
      const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
      const blob = new Blob([encryptedSafety], { type: 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `onevault-safety-backup-${stamp}.ovault`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      preferencesService.recordBackupCompleted(vaultData.counts?.total ?? totalRecords, 'ovault');

      // Step 2: Update master password & re-wrap session
      setProgress(75);
      setProgressLabel('Updating master password and rotating session...');
      await settingsService.updateAccount({
        currentPassword,
        newPassword,
      });

      setProgress(100);
      setProgressLabel('Master password updated.');
      onSuccess();
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to update master password.');
      setIsSaving(false);
    }
  };

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={() => {
        if (!isSaving) onClose();
      }}
      title="Change Master Password"
      subtitle="Safety backup is taken automatically before updating"
      icon={<LockKey size={17} weight="duotone" />}
      iconTone="tertiary"
      maxWidthClass="max-w-md"
      footer={
        <>
          <ModalButton variant="secondary" onClick={onClose} disabled={isSaving}>
            Cancel
          </ModalButton>
          <ModalButton
            variant="primary"
            type="submit"
            form="change-password-form"
            disabled={isSaving || !currentPassword || !newPassword || !confirmPassword}
          >
            {isSaving ? (
              <>
                <CircleNotch size={14} className="animate-spin" />
                <span>Updating ({progress}%)...</span>
              </>
            ) : (
              <span>Back up &amp; change password</span>
            )}
          </ModalButton>
        </>
      }
    >
      <form id="change-password-form" onSubmit={handleSubmit} className="space-y-4">
        <ModalAlert tone="warning" icon={<Warning size={15} weight="fill" />}>
          <p className="text-xs leading-relaxed">
            <strong>We can&apos;t recover your master password.</strong> If your vault key is derived from your master password, changing it must re-wrap access for all {totalRecords} records. An encrypted safety backup will be downloaded automatically before saving.
          </p>
        </ModalAlert>

        {errorMsg && (
          <ModalAlert tone="error" icon={<WarningCircle size={15} weight="fill" />}>
            {errorMsg}
          </ModalAlert>
        )}

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-fg-primary">
            Current master password
          </label>
          <div className="relative">
            <input
              type={showCurrent ? 'text' : 'password'}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Enter current master password"
              required
              autoComplete="current-password"
              disabled={isSaving}
              className="w-full px-3 pr-9 py-2 rounded-md bg-surface-lowest border border-default text-xs text-fg-primary font-mono focus:border-focus focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowCurrent((p) => !p)}
              className="absolute inset-y-0 right-0 pr-3 flex items-center text-fg-muted hover:text-fg-primary cursor-pointer"
            >
              {showCurrent ? <EyeSlash size={14} /> : <Eye size={14} />}
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="block text-xs font-semibold text-fg-primary">
              New master password
            </label>
            {newPassword && (
              <span className="font-mono text-xs text-fg-secondary flex items-center gap-1.5">
                <span className="inline-flex gap-0.5">
                  {[1, 2, 3, 4].map((bar) => (
                    <span
                      key={bar}
                      className={`h-2 w-2 rounded-xs ${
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
            )}
          </div>
          <div className="relative">
            <input
              type={showNew ? 'text' : 'password'}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="At least 8 characters"
              required
              autoComplete="new-password"
              disabled={isSaving}
              className="w-full px-3 pr-9 py-2 rounded-md bg-surface-lowest border border-default text-xs text-fg-primary font-mono focus:border-focus focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowNew((p) => !p)}
              className="absolute inset-y-0 right-0 pr-3 flex items-center text-fg-muted hover:text-fg-primary cursor-pointer"
            >
              {showNew ? <EyeSlash size={14} /> : <Eye size={14} />}
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-fg-primary">
            Confirm new master password
          </label>
          <input
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Repeat new master password"
            required
            autoComplete="new-password"
            disabled={isSaving}
            className="w-full px-3 py-2 rounded-md bg-surface-lowest border border-default text-xs text-fg-primary font-mono focus:border-focus focus:outline-none"
          />
        </div>

        {isSaving && (
          <div className="rounded-md border border-default bg-surface-container p-3 space-y-2">
            <div className="flex items-center justify-between text-xs font-mono">
              <span className="flex items-center gap-1.5 text-fg-primary truncate">
                {progress === 100 ? (
                  <CheckCircle size={14} weight="fill" className="text-primary shrink-0" />
                ) : (
                  <CircleNotch size={14} className="animate-spin text-primary shrink-0" />
                )}
                <span className="truncate">{progressLabel}</span>
              </span>
              <span className="text-primary font-semibold">{progress}%</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-surface-lowest overflow-hidden">
              <div
                className="h-full bg-primary transition-all duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}
      </form>
    </BaseModal>
  );
};
