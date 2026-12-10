import React from 'react';
import {
  ArrowRight,
  CheckCircle,
  WarningCircle,
  XCircle,
} from '@phosphor-icons/react';
import type { ApiEndpointHealth } from '../types/dashboard.types';
import type { OverviewDetailTarget } from './OverviewDetailModal';

interface ServiceHealthMatrixCardProps {
  endpoints: ApiEndpointHealth[];
  searchQuery?: string;
  issuesOnly?: boolean;
  onInspect: (target: OverviewDetailTarget) => void;
  onOpenInfrastructure: () => void;
}

export const ServiceHealthMatrixCard: React.FC<ServiceHealthMatrixCardProps> = ({
  endpoints,
  searchQuery = '',
  issuesOnly = false,
  onInspect,
  onOpenInfrastructure,
}) => {
  const q = searchQuery.trim().toLowerCase();

  const filtered = endpoints.filter((ep) => {
    if (issuesOnly && ep.status === 'operational' && ep.errorCount === 0) {
      return false;
    }
    if (!q) return true;
    return (
      ep.name.toLowerCase().includes(q) ||
      ep.path.toLowerCase().includes(q) ||
      ep.status.toLowerCase().includes(q)
    );
  });

  const downCount = endpoints.filter((e) => e.status === 'down').length;
  const degradedCount = endpoints.filter((e) => e.status === 'degraded').length;

  return (
    <section className="h-full rounded-lg border border-default bg-surface-low p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 flex-wrap">
          <h2 className="font-sans text-sm font-semibold text-fg-primary">
            Site Subsystem Health
          </h2>
          {downCount > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-sm bg-error-container/60 border border-error/40 px-2 py-0.5 font-mono text-[11px] font-semibold text-error">
              {downCount} Down
            </span>
          ) : degradedCount > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-sm bg-on-tertiary/50 border border-tertiary/40 px-2 py-0.5 font-mono text-[11px] font-semibold text-tertiary">
              {degradedCount} Degraded
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-sm bg-on-primary/60 border border-primary/30 px-2 py-0.5 font-mono text-[11px] font-semibold text-primary">
              All 6 Operational
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenInfrastructure}
          className="inline-flex items-center gap-1 font-sans text-xs font-semibold text-fg-secondary hover:text-primary cursor-pointer"
        >
          <span>Inspect topology</span>
          <ArrowRight size={12} />
        </button>
      </div>

      {filtered.length === 0 ? (
        <div className="py-6 text-center text-xs text-fg-muted">
          {issuesOnly
            ? 'No subsystem errors or degraded services detected.'
            : 'No matching subsystems found.'}
        </div>
      ) : (
        <div className="grid grid-cols-2 xl:grid-cols-3 gap-2">
          {filtered.map((ep) => {
            const isDown = ep.status === 'down';
            const isDegraded = ep.status === 'degraded';
            const statusBorder = isDown
              ? 'border-error/50 bg-error-container/20'
              : isDegraded
                ? 'border-tertiary/50 bg-on-tertiary/15'
                : 'border-default bg-surface-lowest hover:bg-surface-container/70';

            return (
              <button
                key={ep.path}
                type="button"
                onClick={() => onInspect({ kind: 'endpoint', endpoint: ep })}
                className={`rounded-md border p-2 sm:p-2.5 text-left flex items-center justify-between gap-1.5 sm:gap-2 transition-colors cursor-pointer ${statusBorder}`}
              >
                <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                  {isDown ? (
                    <XCircle size={15} weight="fill" className="text-error shrink-0" />
                  ) : isDegraded ? (
                    <WarningCircle size={15} weight="fill" className="text-tertiary shrink-0" />
                  ) : (
                    <CheckCircle size={15} weight="fill" className="text-primary shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="font-sans text-[11px] sm:text-xs font-semibold text-fg-primary truncate">
                      {ep.name}
                    </div>
                    <div className="hidden sm:block font-mono text-[10px] text-fg-muted truncate">
                      {ep.path}
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0 font-mono">
                  <div className="text-xs font-semibold text-fg-primary tabular-nums">
                    {ep.latencyMs}ms
                  </div>
                  <div
                    className={`text-[10px] tabular-nums ${
                      ep.errorCount > 0
                        ? 'text-error font-semibold'
                        : 'text-fg-muted'
                    }`}
                  >
                    {ep.errorCount > 0
                      ? `${ep.errorCount} err`
                      : `${ep.uptimePct.toFixed(1)}% up`}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
};
