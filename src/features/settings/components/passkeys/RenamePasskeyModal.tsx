import React, { useEffect, useState } from 'react';
import { CircleNotch, PencilSimple, WarningCircle } from '@phosphor-icons/react';
import { BaseModal, ModalAlert, ModalButton } from '../../../../shared/components/modals';

interface RenamePasskeyModalProps {
  isOpen: boolean;
  currentName: string;
  onClose: () => void;
  onConfirm: (newName: string) => Promise<void>;
}

export const RenamePasskeyModal: React.FC<RenamePasskeyModalProps> = ({
  isOpen,
  currentName,
  onClose,
  onConfirm,
}) => {
  const [name, setName] = useState(currentName);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setName(currentName);
      setIsSaving(false);
      setErrorMsg(null);
    }
  }, [isOpen, currentName]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setErrorMsg('Passkey name cannot be empty.');
      return;
    }

    try {
      setIsSaving(true);
      setErrorMsg(null);
      await onConfirm(trimmed);
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to rename passkey.');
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
      title="Rename Passkey"
      subtitle="Update the label shown for this device"
      icon={<PencilSimple size={16} weight="duotone" />}
      iconTone="primary"
      maxWidthClass="max-w-sm"
      footer={
        <>
          <ModalButton variant="secondary" onClick={onClose} disabled={isSaving}>
            Cancel
          </ModalButton>
          <ModalButton
            variant="primary"
            type="submit"
            form="rename-passkey-form"
            disabled={isSaving || !name.trim() || name.trim() === currentName}
          >
            {isSaving ? (
              <>
                <CircleNotch size={14} className="animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <span>Save name</span>
            )}
          </ModalButton>
        </>
      }
    >
      <form id="rename-passkey-form" onSubmit={handleSubmit} className="space-y-3">
        {errorMsg && (
          <ModalAlert tone="error" icon={<WarningCircle size={15} weight="fill" />}>
            {errorMsg}
          </ModalAlert>
        )}

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-fg-primary">
            Passkey name
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Windows PC (Edge)"
            required
            autoFocus
            disabled={isSaving}
            className="w-full px-3 py-2 rounded-md bg-surface-lowest border border-default text-xs text-fg-primary font-mono focus:border-focus focus:outline-none"
          />
        </div>
      </form>
    </BaseModal>
  );
};
