import React from 'react';
import {
  ArrowsClockwise,
  Globe,
  Table,
} from '@phosphor-icons/react';

interface DomainsHeaderProps {
  onRefresh: () => void;
  isRefreshing: boolean;
  showOverviewTable: boolean;
  onToggleOverviewTable: () => void;
}

export const DomainsHeader: React.FC<DomainsHeaderProps> = ({
  onRefresh,
  isRefreshing,
  showOverviewTable,
  onToggleOverviewTable,
}) => {
  return (
    <header className="flex items-center justify-between gap-2.5 pb-2.5 border-b border-default">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-on-primary border border-primary/40 text-primary">
          <Globe size={17} weight="duotone" />
        </div>

        <div className="min-w-0">
          <h1 className="font-display text-lg sm:text-xl font-semibold tracking-tight text-fg-primary truncate">
            Domain Management
          </h1>
          <p className="mt-0.5 text-[11px] sm:text-xs text-fg-secondary truncate">
            <span className="sm:hidden">Cloudflare DNS &amp; subdomain routing</span>
            <span className="hidden sm:inline">
              Manage web domains, subdomains, and Cloudflare DNS records with instant updates.
            </span>
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <button
          type="button"
          onClick={onToggleOverviewTable}
          title="Toggle domain directory overview table"
          className={`flex h-8 sm:h-8.5 items-center justify-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition-colors duration-100 cursor-pointer ${
            showOverviewTable
              ? 'bg-on-primary text-primary border border-primary'
              : 'bg-surface-container border border-default text-fg-secondary hover:text-fg-primary hover:bg-surface-high'
          }`}
        >
          <Table size={14} weight="duotone" />
          <span className="hidden md:inline">{showOverviewTable ? 'Hide Domains Table' : 'All Domains Table'}</span>
          <span className="hidden sm:inline md:hidden">Table</span>
        </button>

        <button
          type="button"
          onClick={onRefresh}
          disabled={isRefreshing}
          aria-label="Refresh domain data"
          className="flex h-8 w-8 sm:h-8.5 sm:w-auto items-center justify-center gap-1.5 rounded-md border border-default bg-surface-container hover:bg-surface-high sm:px-2.5 text-xs font-semibold text-fg-secondary hover:text-fg-primary transition-colors duration-100 cursor-pointer disabled:opacity-50"
        >
          <ArrowsClockwise
            size={14}
            weight="bold"
            className={isRefreshing ? 'animate-spin text-primary' : 'text-primary'}
          />
          <span className="hidden sm:inline">Refresh</span>
        </button>
      </div>
    </header>
  );
};
