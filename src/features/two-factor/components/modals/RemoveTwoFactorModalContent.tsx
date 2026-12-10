import React, { useState } from 'react';
import { Trash, Warning } from '@phosphor-icons/react';
import { CustomCheckbox } from '../../../../shared/components/forms';

interface RemoveTwoFactorModalContentProps {
  issuer: string;
  onCancel: () => void;
  onConfirm: () => Promise<void>;
}

export const RemoveTwoFactorModalContent: React.FC<RemoveTwoFactorModalContentProps> = ({
  issuer,
  onCancel,
  onConfirm,
}) => {
  const [confirmed, setConfirmed] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleConfirm = async () => {
    if (!confirmed || isDeleting) return;
    setIsDeleting(true);
    try {
      await onConfirm();
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-start gap-2 rounded-lg border border-error/40 bg-error-container/25 p-3 text-xs text-fg-primary">
        <Warning size={16} weight="fill" className="text-danger shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          Removing this does not turn off 2FA on <strong>{issuer || 'this service'}</strong>.
          Make sure you have recovery codes or another authenticator, or you may be locked out.
        </p>
      </div>

      <CustomCheckbox
        id="confirm-remove-2fa"
        checked={confirmed}
        onChange={setConfirmed}
        label="I have recovery codes or another way to sign in"
      />

      <div className="flex items-center justify-end gap-2 pt-2.5 border-t border-subtle">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-md border border-default bg-elevated px-3 py-1.5 text-xs font-medium text-fg-secondary hover:text-fg-primary cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={!confirmed || isDeleting}
          onClick={() => void handleConfirm()}
          className="inline-flex items-center gap-1.5 rounded-md bg-error hover:opacity-90 text-on-error px-3 py-1.5 text-xs font-semibold disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
        >
          <Trash size={13} weight="bold" />
          <span>{isDeleting ? 'Removing' : 'Remove'}</span>
        </button>
      </div>
    </div>
  );
};
