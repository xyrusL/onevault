import React from 'react';
import {
  CheckCircle,
  WarningCircle,
  XCircle,
  Funnel,
  Notebook,
  PaperPlaneTilt,
  Fingerprint,
  UserCheck,
  HardDrives,
  ShareNetwork,
  ClockCounterClockwise,
} from '@phosphor-icons/react';
import type { ApiEndpointHealth } from '../../types/dashboard.types';
import { getEndpointStatusSummary } from '../../../../shared/constants/api-status-catalog';

interface ApiEndpointFilterGridProps {
  endpoints: ApiEndpointHealth[];
  selectedKeys: string[];
  isPinging?: boolean;
  onToggle: (key: string) => void;
  onOpenHistory?: (endpoint: ApiEndpointHealth) => void;
}

const getEndpointIcon = (category: string, color: string) => {
  switch (category) {
    case 'notes':
      return <Notebook size={15} weight="duotone" style={{ color }} />;
    case 'mail':
      return <PaperPlaneTilt size={15} weight="duotone" style={{ color }} />;
    case 'credentials':
    case 'two_factor':
      return <Fingerprint size={15} weight="duotone" style={{ color }} />;
    case 'auth':
      return <UserCheck size={15} weight="duotone" style={{ color }} />;
    case 'backup':
      return <HardDrives size={15} weight="duotone" style={{ color }} />;
    default:
      return <ShareNetwork size={15} weight="duotone" style={{ color }} />;
  }
};

export const ApiEndpointFilterGrid: React.FC<ApiEndpointFilterGridProps> = ({
  endpoints,
  selectedKeys,
  isPinging = false,
  onToggle,
  onOpenHistory,
}) => {
  const isFiltered = selectedKeys.length > 0;

  return (
    <div className="pt-0.5">
      <div className="flex items-center justify-between text-[11px] font-mono text-fg-muted uppercase tracking-wider mb-2">
        <div className="flex items-center gap-1.5">
          <Funnel size={12} weight="duotone" className="text-accent" />
          <span>Interactive Endpoint Filter (6 APIs)</span>
        </div>
        <span className="text-[10px] text-zinc-400 lowercase hidden sm:inline">
          {isFiltered
            ? `${selectedKeys.length} selected · click to add/remove`
            : 'click to filter single or multiple curves'}
        </span>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-2">
        {endpoints.map((ep) => {
          const isDown = ep.status === 'down';
          const isDegraded = ep.status === 'degraded';
          const isSelected = selectedKeys.includes(ep.key as string);
          const isDimmed = isFiltered && !isSelected;

          const catSummary = getEndpointStatusSummary(ep.key || ep.category);
          const statusLabel =
            ep.statusText ||
            (isDown
              ? catSummary.outageLabel
              : isDegraded
              ? catSummary.degradedLabel
              : catSummary.healthyLabel);
          const statusMeaning = ep.statusMeaning || catSummary.healthyMeaning;

          return (
            <button
              key={ep.path}
              type="button"
              onClick={() => onToggle(ep.key as string)}
              title={`${ep.name} (${statusLabel}): ${statusMeaning}`}
              style={{
                borderColor: isSelected ? ep.color : undefined,
                backgroundColor: isSelected ? `${ep.color}12` : undefined,
              }}
              className={`px-2.5 py-2 rounded-md border text-xs font-mono text-left flex flex-col justify-between transition-colors duration-100 cursor-pointer ${
                isSelected
                  ? 'ring-1 ring-primary/30'
                  : isDimmed
                  ? 'opacity-50 hover:opacity-90 bg-surface-container border-default'
                  : isDown
                  ? 'bg-error-container/30 border-error/40 text-error hover:border-error'
                  : isDegraded
                  ? 'bg-on-tertiary/30 border-tertiary/40 text-tertiary hover:border-tertiary'
                  : 'bg-surface-container border-default text-fg-primary hover:border-strong hover:bg-surface-high'
              }`}
            >
              {/* Top Row */}
              <div className="flex items-center justify-between w-full mb-1.5">
                <div
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-sm border"
                  style={{
                    backgroundColor: `${ep.color || '#7BD0FF'}16`,
                    borderColor: `${ep.color || '#7BD0FF'}35`,
                  }}
                >
                  {getEndpointIcon(ep.category, ep.color || '#7BD0FF')}
                </div>

                <div className="flex items-center gap-1">
                  {onOpenHistory && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        onOpenHistory(ep);
                      }}
                      title={`View ${ep.name} incident & latency audit history`}
                      className="p-1 rounded-sm hover:bg-surface-highest text-fg-muted hover:text-fg-primary transition-colors cursor-pointer shrink-0"
                    >
                      <ClockCounterClockwise size={12} weight="bold" />
                    </button>
                  )}
                  {isPinging ? (
                    <span className="relative flex h-2 w-2 shrink-0 items-center justify-center">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-75" style={{ backgroundColor: ep.color || '#5AF0B3' }} />
                      <span className="relative inline-flex rounded-full h-1.5 w-1.5" style={{ backgroundColor: ep.color || '#5AF0B3' }} />
                    </span>
                  ) : isDown ? (
                    <XCircle size={12} weight="fill" className="text-error shrink-0" />
                  ) : isDegraded ? (
                    <WarningCircle size={12} weight="fill" className="text-tertiary shrink-0" />
                  ) : (
                    <CheckCircle size={12} weight="fill" className="text-primary shrink-0" />
                  )}
                  <span
                    className="text-[11px] font-semibold tabular-nums"
                    style={{ color: ep.color || '#5AF0B3' }}
                  >
                    {`${ep.latencyMs}ms`}
                  </span>
                </div>
              </div>

              {/* Endpoint Name & Path */}
              <div className="min-w-0">
                <div className="font-sans font-semibold text-fg-primary truncate text-[12px] leading-snug">
                  {ep.name}
                </div>
                <div className="text-[10px] text-fg-secondary font-mono truncate leading-none mt-0.5">
                  {ep.path}
                </div>
              </div>

              {/* Bottom Status Pill */}
              <div className="mt-2 pt-1.5 border-t border-default flex items-center justify-between text-[10px]">
                <span
                  className={`font-sans font-medium truncate text-[10.5px] ${
                    isDown ? 'text-error' : isDegraded ? 'text-tertiary' : 'text-fg-secondary'
                  }`}
                  title={statusMeaning}
                >
                  {statusLabel}
                </span>
                <span
                  className={`font-mono text-[10px] font-semibold uppercase tracking-wider shrink-0 ml-1 ${
                    isDown ? 'text-error' : isDegraded ? 'text-tertiary' : 'text-primary'
                  }`}
                >
                  {ep.status === 'operational' ? 'OK' : ep.status}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
