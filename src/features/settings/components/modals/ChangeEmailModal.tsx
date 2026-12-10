import React, { useEffect, useState } from 'react';
import {
  CircleNotch,
  EnvelopeSimple,
  Eye,
  EyeSlash,
  LockKey,
  WarningCircle,
} from '@phosphor-icons/react';
import { BaseModal, ModalAlert, ModalButton } from '../../../../shared/components/modals';
import { settingsService } from '../../services/settings.service';

interface ChangeEmailModalProps {
  isOpen: boolean;
  currentEmail: string;
  onClose: () => void;
  onSuccess: (newEmail: string) => void;
}

export const ChangeEmailModal: React.FC<ChangeEmailModalProps> = ({
  isOpen,
  currentEmail,
  onClose,
  onSuccess,
}) => {
  const [newEmail, setNewEmail] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setNewEmail(currentEmail);
      setCurrentPassword('');
      setShowPassword(false);
      setErrorMsg(null);
      setIsSaving(false);
    }
  }, [isOpen, currentEmail]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmed = newEmail.trim().toLowerCase();
    if (!trimmed || !trimmed.includes('@')) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (trimmed === currentEmail.trim().toLowerCase()) {
      setErrorMsg('Enter a different email address to update.');
      return;
    }
    if (!currentPassword) {
      setErrorMsg('Current master password is required.');
      return;
    }

    try {
      setIsSaving(true);
      const res = await settingsService.updateAccount({
        currentPassword,
        newEmail: trimmed,
      });
      onSuccess(res.email);
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to update email address.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={() => {
        if (!isSaving) onClose();
      }}
      title="Change Email"
      subtitle="Update the email address used to sign in"
      icon={<EnvelopeSimple size={17} weight="duotone" />}
      iconTone="primary"
      maxWidthClass="max-w-md"
      footer={
        <>
          <ModalButton variant="secondary" onClick={onClose} disabled={isSaving}>
            Cancel
          </ModalButton>
          <ModalButton
            variant="primary"
            type="submit"
            form="change-email-form"
            disabled={isSaving || !currentPassword || !newEmail.trim()}
          >
            {isSaving ? (
              <>
                <CircleNotch size={14} className="animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <span>Save email</span>
            )}
          </ModalButton>
        </>
      }
    >
      <form id="change-email-form" onSubmit={handleSubmit} className="space-y-4">
        {errorMsg && (
          <ModalAlert tone="error" icon={<WarningCircle size={15} weight="fill" />}>
            {errorMsg}
          </ModalAlert>
        )}

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-fg-primary">
            New email address
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-fg-muted">
              <EnvelopeSimple size={15} />
            </div>
            <input
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="you@example.com"
              required
              disabled={isSaving}
              className="w-full pl-9 pr-3 py-2 rounded-md bg-surface-lowest border border-default text-xs text-fg-primary font-mono focus:border-focus focus:outline-none"
            />
          </div>
          <p className="text-xs text-fg-muted">
            Enrolled passkeys will stay linked to your account automatically.
          </p>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-fg-primary">
            Current master password
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-fg-muted">
              <LockKey size={15} />
            </div>
            <input
              type={showPassword ? 'text' : 'password'}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Confirm current master password"
              required
              autoComplete="current-password"
              disabled={isSaving}
              className="w-full pl-9 pr-9 py-2 rounded-md bg-surface-lowest border border-default text-xs text-fg-primary font-mono focus:border-focus focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute inset-y-0 right-0 pr-3 flex items-center text-fg-muted hover:text-fg-primary cursor-pointer"
            >
              {showPassword ? <EyeSlash size={14} /> : <Eye size={14} />}
            </button>
          </div>
        </div>
      </form>
    </BaseModal>
  );
};
