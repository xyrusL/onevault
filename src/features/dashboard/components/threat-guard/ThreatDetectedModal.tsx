import React from 'react';
import {
  ShieldWarning,
  WarningOctagon,
  ArrowRight,
  LockKey,
} from '@phosphor-icons/react';
import {
  BaseModal,
  ModalAlert,
  ModalBadge,
  ModalButton,
  ModalWell,
} from '../../../../shared/components/modals';

interface ThreatDetectedModalProps {
  isOpen: boolean;
  onClose: () => void;
  threatMessage: string;
  onNavigateToDefense: () => void;
}

export const ThreatDetectedModal: React.FC<ThreatDetectedModalProps> = ({
  isOpen,
  onClose,
  threatMessage,
  onNavigateToDefense,
}) => {
  const isBlock = threatMessage.toLowerCase().includes('block') || threatMessage.includes('403');
  const isQuarantine = threatMessage.toLowerCase().includes('quarantine');
  const isRateLimit = threatMessage.toLowerCase().includes('rate-limit') || threatMessage.includes('429');

  const actionLabel = isBlock
    ? 'Blocked (403)'
    : isQuarantine
    ? 'Quarantined (10m)'
    : isRateLimit
    ? 'Rate Limited (429)'
    : 'Blocked';

  const actionTone = isBlock ? 'error' : isQuarantine ? 'tertiary' : 'secondary';

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={onClose}
      title="Request Blocked"
      subtitle="Stopped by security rules"
      maxWidthClass="max-w-lg"
      iconTone="error"
      icon={<WarningOctagon size={17} weight="duotone" />}
      footer={
        <div className="flex items-center justify-end gap-2 w-full">
          <ModalButton variant="secondary" onClick={onClose}>
            Dismiss
          </ModalButton>
          <ModalButton
            variant="primary"
            onClick={() => {
              onClose();
              onNavigateToDefense();
            }}
          >
            <span>Open Security</span>
            <ArrowRight size={13} weight="bold" />
          </ModalButton>
        </div>
      }
    >
      <div className="space-y-3 text-xs">
        <ModalWell className="flex items-center justify-between font-mono">
          <span className="text-[11px] text-fg-secondary">Action</span>
          <ModalBadge tone={actionTone}>{actionLabel}</ModalBadge>
        </ModalWell>

        <ModalAlert
          tone="error"
          title="Reason"
          icon={<ShieldWarning size={14} weight="fill" />}
        >
          <p className="font-mono text-[11.5px] break-words">{threatMessage}</p>
        </ModalAlert>

        <ModalAlert
          tone="success"
          icon={<LockKey size={14} weight="bold" />}
        >
          Only this request was blocked. Your site stays online.
        </ModalAlert>
      </div>
    </BaseModal>
  );
};
