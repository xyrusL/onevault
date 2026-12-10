import React, { useEffect, useRef, useState } from 'react';
import {
  CaretDown,
  CheckCircle,
  CloudCheck,
  Database,
  DotsThree,
  FolderPlus,
  GearSix,
  MagnifyingGlass,
  Plus,
  Sparkle,
  Tag,
  X,
} from '@phosphor-icons/react';
import { CustomSelect, type SelectOption } from '../../../shared/components/forms';
import { useServiceBadgeStyle } from '../context/ServiceBadgeStyleContext';
import type {
  MailActivityTypeFilter,
  MailStatusFilter,
  MailTimeRangeFilter,
  MailViewMode,
  ServiceBadgeStyle,
} from '../types/mail.types';
import { UNLABELED_SERVICE_KEY } from '../utils/mail-service-rules.utils';
import {
  ServiceMultiSelect,
  type ServiceCountOption,
} from './ServiceMultiSelect';

export interface MailStatCardCounts {
  totalAliases: number;
  inbound7d: number;
  dormant: number;
  unlabeled: number;
  deliveredLabel: string;
}

interface MailHeaderProps {
  viewMode: MailViewMode;
  onViewModeChange: (mode: MailViewMode) => void;
  stats: MailStatCardCounts;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  selectedServices: string[];
  onSelectedServicesChange: (services: string[]) => void;
  serviceOptions: ServiceCountOption[];
  typeFilter: MailActivityTypeFilter;
  onTypeFilterChange: (t: MailActivityTypeFilter) => void;
  timeRange: MailTimeRangeFilter;
  onTimeRangeChange: (r: MailTimeRangeFilter) => void;
  statusFilter: MailStatusFilter;
  onStatusFilterChange: (s: MailStatusFilter) => void;
  hasActiveFilters: boolean;
  onClearFilters: () => void;
  onNewAlias: () => void;
  onNewSubdomain: () => void;
  onReviewDormant: () => void;
}

const TYPE_OPTIONS: SelectOption[] = [
  { value: 'all', label: 'All types' },
  { value: 'login-code', label: 'Login codes' },
  { value: 'security-alert', label: 'Security alerts' },
  { value: 'order', label: 'Orders' },
  { value: 'marketing', label: 'Marketing' },
];

const TYPE_QUICK_CHIPS: Array<{ id: MailActivityTypeFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'login-code', label: 'Login codes' },
  { id: 'security-alert', label: 'Security alerts' },
  { id: 'order', label: 'Orders' },
  { id: 'marketing', label: 'Marketing' },
];

const RANGE_OPTIONS: SelectOption[] = [
  { value: 'all', label: 'All time' },
  { value: '24h', label: 'Last 24h' },
  { value: '7d', label: 'Last 7d' },
  { value: '30d', label: 'Last 30d' },
];

export const MailHeader: React.FC<MailHeaderProps> = ({
  viewMode,
  onViewModeChange,
  stats,
  searchQuery,
  onSearchChange,
  selectedServices,
  onSelectedServicesChange,
  serviceOptions,
  typeFilter,
  onTypeFilterChange,
  timeRange,
  onTimeRangeChange,
  statusFilter,
  onStatusFilterChange,
  hasActiveFilters,
  onClearFilters,
  onNewAlias,
  onNewSubdomain,
  onReviewDormant,
}) => {
  const { badgeStyle, setBadgeStyle } = useServiceBadgeStyle();
  const [isStatusOpen, setIsStatusOpen] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const statusRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isStatusOpen && !isMenuOpen) return;
    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (statusRef.current && !statusRef.current.contains(target)) {
        setIsStatusOpen(false);
      }
      if (menuRef.current && !menuRef.current.contains(target)) {
        setIsMenuOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsStatusOpen(false);
        setIsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, [isStatusOpen, isMenuOpen]);

  const showUnlabeled = stats.unlabeled > 0;
  const isUnlabeledSelected =
    selectedServices.length === 1 && selectedServices[0] === UNLABELED_SERVICE_KEY;

  return (
    <header className="space-y-2.5">
      {/* 1. Top Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="font-display text-xl font-semibold tracking-tight text-fg-primary">
              Mail
            </h1>

            <div ref={statusRef} className="relative">
              <button
                type="button"
                onClick={() => setIsStatusOpen((p) => !p)}
                aria-expanded={isStatusOpen}
                className="inline-flex items-center gap-1.5 rounded-sm border bg-on-primary/60 border-primary/30 text-primary px-2 py-0.5 text-xs font-semibold cursor-pointer"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                <span>Healthy</span>
                <CaretDown size={11} weight="bold" />
              </button>

              {isStatusOpen && (
                <div className="ov-dropdown-menu absolute left-0 mt-1.5 z-50 w-64 rounded-lg bg-surface-low border border-default p-3 shadow-card space-y-2">
                  <div className="font-sans text-xs font-semibold text-fg-primary border-b border-subtle pb-1.5">
                    Mail Infrastructure
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 text-fg-secondary">
                      <CloudCheck size={14} weight="duotone" className="text-primary" />
                      <span>Cloudflare Relay</span>
                    </span>
                    <span className="font-mono font-semibold text-primary">Active</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 text-fg-secondary">
                      <Database size={14} weight="duotone" className="text-primary" />
                      <span>D1 Storage</span>
                    </span>
                    <span className="font-mono font-semibold text-primary">Connected</span>
                  </div>
                  <div className="flex items-center justify-between text-xs pt-1 border-t border-subtle">
                    <span className="inline-flex items-center gap-1.5 text-fg-secondary">
                      <CheckCircle size={14} weight="duotone" className="text-primary" />
                      <span>Delivery Health</span>
                    </span>
                    <span className="font-mono font-semibold text-primary">
                      {stats.deliveredLabel}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div
            role="tablist"
            aria-label="Mail view mode"
            className="inline-flex items-center gap-0.5 rounded-md border border-default bg-surface-lowest p-0.5"
          >
            {(
              [
                { id: 'folders', label: 'Folders' },
                { id: 'aliases', label: 'All aliases' },
                { id: 'activity', label: 'Activity' },
              ] as const
            ).map((tab) => {
              const active = viewMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onViewModeChange(tab.id)}
                  className={`px-2.5 py-1 rounded-sm text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-fg-primary text-canvas'
                      : 'text-fg-secondary hover:text-fg-primary hover:bg-surface-high'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onNewAlias}
            className="inline-flex items-center gap-1.5 rounded-md bg-primary hover:bg-primary-container text-on-primary px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer"
          >
            <Plus size={13} weight="bold" />
            <span>New email</span>
          </button>

          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={() => setIsMenuOpen((p) => !p)}
              aria-expanded={isMenuOpen}
              aria-label="More mail actions"
              className="inline-flex items-center justify-center rounded-md border border-default bg-surface-low hover:bg-surface-high p-1.5 text-fg-secondary hover:text-fg-primary cursor-pointer"
            >
              <DotsThree size={16} weight="bold" />
            </button>

            {isMenuOpen && (
              <div
                role="menu"
                className="ov-dropdown-menu absolute right-0 mt-1.5 z-50 w-52 rounded-lg bg-surface-low border border-default p-1.5 shadow-card space-y-1"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsMenuOpen(false);
                    onNewSubdomain();
                  }}
                  className="flex w-full items-center gap-2 rounded-sm px-2.5 py-1.5 text-xs font-medium text-fg-secondary hover:bg-surface-container hover:text-fg-primary cursor-pointer"
                >
                  <FolderPlus size={14} weight="duotone" className="text-secondary" />
                  <span>New subdomain</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsMenuOpen(false);
                    onReviewDormant();
                  }}
                  className="flex w-full items-center gap-2 rounded-sm px-2.5 py-1.5 text-xs font-medium text-fg-secondary hover:bg-surface-container hover:text-fg-primary cursor-pointer"
                >
                  <Sparkle size={14} weight="duotone" className="text-tertiary" />
                  <span>Review dormant ({stats.dormant})</span>
                </button>

                <div className="border-t border-subtle pt-1.5 mt-1 px-2 py-1 space-y-1">
                  <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase text-fg-muted">
                    <GearSix size={11} />
                    <span>Service Chips</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {(['both', 'icon', 'name'] as ServiceBadgeStyle[]).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setBadgeStyle(s)}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-mono capitalize cursor-pointer ${
                          badgeStyle === s
                            ? 'bg-fg-primary text-canvas font-semibold'
                            : 'bg-surface-lowest text-fg-secondary hover:text-fg-primary'
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 2. Stat Strip (Hidden on Activity tab to maximize vertical space) */}
      {viewMode !== 'activity' && (
        <div
          className={`grid grid-cols-2 gap-2 ${
            showUnlabeled ? 'sm:grid-cols-4' : 'sm:grid-cols-3'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              onViewModeChange('aliases');
              onStatusFilterChange('all');
            }}
            className={`rounded-lg border p-2.5 text-left transition-colors cursor-pointer ${
              statusFilter === 'all' && viewMode === 'aliases'
                ? 'border-primary/40 bg-surface-container'
                : 'border-default bg-surface-low hover:bg-surface-container'
            }`}
          >
            <div className="font-sans text-[11px] font-semibold text-fg-secondary">Aliases</div>
            <div className="font-mono text-base font-semibold text-fg-primary tabular-nums mt-0.5">
              {stats.totalAliases}
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              onViewModeChange('activity');
              onTimeRangeChange('7d');
            }}
            className="rounded-lg border border-default bg-surface-low hover:bg-surface-container p-2.5 text-left transition-colors cursor-pointer"
          >
            <div className="font-sans text-[11px] font-semibold text-fg-secondary">Inbound 7d</div>
            <div className="font-mono text-base font-semibold text-secondary tabular-nums mt-0.5">
              {stats.inbound7d}
            </div>
          </button>

          <div
            className={`rounded-lg border p-2.5 flex items-center justify-between gap-2 transition-colors ${
              statusFilter === 'dormant'
                ? 'border-tertiary/50 bg-on-tertiary/20'
                : 'border-default bg-surface-low hover:bg-surface-container'
            }`}
          >
            <button
              type="button"
              onClick={onReviewDormant}
              className="text-left flex-1 cursor-pointer"
            >
              <div className="font-sans text-[11px] font-semibold text-fg-secondary">Dormant</div>
              <div
                className={`font-mono text-base font-semibold tabular-nums mt-0.5 ${
                  stats.dormant > 0 ? 'text-tertiary' : 'text-fg-primary'
                }`}
              >
                {stats.dormant}
              </div>
            </button>
            {stats.dormant > 0 && (
              <button
                type="button"
                onClick={onReviewDormant}
                className="text-[11px] font-semibold text-tertiary hover:underline shrink-0 cursor-pointer"
              >
                Review dormant
              </button>
            )}
          </div>

          {showUnlabeled && (
            <button
              type="button"
              onClick={() => {
                onViewModeChange('aliases');
                onSelectedServicesChange(
                  isUnlabeledSelected ? [] : [UNLABELED_SERVICE_KEY]
                );
              }}
              className={`rounded-lg border p-2.5 text-left transition-colors cursor-pointer ${
                isUnlabeledSelected
                  ? 'border-tertiary/50 bg-on-tertiary/20'
                  : 'border-default bg-surface-low hover:bg-surface-container'
              }`}
            >
              <div className="flex items-center justify-between font-sans text-[11px] font-semibold text-fg-secondary">
                <span>Unlabeled</span>
                <Tag size={12} weight="duotone" className="text-tertiary" />
              </div>
              <div className="font-mono text-base font-semibold text-tertiary tabular-nums mt-0.5">
                {stats.unlabeled}
              </div>
            </button>
          )}
        </div>
      )}

      {/* 3. Merged Single-Row Filter Bar */}
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-default bg-surface-low p-2">
          <div className="relative flex-1 min-w-[160px]">
            <MagnifyingGlass
              size={14}
              className="text-fg-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={
                viewMode === 'activity'
                  ? 'Search senders, subjects, or aliases...'
                  : 'Search aliases, domains, or services...'
              }
              aria-label="Search mail"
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

          <ServiceMultiSelect
            selected={selectedServices}
            options={serviceOptions}
            unlabeledCount={stats.unlabeled}
            onChange={onSelectedServicesChange}
          />

          {viewMode === 'activity' && (
            <>
              <div className="min-w-[115px]">
                <CustomSelect
                  value={typeFilter}
                  onChange={(v) => onTypeFilterChange(v as MailActivityTypeFilter)}
                  options={TYPE_OPTIONS}
                  placeholder="Type"
                />
              </div>

              <div className="min-w-[105px]">
                <CustomSelect
                  value={timeRange}
                  onChange={(v) => onTimeRangeChange(v as MailTimeRangeFilter)}
                  options={RANGE_OPTIONS}
                  placeholder="Range"
                />
              </div>

              <div className="hidden xl:inline-flex items-center gap-1 pl-1 border-l border-subtle">
                {TYPE_QUICK_CHIPS.map((c) => {
                  const active = typeFilter === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => onTypeFilterChange(c.id)}
                      className={`px-2 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                        active
                          ? 'bg-fg-primary text-canvas'
                          : 'text-fg-secondary hover:text-fg-primary hover:bg-surface-container'
                      }`}
                    >
                      {c.label}
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {hasActiveFilters && (
            <button
              type="button"
              onClick={onClearFilters}
              className="inline-flex items-center justify-center gap-1 rounded-md border border-default bg-surface-lowest hover:bg-surface-high px-2.5 py-1.5 text-xs font-semibold text-fg-secondary hover:text-fg-primary cursor-pointer"
            >
              <X size={11} weight="bold" />
              <span>Reset</span>
            </button>
          )}
        </div>

        {/* Removable Selected Service Chips */}
        {selectedServices.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 px-0.5">
            {selectedServices.map((svc) => (
              <span
                key={svc}
                className="inline-flex items-center gap-1 rounded-md border border-primary/35 bg-on-primary/30 px-2 py-0.5 font-mono text-[11px] text-fg-primary"
              >
                <span>
                  {svc === UNLABELED_SERVICE_KEY ? 'Unlabeled' : svc}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onSelectedServicesChange(selectedServices.filter((s) => s !== svc))
                  }
                  aria-label={`Remove ${svc} filter`}
                  className="text-fg-muted hover:text-fg-primary cursor-pointer"
                >
                  <X size={10} weight="bold" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>
    </header>
  );
};
