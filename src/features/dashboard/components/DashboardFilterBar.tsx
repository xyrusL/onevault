import React, { useState } from 'react';
import {
  ArrowsClockwise,
  EnvelopeSimple,
  MagnifyingGlass,
  NotePencil,
  Password,
  Pulse,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import type { PortalSectionId } from '../../../shared/layouts/portal-layout';
import { dashboardService } from '../services/dashboard.service';

interface DashboardFilterBarProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  issuesOnly: boolean;
  onIssuesOnlyChange: (value: boolean) => void;
  issueCount: number;
  isRefreshing?: boolean;
  onRefresh: () => void;
  onNavigate?: (section: PortalSectionId) => void;
}

export const DashboardFilterBar: React.FC<DashboardFilterBarProps> = ({
  searchQuery,
  onSearchChange,
  issuesOnly,
  onIssuesOnlyChange,
  issueCount,
  isRefreshing = false,
  onRefresh,
  onNavigate,
}) => {
  const [isPinging, setIsPinging] = useState(false);
  const [pingResult, setPingResult] = useState<string | null>(null);

  const handleQuickPing = async () => {
    setIsPinging(true);
    try {
      const res = await dashboardService.pingEdge();
      setPingResult(res.status === 'ok' ? `${res.latencyMs}ms OK` : 'ERR');
      window.setTimeout(() => setPingResult(null), 4000);
    } finally {
      setIsPinging(false);
    }
  };

  return (
    <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5 rounded-lg border border-default bg-surface-low px-3 py-2">
      {/* Search Input */}
      <div className="relative flex-1 min-w-[200px] xl:max-w-md">
        <MagnifyingGlass
          size={14}
          className="text-fg-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
        />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search services, domains, notes, credentials, activity..."
          aria-label="Filter overview dashboard"
          className="w-full pl-8 pr-7 py-1.5 rounded-md bg-surface-lowest border border-default text-xs text-fg-primary placeholder:text-fg-placeholder focus:border-focus focus:outline-none"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            aria-label="Clear search"
            className="absolute right-2 top-1/2 -translate-y-1/2 text-fg-muted hover:text-fg-primary cursor-pointer"
          >
            <X size={12} weight="bold" />
          </button>
        )}
      </div>

      {/* Quick Actions + Issues Only */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={onRefresh}
          disabled={isRefreshing}
          aria-label="Re-check live telemetry"
          title="Re-check live telemetry"
          className="inline-flex items-center gap-1.5 rounded-md border border-default bg-surface-lowest hover:bg-surface-high px-2 sm:px-2.5 py-1 text-[11px] font-semibold text-fg-primary transition-colors cursor-pointer disabled:opacity-60"
        >
          <ArrowsClockwise
            size={13}
            weight="bold"
            className={isRefreshing ? 'animate-spin text-primary' : 'text-primary'}
          />
          <span className="hidden sm:inline">{isRefreshing ? 'Checking...' : 'Re-check'}</span>
        </button>

        <button
          type="button"
          onClick={() => void handleQuickPing()}
          disabled={isPinging}
          aria-label="Ping Edge"
          title="Ping Edge"
          className="inline-flex items-center gap-1.5 rounded-md border border-default bg-surface-lowest hover:bg-surface-high px-2 sm:px-2.5 py-1 text-[11px] font-semibold text-fg-primary transition-colors cursor-pointer disabled:opacity-60"
        >
          <Pulse
            size={13}
            weight="bold"
            className={isPinging ? 'animate-pulse text-secondary' : 'text-secondary'}
          />
          <span className={pingResult ? 'inline' : 'hidden sm:inline'}>
            {pingResult ? `Edge ${pingResult}` : isPinging ? 'Pinging...' : 'Ping Edge'}
          </span>
        </button>

        {onNavigate && (
          <>
            <button
              type="button"
              onClick={() => onNavigate('passwords')}
              aria-label="Add credential"
              title="Add credential"
              className="inline-flex items-center gap-1 rounded-md border border-default bg-surface-lowest hover:bg-surface-high px-2 sm:px-2.5 py-1 text-[11px] font-semibold text-fg-secondary hover:text-fg-primary transition-colors cursor-pointer"
            >
              <Password size={13} weight="duotone" className="text-primary" />
              <span className="hidden sm:inline">+ Credential</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('mail')}
              aria-label="Add mail alias"
              title="Add mail alias"
              className="inline-flex items-center gap-1 rounded-md border border-default bg-surface-lowest hover:bg-surface-high px-2 sm:px-2.5 py-1 text-[11px] font-semibold text-fg-secondary hover:text-fg-primary transition-colors cursor-pointer"
            >
              <EnvelopeSimple size={13} weight="duotone" className="text-secondary" />
              <span className="hidden sm:inline">+ Alias</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('notes')}
              aria-label="Add note"
              title="Add note"
              className="inline-flex items-center gap-1 rounded-md border border-default bg-surface-lowest hover:bg-surface-high px-2 sm:px-2.5 py-1 text-[11px] font-semibold text-fg-secondary hover:text-fg-primary transition-colors cursor-pointer"
            >
              <NotePencil size={13} weight="duotone" className="text-tertiary" />
              <span className="hidden sm:inline">+ Note</span>
            </button>
          </>
        )}

        <button
          type="button"
          onClick={() => onIssuesOnlyChange(!issuesOnly)}
          aria-pressed={issuesOnly}
          aria-label="Toggle issues only"
          title="Issues only"
          className={`inline-flex items-center gap-1.5 rounded-md border px-2 sm:px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ml-auto sm:ml-0 ${
            issuesOnly
              ? 'bg-error-container/60 border-error/50 text-error'
              : 'bg-surface-lowest border-default text-fg-secondary hover:text-fg-primary hover:bg-surface-high'
          }`}
        >
          <WarningCircle size={13} weight={issuesOnly ? 'fill' : 'duotone'} />
          <span className="hidden sm:inline">Issues Only</span>
          {issueCount > 0 && (
            <span className="font-mono tabular-nums px-1 rounded bg-error/15 text-error">
              {issueCount}
            </span>
          )}
        </button>
      </div>
    </div>
  );
};
