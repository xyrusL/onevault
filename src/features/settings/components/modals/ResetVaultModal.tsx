import React, { useEffect, useState } from 'react';
import { CircleNotch, Warning, WarningCircle } from '@phosphor-icons/react';
import { CustomSelect, type SelectOption } from '../../../../shared/components/forms';
import { BaseModal, ModalAlert, ModalButton } from '../../../../shared/components/modals';
import { settingsService } from '../../services/settings.service';
import type { ResetVaultScope } from '../../types/settings.types';

interface ResetVaultModalProps {
  isOpen: boolean;
  onClose: () => void;
  onResetComplete: (deletedRecords: number) => void;
}

const SCOPE_OPTIONS: SelectOption<ResetVaultScope>[] = [
  { value: 'all', label: 'Entire vault (passwords, mail, notes, 2FA, DNS)' },
  { value: 'passwords', label: 'Passwords only' },
  { value: 'mail', label: 'Mail aliases & messages only' },
  { value: 'notes', label: 'Notes & folders only' },
  { value: 'two-factor', label: '2FA tokens only' },
];

export const ResetVaultModal: React.FC<ResetVaultModalProps> = ({
  isOpen,
  onClose,
  onResetComplete,
}) => {
  const [scope, setScope] = useState<ResetVaultScope>('all');
  const [confirmText, setConfirmText] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [isResetting, setIsResetting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setScope('all');
      setConfirmText('');
      setCurrentPassword('');
      setIsResetting(false);
      setErrorMsg(null);
    }
  }, [isOpen]);

  const isConfirmed = confirmText.trim().toUpperCase() === 'RESET VAULT';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!isConfirmed) {
      setErrorMsg('Type RESET VAULT to confirm this action.');
      return;
    }
    if (!currentPassword) {
      setErrorMsg('Current master password is required.');
      return;
    }

    try {
      setIsResetting(true);
      const res = await settingsService.resetVault({
        currentPassword,
        scope,
        confirmText: confirmText.trim(),
      });
      onResetComplete(res.deletedRecords);
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to reset vault.');
      setIsResetting(false);
    }
  };

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={() => {
        if (!isResetting) onClose();
      }}
      title="Reset Vault Data"
      subtitle="This permanently deletes selected records from storage"
      icon={<Warning size={17} weight="fill" />}
      iconTone="error"
      maxWidthClass="max-w-md"
      footer={
        <>
          <ModalButton variant="secondary" onClick={onClose} disabled={isResetting}>
            Cancel
          </ModalButton>
          <ModalButton
            variant="danger"
            type="submit"
            form="reset-vault-form"
            disabled={isResetting || !isConfirmed || !currentPassword}
          >
            {isResetting ? (
              <>
                <CircleNotch size={14} className="animate-spin" />
                <span>Resetting...</span>
              </>
            ) : (
              <span>Permanently delete data</span>
            )}
          </ModalButton>
        </>
      }
    >
      <form id="reset-vault-form" onSubmit={handleSubmit} className="space-y-4">
        <ModalAlert tone="error" icon={<Warning size={15} weight="fill" />}>
          Deleted records cannot be recovered unless you have a backup file. Export a backup first if you may need this data later.
        </ModalAlert>

        {errorMsg && (
          <ModalAlert tone="error" icon={<WarningCircle size={15} weight="fill" />}>
            {errorMsg}
          </ModalAlert>
        )}

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-fg-primary">
            Data to delete
          </label>
          <CustomSelect
            value={scope}
            options={SCOPE_OPTIONS}
            onChange={setScope}
            disabled={isResetting}
          />
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-fg-primary">
            Type <span className="font-mono text-error">RESET VAULT</span> to confirm
          </label>
          <input
            type="text"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder="RESET VAULT"
            disabled={isResetting}
            className="w-full px-3 py-2 rounded-md bg-surface-lowest border border-default text-xs text-fg-primary font-mono focus:border-error focus:outline-none"
          />
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-fg-primary">
            Current master password
          </label>
          <input
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder="Confirm master password"
            required
            autoComplete="current-password"
            disabled={isResetting}
            className="w-full px-3 py-2 rounded-md bg-surface-lowest border border-default text-xs text-fg-primary font-mono focus:border-error focus:outline-none"
          />
        </div>
      </form>
    </BaseModal>
  );
};
