import React, { useState, useEffect } from 'react';
import {
  Fingerprint,
  DeviceMobile,
  CircleNotch,
  WarningCircle,
  CheckCircle,
} from '@phosphor-icons/react';
import { BaseModal, ModalAlert, ModalButton } from '../../../../shared/components/modals';
import { passkeyService } from '../../services/passkey.service';
import { getDefaultDeviceName } from '../../utils/device-detection.utils';
import type { PasskeyItem } from '../../types/passkey.types';

interface AddPasskeyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (newPasskey: PasskeyItem) => void;
}

export const AddPasskeyModal: React.FC<AddPasskeyModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const [passkeyName, setPasskeyName] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setPasskeyName(getDefaultDeviceName());
      setErrorMsg(null);
      setIsSuccess(false);
      setIsLoading(false);
    }
  }, [isOpen]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passkeyName.trim()) {
      setErrorMsg('Please enter a name for this passkey.');
      return;
    }

    setIsLoading(true);
    setErrorMsg(null);

    try {
      const created = await passkeyService.registerPasskey(passkeyName.trim());
      setIsSuccess(true);
      setTimeout(() => {
        onSuccess(created);
        onClose();
      }, 700);
    } catch (err: any) {
      if (err.name === 'NotAllowedError') {
        setErrorMsg('Passkey creation was canceled or timed out.');
      } else {
        setErrorMsg(err.message || 'Failed to add passkey. Please try again.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={() => {
        if (!isLoading) onClose();
      }}
      title="Add a passkey"
      subtitle="Sign in with Windows Hello, Touch ID, Face ID, or a security key"
      icon={<Fingerprint size={17} weight="duotone" />}
      iconTone="primary"
      maxWidthClass="max-w-md"
      footer={
        <>
          <ModalButton variant="secondary" onClick={onClose} disabled={isLoading || isSuccess}>
            Cancel
          </ModalButton>
          <ModalButton
            variant="primary"
            type="submit"
            form="add-passkey-form"
            disabled={isLoading || isSuccess || !passkeyName.trim()}
          >
            {isLoading ? (
              <>
                <CircleNotch size={14} className="animate-spin" />
                <span>Waiting for device...</span>
              </>
            ) : isSuccess ? (
              <>
                <CheckCircle size={14} weight="bold" />
                <span>Added</span>
              </>
            ) : (
              <span>Add passkey</span>
            )}
          </ModalButton>
        </>
      }
    >
      <form id="add-passkey-form" onSubmit={handleCreate} className="space-y-4">
        {errorMsg && (
          <ModalAlert tone="error" icon={<WarningCircle size={15} weight="fill" />}>
            {errorMsg}
          </ModalAlert>
        )}

        {isSuccess && (
          <ModalAlert tone="success" icon={<CheckCircle size={15} weight="fill" />}>
            Passkey added successfully.
          </ModalAlert>
        )}

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-fg-primary">
            Passkey name
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-fg-muted">
              <DeviceMobile size={15} />
            </div>
            <input
              type="text"
              value={passkeyName}
              onChange={(e) => setPasskeyName(e.target.value)}
              placeholder="e.g. Windows PC (Edge)"
              required
              disabled={isLoading || isSuccess}
              className="w-full pl-9 pr-3 py-2 rounded-md bg-surface-lowest border border-default text-xs text-fg-primary font-mono focus:border-focus focus:outline-none disabled:opacity-60"
            />
          </div>
          <p className="text-xs text-fg-muted">
            Helps you recognize this device or security key later.
          </p>
        </div>
      </form>
    </BaseModal>
  );
};
