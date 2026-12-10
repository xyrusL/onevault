import React from 'react';
import { Globe } from '@phosphor-icons/react';
import type { PortalSectionId } from '../../../shared/layouts/portal-layout';
import type { DashboardStats } from '../types/dashboard.types';

interface DashboardDomainsCardProps {
  stats: DashboardStats;
  searchQuery?: string;
  onNavigate?: (section: PortalSectionId) => void;
}

export const DashboardDomainsCard: React.FC<DashboardDomainsCardProps> = ({
  stats,
  searchQuery = '',
  onNavigate,
}) => {
  const q = searchQuery.trim().toLowerCase();
  const domains = (stats.globalEdge?.domains ?? []).filter((d) =>
    !q ? true : d.domain.toLowerCase().includes(q) || d.primaryColo.toLowerCase().includes(q)
  );

  return (
    <section className="h-full rounded-lg border border-default bg-surface-low p-4 flex flex-col justify-between gap-2.5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-sans text-sm font-semibold text-fg-primary">
          Domains &amp; DNS
        </h2>
        <button
          type="button"
          onClick={() => onNavigate?.('domains')}
          className="font-sans text-xs font-medium text-fg-secondary hover:text-primary cursor-pointer"
        >
          Manage
        </button>
      </div>

      {domains.length === 0 ? (
        <div className="py-4 text-center text-xs text-fg-muted">
          No data yet
        </div>
      ) : (
        <div className="divide-y divide-subtle">
          {domains.slice(0, 4).map((d) => (
            <button
              key={d.domain}
              type="button"
              onClick={() => onNavigate?.('domains')}
              className="w-full flex items-center justify-between gap-2 py-1.5 text-left hover:bg-surface-container/50 rounded px-1 -mx-1 transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <Globe size={13} weight="duotone" className="text-primary shrink-0" />
                <span className="font-mono text-xs font-medium text-fg-primary truncate">
                  {d.domain}
                </span>
              </span>
              <span className="font-mono text-[11px] text-fg-secondary tabular-nums shrink-0">
                {d.uptimePct.toFixed(1)}% · {d.primaryColo}
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
};
