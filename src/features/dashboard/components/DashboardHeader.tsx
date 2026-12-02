import React from 'react';
import {
  ArrowsClockwise,
  CloudCheck,
  Database,
  GlobeHemisphereWest,
  MapTrifold,
  ShieldCheck,
  SquaresFour,
} from '@phosphor-icons/react';
import type { DashboardViewMode } from '../types/dashboard.types';

interface DashboardHeaderProps {
  isRefreshing?: boolean;
  onRefresh?: () => void;
  lastSyncedAt?: string;
  viewMode?: DashboardViewMode;
  onViewModeChange?: (mode: DashboardViewMode) => void;
}

export const DashboardHeader: React.FC<DashboardHeaderProps> = ({
  isRefreshing = false,
  onRefresh,
  lastSyncedAt,
  viewMode = 'overview',
  onViewModeChange,
}) => {
  const formattedTime = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : null;

  return (
    <header className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5 pb-0.5">
      <div className="flex flex-col gap-0.5">
        <div className="flex items-center gap-2 flex-wrap">
          <h1 className="font-display text-xl font-semibold tracking-tight text-fg-primary">
            Dashboard
          </h1>
          <span
            role="status"
            className="inline-flex items-center gap-1.5 rounded-sm bg-on-primary border border-default px-2 py-0.5 text-xs font-semibold text-primary"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" />
            Live Vault
          </span>
        </div>
        <p className="text-xs text-fg-secondary">
          {viewMode === 'globe'
            ? '3D interactive global domain routing topology & Cloudflare edge station telemetry.'
            : viewMode === 'flatmap'
            ? 'Global flat map routing intelligence & regional edge comparison across active domains.'
            : viewMode === 'threat-defense'
            ? 'Behavioral intrusion prevention, security flow pipeline, threat telemetry graphs & 0% false-positive verification.'
            : 'System telemetry, routing topology, and cross-vault security metrics.'}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs shrink-0">
        {/* View Mode Switcher: Vault Overview vs 3D Global Globe vs Flat Map */}
        {onViewModeChange && (
          <div
            role="tablist"
            aria-label="Dashboard view mode"
            className="inline-flex flex-wrap items-center gap-1 rounded-md border border-default bg-surface-lowest p-1 shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'overview'}
              onClick={() => onViewModeChange('overview')}
              className={`inline-flex items-center gap-1.5 rounded-sm px-2.5 py-1 text-[11px] font-semibold transition-colors duration-100 cursor-pointer leading-none ${
                viewMode === 'overview'
                  ? 'bg-on-primary border border-primary text-primary'
                  : 'text-fg-secondary hover:text-fg-primary hover:bg-surface-high border border-transparent'
              }`}
            >
              <SquaresFour size={13} weight="duotone" className="shrink-0" />
              <span>Overview</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'globe'}
              onClick={() => onViewModeChange('globe')}
              className={`hidden lg:inline-flex items-center gap-1.5 rounded-sm px-2.5 py-1 text-[11px] font-semibold transition-colors duration-100 cursor-pointer leading-none ${
                viewMode === 'globe'
                  ? 'bg-on-secondary border border-secondary text-secondary'
                  : 'text-fg-secondary hover:text-fg-primary hover:bg-surface-high border border-transparent'
              }`}
            >
              <GlobeHemisphereWest
                size={13}
                weight="duotone"
                className={viewMode === 'globe' ? 'animate-spin text-secondary shrink-0' : 'text-secondary shrink-0'}
                style={viewMode === 'globe' ? { animationDuration: '10s' } : undefined}
              />
              <span>Global Globe</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'flatmap'}
              onClick={() => onViewModeChange('flatmap')}
              className={`hidden lg:inline-flex items-center gap-1.5 rounded-sm px-2.5 py-1 text-[11px] font-semibold transition-colors duration-100 cursor-pointer leading-none ${
                viewMode === 'flatmap'
                  ? 'bg-on-tertiary border border-tertiary text-tertiary'
                  : 'text-fg-secondary hover:text-fg-primary hover:bg-surface-high border border-transparent'
              }`}
            >
              <MapTrifold size={13} weight="duotone" className="text-tertiary shrink-0" />
              <span>Flat Map</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'threat-defense'}
              onClick={() => onViewModeChange('threat-defense')}
              className={`inline-flex items-center gap-1.5 rounded-sm px-2.5 py-1 text-[11px] font-semibold transition-colors duration-100 cursor-pointer leading-none ${
                viewMode === 'threat-defense'
                  ? 'bg-on-primary border border-primary text-primary'
                  : 'text-fg-secondary hover:text-fg-primary hover:bg-surface-high border border-transparent'
              }`}
            >
              <ShieldCheck size={13} weight="duotone" className="text-primary shrink-0" />
              <span>Threat Defense</span>
            </button>
          </div>
        )}

        {/* Edge status badge */}
        <div className="hidden md:inline-flex items-center gap-1.5 rounded-md border border-default bg-surface-low px-3 py-1.5 font-mono text-[11px] text-fg-secondary shrink-0">
          <CloudCheck size={14} weight="duotone" className="text-tertiary shrink-0" />
          <span>Edge: <strong className="text-fg-primary font-semibold">Cloudflare</strong></span>
        </div>

        {/* D1 Storage badge */}
        <div className="hidden lg:inline-flex items-center gap-1.5 rounded-md border border-default bg-surface-low px-3 py-1.5 font-mono text-[11px] text-fg-secondary shrink-0">
          <Database size={14} weight="duotone" className="text-primary shrink-0" />
          <span>Storage: <strong className="text-primary font-semibold">D1 Connected</strong></span>
        </div>

        {/* Refresh button */}
        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            title={formattedTime ? `Last updated: ${formattedTime}` : 'Refresh telemetry'}
            className="inline-flex items-center justify-center gap-1.5 rounded-md border border-default bg-surface-container hover:bg-surface-high px-3 py-1.5 text-xs font-semibold text-fg-primary transition-colors duration-100 cursor-pointer disabled:opacity-60 shrink-0"
          >
            <ArrowsClockwise
              size={13}
              weight="bold"
              className={isRefreshing ? 'animate-spin text-primary' : 'text-primary'}
            />
            <span className="hidden sm:inline">
              {isRefreshing ? 'Syncing...' : 'Refresh'}
            </span>
          </button>
        )}
      </div>
    </header>
  );
};
