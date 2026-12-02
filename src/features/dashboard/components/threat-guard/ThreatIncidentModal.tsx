import React from 'react';
import {
  ShieldWarning,
  ShieldCheck,
  WarningOctagon,
  Copy,
  Check,
} from '@phosphor-icons/react';
import {
  BaseModal,
  ModalAlert,
  ModalBadge,
  ModalButton,
  ModalSection,
  ModalWell,
} from '../../../../shared/components/modals';
import type { ImmuneActorRecord } from '../../types/dashboard.types';

interface ThreatIncidentModalProps {
  isOpen: boolean;
  onClose: () => void;
  incident: ImmuneActorRecord | null;
}

export const ThreatIncidentModal: React.FC<ThreatIncidentModalProps> = ({
  isOpen,
  onClose,
  incident,
}) => {
  const [hasCopied, setHasCopied] = React.useState(false);

  if (!incident) return null;

  const isBlock = incident.action === 'PENETRATION_BLOCK';
  const isQuarantine = incident.action === 'TEMP_QUARANTINE';
  const isRateLimit = incident.action === 'RATE_LIMITED';

  const actionLabel = isBlock
    ? 'Blocked (403)'
    : isQuarantine
    ? 'Quarantined (10m)'
    : isRateLimit
    ? 'Rate Limited (429)'
    : 'Allowed';

  const actionTone = isBlock
    ? 'error'
    : isQuarantine
    ? 'tertiary'
    : isRateLimit
    ? 'secondary'
    : 'primary';

  const handleCopyIp = () => {
    void navigator.clipboard.writeText(incident.actorIp);
    setHasCopied(true);
    setTimeout(() => setHasCopied(false), 2000);
  };

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={onClose}
      title="Blocked Request"
      subtitle={`${incident.actorIp} · ${incident.countryName}`}
      maxWidthClass="max-w-lg"
      iconTone={actionTone}
      icon={
        isBlock ? (
          <WarningOctagon size={17} weight="duotone" />
        ) : isQuarantine ? (
          <ShieldWarning size={17} weight="duotone" />
        ) : (
          <ShieldCheck size={17} weight="duotone" />
        )
      }
      footer={
        <div className="flex items-center justify-between w-full">
          <ModalButton variant="secondary" onClick={handleCopyIp}>
            {hasCopied ? (
              <>
                <Check size={13} weight="bold" className="text-primary" />
                <span className="text-primary">Copied</span>
              </>
            ) : (
              <>
                <Copy size={13} weight="bold" />
                <span>Copy IP</span>
              </>
            )}
          </ModalButton>
          <ModalButton variant="primary" onClick={onClose}>
            Close
          </ModalButton>
        </div>
      }
    >
      <div className="space-y-3 text-xs">
        <ModalWell className="flex items-center justify-between gap-2 font-mono">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex h-6 w-8 shrink-0 items-center justify-center rounded-sm border border-[var(--modal-border)] bg-[var(--modal-section-bg)] text-[11px] font-semibold text-fg-primary">
              {incident.countryCode}
            </span>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-fg-primary">{incident.actorIp}</div>
              <div className="text-[10px] text-fg-muted truncate max-w-[240px]">
                {incident.countryName} · {incident.asnOrg}
              </div>
            </div>
          </div>

          <div className="flex flex-col items-end gap-1 shrink-0">
            <ModalBadge tone={actionTone}>{actionLabel}</ModalBadge>
            <span className="text-[10px] text-fg-muted tabular-nums">
              Risk: <strong className="text-fg-primary">{incident.riskScore}</strong>
            </span>
          </div>
        </ModalWell>

        <ModalSection className="space-y-2 font-mono">
          <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-fg-muted">
            <span>Reason</span>
            <span className="text-error tabular-nums">{incident.requestCount} requests</span>
          </div>
          <ModalAlert tone="error">{incident.detectionVector}</ModalAlert>
          <div className="text-[11px] text-fg-secondary">
            <span className="text-fg-muted">Client: </span>
            {incident.userAgentSummary}
          </div>
        </ModalSection>

        <ModalSection className="space-y-1.5 font-mono">
          <div className="text-[10px] uppercase tracking-wider text-fg-muted">
            Paths
          </div>
          <div className="flex flex-wrap gap-1.5">
            {incident.targetPaths.map((path, idx) => (
              <ModalBadge key={idx} tone="secondary" className="break-all">
                {path}
              </ModalBadge>
            ))}
          </div>
        </ModalSection>

        <div className="grid grid-cols-2 gap-2 text-[10.5px] font-mono">
          <ModalWell className="space-y-0.5 p-2.5">
            <span className="text-fg-muted">Last Seen</span>
            <div className="text-fg-primary font-semibold tabular-nums">
              {new Date(incident.lastSeenAt).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
                hour12: false,
              })}
            </div>
          </ModalWell>

          <ModalWell className="space-y-0.5 p-2.5">
            <span className="text-fg-muted">Quarantine</span>
            <div className="text-tertiary font-semibold truncate tabular-nums">
              {incident.quarantineExpiresAt
                ? `Until ${new Date(incident.quarantineExpiresAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: false,
                  })}`
                : 'Per-request'}
            </div>
          </ModalWell>
        </div>
      </div>
    </BaseModal>
  );
};
