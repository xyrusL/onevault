import React, { useState } from 'react';
import { Trash } from '@phosphor-icons/react';
import {
  BaseModal,
  ModalAlert,
  ModalButton,
  ModalSection,
} from '../../../../shared/components/modals';
import type { PasswordCredential } from '../../types/passwords.types';
import { extractHostname } from '../../utils/password-strength.utils';

interface DeleteCredentialModalProps {
  credential: PasswordCredential | null;
  onClose: () => void;
  onConfirmDelete: (id: string) => Promise<void>;
}

export const DeleteCredentialModal: React.FC<DeleteCredentialModalProps> = ({
  credential,
  onClose,
  onConfirmDelete,
}) => {
  const [isDeleting, setIsDeleting] = useState(false);

  const handleConfirm = async () => {
    if (!credential) return;
    setIsDeleting(true);
    try {
      await onConfirmDelete(credential.id);
      onClose();
    } finally {
      setIsDeleting(false);
    }
  };

  const host = credential ? extractHostname(credential.websiteUrl) : '';

  return (
    <BaseModal
      isOpen={Boolean(credential)}
      onClose={onClose}
      title="Delete Credential"
      subtitle="Permanent removal from vault"
      iconTone="error"
      icon={<Trash size={15} weight="bold" />}
      footer={
        <>
          <ModalButton variant="secondary" onClick={onClose} disabled={isDeleting}>
            Cancel
          </ModalButton>
          <ModalButton
            variant="danger"
            onClick={() => void handleConfirm()}
            disabled={isDeleting}
          >
            {isDeleting ? 'Deleting...' : 'Delete Credential'}
          </ModalButton>
        </>
      }
    >
      {credential && (
        <div className="space-y-3">
          <p className="text-xs text-fg-primary">
            Remove <strong className="font-semibold">{credential.siteName}</strong> from your encrypted vault?
          </p>
          <ModalSection className="font-mono text-xs text-fg-secondary">
            {[credential.username, host].filter(Boolean).join(' · ') || credential.siteName}
          </ModalSection>
          <ModalAlert tone="warning">
            This action cannot be undone unless you have a recent vault export.
          </ModalAlert>
        </div>
      )}
    </BaseModal>
  );
};
