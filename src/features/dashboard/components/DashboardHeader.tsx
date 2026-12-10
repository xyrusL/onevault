import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowsClockwise,
  CaretDown,
  Clock,
  CloudCheck,
  Database,
  EnvelopeSimple,
  Globe,
  HardDrives,
  MapTrifold,
  NotePencil,
  Password,
  Plus,
  ShieldCheck,
  SquaresFour,
} from '@phosphor-icons/react';
import type { PortalSectionId } from '../../../shared/layouts/portal-layout';
import { formatRelativeTime } from '../../passwords/utils/password-strength.utils';
import type {
  CustomDateRange,
  DashboardTimeRange,
  DashboardViewMode,
} from '../types/dashboard.types';

interface DashboardHeaderProps {
  isRefreshing?: boolean;
  onRefresh?: () => void;
  lastSyncedAt?: string;
  overallStatus?: 'operational' | 'degraded' | 'down';
  edgeOnline?: boolean;
  d1Connected?: boolean;
  viewMode: DashboardViewMode;
  onViewModeChange: (mode: DashboardViewMode) => void;
  timeRange: DashboardTimeRange;
  onTimeRangeChange: (range: DashboardTimeRange) => void;
  customRange: CustomDateRange;
  onCustomRangeChange: (range: CustomDateRange) => void;
  onNavigate?: (section: PortalSectionId) => void;
}

const VIEW_TABS: Array<{
  id: DashboardViewMode;
  label: string;
  icon: React.ReactNode;
}> = [
  { id: 'overview', label: 'Overview', icon: <SquaresFour size={13} weight="duotone" /> },
  { id: 'security', label: 'Security', icon: <ShieldCheck size={13} weight="duotone" /> },
  { id: 'infrastructure', label: 'Infrastructure', icon: <HardDrives size={13} weight="duotone" /> },
  { id: 'map', label: 'Map', icon: <MapTrifold size={13} weight="duotone" /> },
];

const TIME_RANGES: Array<{ id: DashboardTimeRange; label: string }> = [
  { id: 'live', label: 'Live' },
  { id: '1h', label: '1h' },
  { id: '24h', label: '24h' },
  { id: '7d', label: '7d' },
  { id: '30d', label: '30d' },
  { id: 'custom', label: 'Custom' },
];

export const DashboardHeader: React.FC<DashboardHeaderProps> = ({
  isRefreshing = false,
  onRefresh,
  lastSyncedAt,
  overallStatus = 'operational',
  edgeOnline = true,
  d1Connected = true,
  viewMode,
  onViewModeChange,
  timeRange,
  onTimeRangeChange,
  customRange,
  onCustomRangeChange,
  onNavigate,
}) => {
  const [isStatusOpen, setIsStatusOpen] = useState(false);
  const [isNewOpen, setIsNewOpen] = useState(false);
  const statusRef = useRef<HTMLDivElement>(null);
  const newMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isStatusOpen && !isNewOpen) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (statusRef.current && !statusRef.current.contains(target)) {
        setIsStatusOpen(false);
      }
      if (newMenuRef.current && !newMenuRef.current.contains(target)) {
        setIsNewOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsStatusOpen(false);
        setIsNewOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isStatusOpen, isNewOpen]);

  const statusMeta =
    overallStatus === 'down'
      ? {
          label: 'System issue',
          dot: 'bg-error',
          pill: 'bg-error-container/50 border-error/40 text-error',
        }
      : overallStatus === 'degraded'
        ? {
            label: 'Degraded performance',
            dot: 'bg-tertiary',
            pill: 'bg-on-tertiary/50 border-tertiary/40 text-tertiary',
          }
        : {
            label: 'All systems normal',
            dot: 'bg-primary',
            pill: 'bg-on-primary/60 border-primary/30 text-primary',
          };

  const subtitle =
    viewMode === 'security'
      ? 'Vault health, reuse exposure, 2FA coverage, and behavioral threat defense.'
      : viewMode === 'infrastructure'
        ? 'API latency percentiles, error rates, request volume, and endpoint diagnostics.'
        : viewMode === 'map'
          ? 'Global edge routing topology, regional traffic, and firewall threat telemetry.'
          : 'Vault posture, security priorities, and live infrastructure telemetry.';

  return (
    <div className="space-y-2.5">
      <header className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="font-display text-xl font-semibold tracking-tight text-fg-primary">
              Dashboard
            </h1>

            {/* Single Status Pill + Popover */}
            <div ref={statusRef} className="relative">
              <button
                type="button"
                onClick={() => setIsStatusOpen((prev) => !prev)}
                aria-expanded={isStatusOpen}
                className={`inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 text-xs font-semibold cursor-pointer transition-colors ${statusMeta.pill}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dot}`} />
                <span>{statusMeta.label}</span>
                <CaretDown size={11} weight="bold" />
              </button>

              {isStatusOpen && (
                <div className="ov-dropdown-menu absolute left-0 mt-1.5 z-50 w-64 rounded-lg bg-surface-low border border-default p-3 shadow-card space-y-2.5">
                  <div className="flex items-center justify-between border-b border-subtle pb-2">
                    <span className="font-sans text-xs font-semibold text-fg-primary">
                      Infrastructure Status
                    </span>
                    <span className="font-mono text-[11px] text-fg-muted">
                      {lastSyncedAt ? formatRelativeTime(lastSyncedAt) : 'Just now'}
                    </span>
                  </div>

                  <div className="space-y-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-fg-secondary">
                        <CloudCheck size={14} weight="duotone" className="text-primary" />
                        <span>Cloudflare Edge</span>
                      </span>
                      <span className="font-mono font-semibold text-primary">
                        {edgeOnline ? 'Online' : 'Offline'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-fg-secondary">
                        <Database size={14} weight="duotone" className="text-primary" />
                        <span>D1 Storage</span>
                      </span>
                      <span className="font-mono font-semibold text-primary">
                        {d1Connected ? 'Connected' : 'Disconnected'}
                      </span>
                    </div>
                  </div>

                  {onRefresh && (
                    <button
                      type="button"
                      onClick={() => {
                        onRefresh();
                        setIsStatusOpen(false);
                      }}
                      disabled={isRefreshing}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-md border border-default bg-surface-container hover:bg-surface-high px-2.5 py-1.5 text-xs font-semibold text-fg-primary cursor-pointer disabled:opacity-60"
                    >
                      <ArrowsClockwise
                        size={13}
                        weight="bold"
                        className={isRefreshing ? 'animate-spin text-primary' : 'text-primary'}
                      />
                      <span>{isRefreshing ? 'Refreshing...' : 'Refresh now'}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
          <p className="text-xs text-fg-secondary mt-0.5">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 w-full xl:w-auto">
          {/* 4-Tab Switcher: Overview | Security | Infrastructure | Map */}
          <div
            role="tablist"
            aria-label="Dashboard sections"
            className="grid grid-cols-4 sm:inline-flex items-center gap-1 rounded-md border border-default bg-surface-lowest p-1 flex-1 sm:flex-initial"
          >
            {VIEW_TABS.map((tab) => {
              const isSelected = viewMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => onViewModeChange(tab.id)}
                  title={tab.label}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-sm px-2 sm:px-2.5 py-1.5 sm:py-1 text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer leading-none ${
                    isSelected
                      ? 'bg-fg-primary text-canvas'
                      : 'text-fg-secondary hover:text-fg-primary hover:bg-surface-high'
                  }`}
                >
                  {tab.icon}
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* + New Menu */}
          {onNavigate && (
            <div ref={newMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setIsNewOpen((prev) => !prev)}
                aria-expanded={isNewOpen}
                aria-haspopup="menu"
                aria-label="Create new item"
                className="inline-flex items-center gap-1.5 rounded-md bg-primary hover:bg-primary-container text-on-primary px-2.5 sm:px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer"
              >
                <Plus size={13} weight="bold" />
                <span className="hidden sm:inline">New</span>
                <CaretDown size={11} weight="bold" />
              </button>

              {isNewOpen && (
                <div
                  role="menu"
                  className="ov-dropdown-menu absolute right-0 mt-1.5 z-50 w-44 rounded-lg bg-surface-low border border-default p-1 shadow-card"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsNewOpen(false);
                      onNavigate('passwords');
                    }}
                    className="flex w-full items-center gap-2 rounded-sm px-2.5 py-1.5 text-xs font-medium text-fg-secondary hover:bg-surface-container hover:text-fg-primary cursor-pointer"
                  >
                    <Password size={14} weight="duotone" className="text-primary" />
                    <span>New Credential</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsNewOpen(false);
                      onNavigate('mail');
                    }}
                    className="flex w-full items-center gap-2 rounded-sm px-2.5 py-1.5 text-xs font-medium text-fg-secondary hover:bg-surface-container hover:text-fg-primary cursor-pointer"
                  >
                    <EnvelopeSimple size={14} weight="duotone" className="text-secondary" />
                    <span>New Mail Alias</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsNewOpen(false);
                      onNavigate('notes');
                    }}
                    className="flex w-full items-center gap-2 rounded-sm px-2.5 py-1.5 text-xs font-medium text-fg-secondary hover:bg-surface-container hover:text-fg-primary cursor-pointer"
                  >
                    <NotePencil size={14} weight="duotone" className="text-tertiary" />
                    <span>New Note</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsNewOpen(false);
                      onNavigate('domains');
                    }}
                    className="flex w-full items-center gap-2 rounded-sm px-2.5 py-1.5 text-xs font-medium text-fg-secondary hover:bg-surface-container hover:text-fg-primary cursor-pointer"
                  >
                    <Globe size={14} weight="duotone" className="text-fg-primary" />
                    <span>Add Domain</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </header>

      {/* Sticky Global Time Range Bar */}
      <div className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-2 rounded-md border border-default bg-surface-low/95 backdrop-blur-sm px-3 py-1.5">
        <div className="flex items-center gap-2">
          <Clock size={13} className="text-fg-muted shrink-0" />
          <span className="font-sans text-xs font-semibold text-fg-secondary">
            Time Range
          </span>
          <div className="inline-flex flex-wrap items-center gap-0.5 rounded bg-surface-lowest border border-default p-0.5">
            {TIME_RANGES.map((r) => {
              const active = timeRange === r.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => onTimeRangeChange(r.id)}
                  className={`px-2 py-0.5 rounded-sm font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-fg-primary text-canvas'
                      : 'text-fg-secondary hover:text-fg-primary hover:bg-surface-high'
                  }`}
                >
                  {r.label}
                </button>
              );
            })}
          </div>
        </div>

        {timeRange === 'custom' && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <input
              type="date"
              value={customRange.start}
              onChange={(e) =>
                onCustomRangeChange({ ...customRange, start: e.target.value })
              }
              aria-label="Start date"
              className="rounded border border-default bg-surface-lowest px-2 py-0.5 font-mono text-[11px] text-fg-primary focus:border-focus focus:outline-none"
            />
            <span className="text-fg-muted text-[11px]">to</span>
            <input
              type="date"
              value={customRange.end}
              onChange={(e) =>
                onCustomRangeChange({ ...customRange, end: e.target.value })
              }
              aria-label="End date"
              className="rounded border border-default bg-surface-lowest px-2 py-0.5 font-mono text-[11px] text-fg-primary focus:border-focus focus:outline-none"
            />
          </div>
        )}
      </div>
    </div>
  );
};
