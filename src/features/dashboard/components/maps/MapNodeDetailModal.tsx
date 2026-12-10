import React from 'react';
import {
  GlobeHemisphereWest,
  Lightning,
  ShieldWarning,
  WarningOctagon,
} from '@phosphor-icons/react';
import { BaseModal } from '../../../../shared/components/modals';
import { formatRelativeTime } from '../../../passwords/utils/password-strength.utils';
import type {
  DashboardStats,
  GlobalCountryNode,
} from '../../types/dashboard.types';

export type MapLayerFilter = 'all' | 'threats' | 'api' | 'access';

interface MapNodeDetailModalProps {
  node: GlobalCountryNode | null;
  stats: DashboardStats;
  onClose: () => void;
}

export const MapNodeDetailModal: React.FC<MapNodeDetailModalProps> = ({
  node,
  stats,
  onClose,
}) => {
  if (!node) return null;

  const isThreat = node.status === 'threat';
  const isBusy = node.status === 'busy';

  const fwEvents = (stats.globalEdge?.securityTelemetry?.recentFirewallEvents ?? []).filter(
    (evt) =>
      evt.clientCountryName.toUpperCase() === node.code.toUpperCase() ||
      evt.clientCountryName.toLowerCase() === node.country.toLowerCase()
  );

  const domains = stats.globalEdge?.domains ?? [];

  return (
    <BaseModal
      isOpen={Boolean(node)}
      onClose={onClose}
      title={`${node.city} (${node.colo})`}
      subtitle={`${node.country} · ${node.code} · Edge POP & Security Telemetry`}
      icon={
        isThreat ? (
          <WarningOctagon size={16} weight="fill" />
        ) : isBusy ? (
          <ShieldWarning size={16} weight="fill" />
        ) : (
          <GlobeHemisphereWest size={16} weight="duotone" />
        )
      }
      iconTone={isThreat ? 'error' : isBusy ? 'tertiary' : 'primary'}
      maxWidthClass="max-w-lg"
      footer={
        <div className="flex justify-end w-full">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-default bg-surface-container hover:bg-surface-high px-3 py-1.5 text-xs font-semibold text-fg-primary cursor-pointer"
          >
            Close
          </button>
        </div>
      }
    >
      <div className="space-y-3">
        {/* 2x2 Metrics */}
        <div className="grid grid-cols-2 gap-2.5 font-mono">
          <div className="rounded-md border border-default bg-surface-lowest p-2.5">
            <div className="text-[10px] uppercase text-fg-muted">Requests</div>
            <div className="text-base font-semibold text-fg-primary tabular-nums mt-0.5">
              {node.requests.toLocaleString()}
            </div>
          </div>
          <div className="rounded-md border border-default bg-surface-lowest p-2.5">
            <div className="text-[10px] uppercase text-fg-muted">Latency</div>
            <div className="text-base font-semibold text-primary tabular-nums mt-0.5">
              {node.latencyMs}ms
            </div>
          </div>
          <div className="rounded-md border border-default bg-surface-lowest p-2.5">
            <div className="text-[10px] uppercase text-fg-muted">Status</div>
            <div
              className={`text-sm font-semibold uppercase mt-0.5 ${
                isThreat
                  ? 'text-error'
                  : isBusy
                    ? 'text-tertiary'
                    : 'text-primary'
              }`}
            >
              {node.status}
            </div>
          </div>
          <div className="rounded-md border border-default bg-surface-lowest p-2.5">
            <div className="text-[10px] uppercase text-fg-muted">Coordinates</div>
            <div className="text-xs font-semibold text-fg-secondary tabular-nums mt-1">
              {node.lat.toFixed(2)}, {node.lng.toFixed(2)}
            </div>
          </div>
        </div>

        {/* Active Domains Served */}
        {domains.length > 0 && (
          <div className="rounded-md border border-default bg-surface-lowest p-3 space-y-1.5">
            <div className="flex items-center gap-1.5 font-sans text-xs font-semibold text-fg-primary">
              <Lightning size={13} className="text-secondary" />
              <span>Active Domains Routed</span>
            </div>
            <div className="flex flex-wrap gap-1.5 font-mono text-[11px]">
              {domains.slice(0, 6).map((d) => (
                <span
                  key={d.domain}
                  className="rounded border border-default bg-surface-container px-2 py-0.5 text-fg-primary"
                >
                  {d.domain}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Matching Cloudflare Firewall Events */}
        <div className="rounded-md border border-default bg-surface-lowest overflow-hidden">
          <div className="px-3 py-2 border-b border-subtle font-sans text-xs font-semibold text-fg-primary">
            Firewall &amp; DDoS Events from {node.code} ({fwEvents.length})
          </div>
          {fwEvents.length === 0 ? (
            <div className="p-3 text-center text-xs text-fg-muted">
              No blocked or challenged firewall events from this region.
            </div>
          ) : (
            <div className="divide-y divide-subtle max-h-44 overflow-y-auto">
              {fwEvents.slice(0, 6).map((evt) => (
                <div
                  key={evt.id}
                  className="px-3 py-2 flex items-center justify-between gap-2 text-xs font-mono"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="px-1.5 py-0.5 rounded-sm bg-error-container/60 border border-error/40 text-error text-[10px] uppercase shrink-0">
                      {evt.action}
                    </span>
                    <span className="text-fg-primary truncate">{evt.clientIP}</span>
                  </div>
                  <span className="text-[10px] text-fg-muted shrink-0">
                    {formatRelativeTime(evt.datetime)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </BaseModal>
  );
};
