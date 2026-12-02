import React from 'react';
import { WarningCircle, XCircle } from '@phosphor-icons/react';
import {
  BaseModal,
  ModalAlert,
  ModalBadge,
  ModalButton,
  ModalSection,
  ModalStatTile,
} from '../../../../shared/components/modals';
import {
  resolveApiStatusDescriptor,
  type SharedApiCategory,
} from '../../../../shared/constants/api-status-catalog';
import type { ApiLiveTelemetryPoint } from '../../types/dashboard.types';

interface ApiIncidentDetailModalProps {
  incident: ApiLiveTelemetryPoint['incidentDetails'] | null;
  onClose: () => void;
}

const inferCategoryFromEndpoint = (endpointPath: string): SharedApiCategory => {
  if (endpointPath.includes('notes')) return 'notes';
  if (endpointPath.includes('mail')) return 'mail';
  if (
    endpointPath.includes('credentials') ||
    endpointPath.includes('passwords') ||
    endpointPath.includes('two-factor') ||
    endpointPath.includes('2fa')
  )
    return 'credentials';
  if (endpointPath.includes('auth')) return 'auth';
  if (endpointPath.includes('backup')) return 'backup';
  return 'system';
};

export const ApiIncidentDetailModal: React.FC<ApiIncidentDetailModalProps> = ({
  incident,
  onClose,
}) => {
  if (!incident) return null;

  const isOutage = incident.type === 'outage';
  const inferredDesc = resolveApiStatusDescriptor({
    category: inferCategoryFromEndpoint(incident.endpoint),
    level: isOutage ? 'error' : 'warning',
    title: incident.title,
    message: incident.description,
  });

  const statusText = incident.statusText || inferredDesc.statusText;
  const statusCode = incident.statusCode || inferredDesc.statusCode;
  const rootCause = incident.rootCause || inferredDesc.rootCause;
  const resolution = incident.resolution || inferredDesc.resolution;

  return (
    <BaseModal
      isOpen={!!incident}
      onClose={onClose}
      title={isOutage ? 'API Error' : 'Slow Response'}
      subtitle={`${incident.endpoint} · ${incident.timestamp}`}
      iconTone={isOutage ? 'error' : 'tertiary'}
      icon={
        isOutage ? (
          <XCircle size={17} weight="fill" />
        ) : (
          <WarningCircle size={17} weight="fill" />
        )
      }
      maxWidthClass="max-w-lg"
      footer={
        <div className="flex items-center justify-between w-full">
          <span className="text-[11px] font-mono text-fg-secondary">
            Status:{' '}
            <span className={incident.resolved ? 'text-primary font-semibold' : 'text-tertiary font-semibold'}>
              {incident.resolved ? 'Recovered' : 'Needs check'}
            </span>
          </span>
          <ModalButton variant="secondary" onClick={onClose}>
            Close
          </ModalButton>
        </div>
      }
    >
      <div className="space-y-3 text-xs">
        <ModalAlert
          tone={isOutage ? 'error' : 'warning'}
          title={`${statusText} · HTTP ${statusCode}`}
          icon={
            <span
              className={`h-2 w-2 rounded-full ${
                isOutage ? 'bg-error animate-ping' : 'bg-tertiary'
              }`}
            />
          }
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="font-semibold text-fg-primary text-sm leading-tight">
              {incident.title}
            </span>
            <ModalBadge tone={incident.resolved ? 'primary' : 'tertiary'}>
              {incident.resolved ? 'Recovered' : 'Check'}
            </ModalBadge>
          </div>
          <p className="text-fg-secondary leading-relaxed">{incident.description}</p>
        </ModalAlert>

        <ModalSection className="space-y-2.5">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-wider text-tertiary font-semibold">
              Cause
            </div>
            <p className="text-fg-secondary mt-0.5 leading-relaxed">{rootCause}</p>
          </div>
          <div className="pt-2 border-t border-[var(--modal-border)]">
            <div className="font-mono text-[10px] uppercase tracking-wider text-primary font-semibold">
              Fix
            </div>
            <p className="text-fg-secondary mt-0.5 leading-relaxed">{resolution}</p>
          </div>
        </ModalSection>

        <div className="grid grid-cols-2 gap-2">
          <ModalStatTile label="Endpoint" value={incident.endpoint} />
          <ModalStatTile label="Latency" value={`${incident.latencyMs}ms`} tone="tertiary" />
          <ModalStatTile label="Time" value={incident.timestamp} />
          <ModalStatTile label="HTTP Status" value={`${statusText} (${statusCode})`} tone="primary" />
        </div>
      </div>
    </BaseModal>
  );
};

