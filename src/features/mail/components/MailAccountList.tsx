import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckSquare,
  Pause,
  Play,
  Plus,
  Trash,
  X,
} from '@phosphor-icons/react';
import { PaginationBar } from '../../../shared/components/pagination';
import type { PasswordCredential } from '../../passwords/types/passwords.types';
import type {
  MailAccountItem,
  MailAliasControl,
  MailSortColumn,
  MailSortDirection,
  MailStatusFilter,
} from '../types/mail.types';
import type { AccountServiceDetectionSummary } from '../types/mail-service-detector.types';
import {
  findLinkedCredentials,
  getAliasLifecycleStatus,
} from '../utils/mail-intelligence.utils';
import type {
  CustomServiceDef,
  UserServiceRule,
} from '../utils/mail-service-rules.utils';
import { MailAccountRow } from './MailAccountRow';

interface MailAccountListProps {
  accounts: MailAccountItem[];
  detectionByAccountId: Map<string, AccountServiceDetectionSummary>;
  controlsByAccountId: Record<string, MailAliasControl>;
  credentials: PasswordCredential[];
  serviceRules: UserServiceRule[];
  customServices: CustomServiceDef[];
  selectedAccountId?: string | null;
  statusFilter: MailStatusFilter;
  onStatusFilterChange: (status: MailStatusFilter) => void;
  showFolderColumn?: boolean;
  hasActiveFilters: boolean;
  onSelectAccount: (account: MailAccountItem) => void;
  onTogglePause: (accountId: string, paused: boolean) => void;
  onCopyAddress: (email: string) => void;
  onSaveServiceRule: (rule: UserServiceRule) => void;
  onCreateCustomService: (def: CustomServiceDef) => void;
  onBulkPause: (ids: string[], paused: boolean) => void;
  onBulkDelete: (ids: string[]) => void;
  onNewAlias: () => void;
  onResetFilters: () => void;
}

const PAGE_SIZE = 30;

const STATUS_TABS: Array<{ id: MailStatusFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'dormant', label: 'Dormant' },
  { id: 'paused', label: 'Paused' },
];

export const MailAccountList: React.FC<MailAccountListProps> = ({
  accounts,
  detectionByAccountId,
  controlsByAccountId,
  credentials,
  serviceRules,
  customServices,
  selectedAccountId,
  statusFilter,
  onStatusFilterChange,
  showFolderColumn = true,
  hasActiveFilters,
  onSelectAccount,
  onTogglePause,
  onCopyAddress,
  onSaveServiceRule,
  onCreateCustomService,
  onBulkPause,
  onBulkDelete,
  onNewAlias,
  onResetFilters,
}) => {
  const [sortColumn, setSortColumn] = useState<MailSortColumn>('lastMail');
  const [sortDir, setSortDir] = useState<MailSortDirection>('desc');
  const [page, setPage] = useState(1);
  const [selectionMode, setSelectionMode] = useState(false);
  const [bulkIds, setBulkIds] = useState<string[]>([]);

  const handleSort = (col: MailSortColumn) => {
    if (sortColumn === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortColumn(col);
      setSortDir(col === 'alias' || col === 'folder' ? 'asc' : 'desc');
    }
    setPage(1);
  };

  // Flat sorting: Last mail sorts "No mail yet" to the bottom naturally
  const sortedAccounts = useMemo(() => {
    const dir = sortDir === 'asc' ? 1 : -1;
    return [...accounts].sort((a, b) => {
      const detA = detectionByAccountId.get(a.id);
      const detB = detectionByAccountId.get(b.id);
      const lastIsoA = detA?.activityItems[0]?.receivedAt;
      const lastIsoB = detB?.activityItems[0]?.receivedAt;

      switch (sortColumn) {
        case 'alias':
          return a.email.localeCompare(b.email) * dir;
        case 'folder':
          return a.domain.localeCompare(b.domain) * dir;
        case 'status': {
          const stA = getAliasLifecycleStatus(
            detA?.activityItems.length ?? 0,
            lastIsoA,
            controlsByAccountId[a.id]
          );
          const stB = getAliasLifecycleStatus(
            detB?.activityItems.length ?? 0,
            lastIsoB,
            controlsByAccountId[b.id]
          );
          return stA.localeCompare(stB) * dir;
        }
        case 'lastMail':
        default: {
          if (!lastIsoA && !lastIsoB) return a.email.localeCompare(b.email);
          if (!lastIsoA) return 1;
          if (!lastIsoB) return -1;
          return (
            (new Date(lastIsoA).getTime() - new Date(lastIsoB).getTime()) * dir
          );
        }
      }
    });
  }, [accounts, sortColumn, sortDir, detectionByAccountId, controlsByAccountId]);

  const totalPages = Math.max(1, Math.ceil(sortedAccounts.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = sortedAccounts.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const allVisibleSelected =
    pageItems.length > 0 && pageItems.every((a) => bulkIds.includes(a.id));

  const toggleAllPage = () => {
    if (allVisibleSelected) {
      const pageSet = new Set(pageItems.map((a) => a.id));
      setBulkIds((prev) => prev.filter((id) => !pageSet.has(id)));
    } else {
      setBulkIds((prev) => Array.from(new Set([...prev, ...pageItems.map((a) => a.id)])));
    }
  };

  const toggleOne = (id: string) => {
    setBulkIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const renderSortIcon = (col: MailSortColumn) => {
    if (sortColumn !== col) return null;
    return sortDir === 'asc' ? <ArrowUp size={10} /> : <ArrowDown size={10} />;
  };

  const headerGridClass = selectionMode
    ? showFolderColumn
      ? 'grid-cols-[24px_minmax(0,1fr)_auto_auto] md:grid-cols-[24px_minmax(260px,1.5fr)_130px_96px_92px_92px]'
      : 'grid-cols-[24px_minmax(0,1fr)_auto_auto] md:grid-cols-[24px_minmax(260px,1.5fr)_96px_92px_92px]'
    : showFolderColumn
      ? 'grid-cols-[minmax(0,1fr)_auto_auto] md:grid-cols-[minmax(260px,1.5fr)_130px_96px_92px_92px]'
      : 'grid-cols-[minmax(0,1fr)_auto_auto] md:grid-cols-[minmax(260px,1.5fr)_96px_92px_92px]';

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2.5">
      {/* Top Toolbar: Status Filter Pills + Select Mode Toggle + Bulk Actions */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Filter by alias status"
          className="inline-flex items-center gap-0.5 rounded-md border border-default bg-surface-low p-0.5"
        >
          {STATUS_TABS.map((t) => {
            const active = statusFilter === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  onStatusFilterChange(t.id);
                  setPage(1);
                }}
                className={`px-2.5 py-1 rounded-sm text-[11px] font-semibold cursor-pointer transition-colors ${
                  active
                    ? 'bg-fg-primary text-canvas'
                    : 'text-fg-secondary hover:text-fg-primary hover:bg-surface-high'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {selectionMode && bulkIds.length > 0 && (
            <>
              <span className="font-mono text-xs font-semibold text-fg-primary mr-1">
                {bulkIds.length} selected
              </span>
              <button
                type="button"
                onClick={() => {
                  onBulkPause(bulkIds, true);
                  setBulkIds([]);
                }}
                className="inline-flex items-center gap-1 rounded border border-default bg-surface-low hover:bg-surface-high px-2 py-1 text-xs font-semibold text-fg-primary cursor-pointer"
              >
                <Pause size={12} />
                <span>Pause</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onBulkPause(bulkIds, false);
                  setBulkIds([]);
                }}
                className="inline-flex items-center gap-1 rounded border border-default bg-surface-low hover:bg-surface-high px-2 py-1 text-xs font-semibold text-primary cursor-pointer"
              >
                <Play size={12} />
                <span>Resume</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onBulkDelete(bulkIds);
                  setBulkIds([]);
                }}
                className="inline-flex items-center gap-1 rounded border border-error/40 bg-error-container/50 hover:bg-error-container px-2 py-1 text-xs font-semibold text-error cursor-pointer"
              >
                <Trash size={12} />
                <span>Delete</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => {
              setSelectionMode((prev) => {
                if (prev) setBulkIds([]);
                return !prev;
              });
            }}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold cursor-pointer ${
              selectionMode
                ? 'border-primary/40 bg-on-primary/40 text-primary'
                : 'border-default bg-surface-low hover:bg-surface-high text-fg-secondary hover:text-fg-primary'
            }`}
          >
            <CheckSquare size={13} weight={selectionMode ? 'fill' : 'regular'} />
            <span>{selectionMode ? 'Done' : 'Select'}</span>
          </button>
        </div>
      </div>

      {/* Dormant Bulk Cleanup Banner (shown when Dormant status filter is active) */}
      {statusFilter === 'dormant' && sortedAccounts.length > 0 && (
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-tertiary/40 bg-on-tertiary/15 px-3 py-2 text-xs">
          <span className="font-mono text-tertiary font-semibold">
            {sortedAccounts.length} {sortedAccounts.length === 1 ? 'alias' : 'aliases'} with no mail.
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                onBulkPause(
                  sortedAccounts.map((a) => a.id),
                  true
                )
              }
              className="inline-flex items-center gap-1 rounded border border-default bg-surface-low hover:bg-surface-high px-2.5 py-1 font-semibold text-fg-primary cursor-pointer"
            >
              <Pause size={12} />
              <span>Pause all</span>
            </button>
            <button
              type="button"
              onClick={() => onBulkDelete(sortedAccounts.map((a) => a.id))}
              className="inline-flex items-center gap-1 rounded border border-error/40 bg-error-container/50 hover:bg-error-container px-2.5 py-1 font-semibold text-error cursor-pointer"
            >
              <Trash size={12} />
              <span>Delete all</span>
            </button>
          </div>
        </div>
      )}

      {accounts.length === 0 ? (
        <div className="rounded-lg border border-default bg-surface-low p-8 text-center space-y-2.5">
          <div className="font-sans text-sm font-semibold text-fg-primary">
            {hasActiveFilters ? 'No aliases match your filters' : 'No mail aliases yet'}
          </div>
          <p className="text-xs text-fg-muted max-w-sm mx-auto">
            {hasActiveFilters
              ? 'Clear or adjust your search, service, or status filter.'
              : 'Create your first alias to route or store incoming emails privately.'}
          </p>
          <div className="pt-1">
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={onResetFilters}
                className="inline-flex items-center gap-1.5 rounded-md border border-default bg-surface-container hover:bg-surface-high px-3 py-1.5 text-xs font-semibold text-fg-primary cursor-pointer"
              >
                <X size={12} weight="bold" />
                <span>Reset filters</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onNewAlias}
                className="inline-flex items-center gap-1.5 rounded-md bg-primary hover:bg-primary-container text-on-primary px-3 py-1.5 text-xs font-semibold cursor-pointer"
              >
                <Plus size={13} weight="bold" />
                <span>New email</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 rounded-lg border border-default bg-surface-low overflow-y-auto overscroll-contain">
          <div
            className={`sticky top-0 z-10 grid ${headerGridClass} items-center gap-2.5 px-3 py-2 border-b border-default bg-surface-container font-mono text-[10px] font-semibold uppercase tracking-wider text-fg-muted`}
          >
            {selectionMode && (
              <div className="flex items-center justify-center">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={allVisibleSelected}
                  aria-label="Select all aliases on page"
                  onClick={toggleAllPage}
                  className={`w-4 h-4 rounded-[4px] border flex items-center justify-center transition-colors cursor-pointer ${
                    allVisibleSelected
                      ? 'border-primary bg-primary text-on-primary'
                      : 'border-default bg-surface-lowest hover:border-strong'
                  }`}
                >
                  {allVisibleSelected && <Check size={10} weight="bold" />}
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => handleSort('alias')}
              className="inline-flex items-center gap-1 text-left hover:text-fg-primary cursor-pointer"
            >
              <span>Alias</span>
              {renderSortIcon('alias')}
            </button>

            {showFolderColumn && (
              <button
                type="button"
                onClick={() => handleSort('folder')}
                className="hidden md:inline-flex items-center gap-1 text-left hover:text-fg-primary cursor-pointer"
              >
                <span>Folder</span>
                {renderSortIcon('folder')}
              </button>
            )}

            <button
              type="button"
              onClick={() => handleSort('lastMail')}
              className="hidden md:inline-flex items-center gap-1 text-left hover:text-fg-primary cursor-pointer"
            >
              <span>Last mail</span>
              {renderSortIcon('lastMail')}
            </button>

            <button
              type="button"
              onClick={() => handleSort('status')}
              className="inline-flex items-center justify-end md:justify-start gap-1 hover:text-fg-primary cursor-pointer"
            >
              <span>Status</span>
              {renderSortIcon('status')}
            </button>

            <span className="text-right">Actions</span>
          </div>

          <div className="divide-y divide-subtle">
            {pageItems.map((account) => (
              <MailAccountRow
                key={account.id}
                account={account}
                detection={detectionByAccountId.get(account.id)}
                control={controlsByAccountId[account.id]}
                linkedCredentials={findLinkedCredentials(account, credentials)}
                serviceRules={serviceRules}
                customServices={customServices}
                showFolderColumn={showFolderColumn}
                selectionMode={selectionMode}
                isSelected={selectedAccountId === account.id}
                isBulkSelected={bulkIds.includes(account.id)}
                onToggleBulk={toggleOne}
                onSelectAccount={onSelectAccount}
                onTogglePause={onTogglePause}
                onCopyAddress={onCopyAddress}
                onSaveServiceRule={onSaveServiceRule}
                onCreateCustomService={onCreateCustomService}
              />
            ))}
          </div>
        </div>
      )}

      {totalPages > 1 && (
        <div className="shrink-0">
          <PaginationBar
            currentPage={safePage}
            totalItems={sortedAccounts.length}
            pageSize={PAGE_SIZE}
            itemLabel="aliases"
            onPageChange={setPage}
          />
        </div>
      )}
    </div>
  );
};
