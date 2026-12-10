import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Plus,
  Trash,
} from '@phosphor-icons/react';
import { CustomSelect, type SelectOption } from '../../../shared/components/forms';
import type { PortalSectionId } from '../../../shared/layouts/portal-layout';
import type { PasswordCredential } from '../../passwords/types/passwords.types';
import type { MailActivityItem } from '../types/mail-inbox.types';
import type {
  MailAccountItem,
  MailActivityTypeFilter,
  MailAliasControl,
  MailDomain,
  MailStatusFilter,
} from '../types/mail.types';
import type { AccountServiceDetectionSummary } from '../types/mail-service-detector.types';
import {
  formatRelativeMailTime,
  getAliasLifecycleStatus,
  getDomainAccent,
} from '../utils/mail-intelligence.utils';
import type {
  CustomServiceDef,
  UserServiceRule,
} from '../utils/mail-service-rules.utils';
import { MailAccountList } from './MailAccountList';
import { MailActivityList } from './MailActivityList';

interface MailFolderDetailViewProps {
  folderDomain: string;
  allDomains: MailDomain[];
  accounts: MailAccountItem[];
  activityItems: MailActivityItem[];
  detectionByAccountId: Map<string, AccountServiceDetectionSummary>;
  controlsByAccountId: Record<string, MailAliasControl>;
  credentials: PasswordCredential[];
  serviceRules: UserServiceRule[];
  customServices: CustomServiceDef[];
  selectedAccountId?: string | null;
  onBack: () => void;
  onSwitchFolder: (domain: string) => void;
  onNewEmailInFolder: (domain: string) => void;
  onSelectAccount: (account: MailAccountItem) => void;
  onTogglePause: (accountId: string, paused: boolean) => void;
  onCopyAddress: (email: string) => void;
  onSaveServiceRule: (rule: UserServiceRule) => void;
  onCreateCustomService: (def: CustomServiceDef) => void;
  onBulkPause: (ids: string[], paused: boolean) => void;
  onBulkDelete: (ids: string[]) => void;
  onMarkRead: (ids: string[]) => void;
  onMarkAllRead: () => void;
  onOpenMessage: (account: MailAccountItem, messageId: string) => void;
  onRequestDeleteFolder: (domain: string) => void;
  onNavigate?: (section: PortalSectionId) => void;
}

type FolderTab = 'aliases' | 'activity';

export const MailFolderDetailView: React.FC<MailFolderDetailViewProps> = ({
  folderDomain,
  allDomains,
  accounts,
  activityItems,
  detectionByAccountId,
  controlsByAccountId,
  credentials,
  serviceRules,
  customServices,
  selectedAccountId,
  onBack,
  onSwitchFolder,
  onNewEmailInFolder,
  onSelectAccount,
  onTogglePause,
  onCopyAddress,
  onSaveServiceRule,
  onCreateCustomService,
  onBulkPause,
  onBulkDelete,
  onMarkRead,
  onMarkAllRead,
  onOpenMessage,
  onRequestDeleteFolder,
  onNavigate,
}) => {
  const [tab, setTab] = useState<FolderTab>('aliases');
  const [typeFilter, setTypeFilter] = useState<MailActivityTypeFilter>('all');
  const [statusFilter, setStatusFilter] = useState<MailStatusFilter>('all');

  const lowerFolder = folderDomain.toLowerCase();
  const parts = lowerFolder.split('.');
  const rootDomain = parts.length > 2 ? parts.slice(-2).join('.') : lowerFolder;

  const folderAccounts = useMemo(
    () => accounts.filter((a) => a.domain.toLowerCase() === lowerFolder),
    [accounts, lowerFolder]
  );

  const filteredFolderAccounts = useMemo(() => {
    if (statusFilter === 'all') return folderAccounts;
    return folderAccounts.filter((acc) => {
      const det = detectionByAccountId.get(acc.id);
      const st = getAliasLifecycleStatus(
        det?.activityItems.length ?? 0,
        det?.activityItems[0]?.receivedAt,
        controlsByAccountId[acc.id]
      );
      return st === statusFilter;
    });
  }, [folderAccounts, statusFilter, detectionByAccountId, controlsByAccountId]);

  const folderActivity = useMemo(() => {
    const accIds = new Set(folderAccounts.map((a) => a.id));
    return activityItems.filter(
      (i) =>
        accIds.has(i.mailAccountId) ||
        i.recipientEmail.toLowerCase().endsWith(`@${lowerFolder}`)
    );
  }, [activityItems, folderAccounts, lowerFolder]);

  const siblingOptions = useMemo<SelectOption[]>(() => {
    return allDomains
      .filter((d) => {
        const n = d.name.toLowerCase();
        return n === rootDomain || n.endsWith(`.${rootDomain}`);
      })
      .map((d) => {
        const optAccent = getDomainAccent(d.name);
        return {
          value: d.name,
          label:
            d.name === rootDomain
              ? rootDomain
              : d.name.slice(0, d.name.length - rootDomain.length - 1),
          icon: <span className={`w-2 h-2 rounded-full ${optAccent.dot}`} />,
          badge: optAccent.isSubdomain ? 'Sub' : 'Root',
        };
      });
  }, [allDomains, rootDomain]);

  const { activeCount, dormantCount } = useMemo(() => {
    let active = 0;
    let dormant = 0;
    for (const acc of folderAccounts) {
      const det = detectionByAccountId.get(acc.id);
      const st = getAliasLifecycleStatus(
        det?.activityItems.length ?? 0,
        det?.activityItems[0]?.receivedAt,
        controlsByAccountId[acc.id]
      );
      if (st === 'dormant') dormant++;
      else if (st !== 'paused') active++;
    }
    return {
      activeCount: active,
      dormantCount: dormant,
    };
  }, [folderAccounts, detectionByAccountId, controlsByAccountId]);

  const lastMailIso = folderActivity[0]?.receivedAt;
  const accent = getDomainAccent(lowerFolder);
  const isSubdomain = lowerFolder !== rootDomain;

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3">
      {/* Breadcrumb Header */}
      <div className="shrink-0 rounded-lg border border-default bg-surface-low p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-1.5 flex-wrap font-mono text-xs">
            <button
              type="button"
              onClick={onBack}
              className="text-fg-secondary hover:text-fg-primary font-semibold cursor-pointer"
            >
              Mail
            </button>
            <span className="text-fg-muted">›</span>
            <span className="text-fg-secondary">{rootDomain}</span>
            <span className="text-fg-muted">›</span>
            <div className="min-w-[140px]">
              <CustomSelect
                value={folderDomain}
                onChange={onSwitchFolder}
                options={siblingOptions}
                selectionVariant="color"
                compact
                triggerClassName="!h-7 !px-2 text-xs"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1 rounded-md border border-default bg-surface-lowest hover:bg-surface-high px-2.5 py-1.5 text-xs font-semibold text-fg-secondary hover:text-fg-primary cursor-pointer"
            >
              <ArrowLeft size={12} weight="bold" />
              <span>Back</span>
            </button>
            {isSubdomain && (
              <button
                type="button"
                onClick={() => onRequestDeleteFolder(folderDomain)}
                title={`Delete subdomain ${folderDomain}`}
                className="inline-flex items-center gap-1 rounded-md border border-error/35 bg-error-container/30 hover:bg-error-container px-2.5 py-1.5 text-xs font-semibold text-error cursor-pointer transition-colors"
              >
                <Trash size={12} weight="duotone" />
                <span>Delete</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onNewEmailInFolder(folderDomain)}
              className="inline-flex items-center gap-1.5 rounded-md bg-primary hover:bg-primary-container text-on-primary px-3 py-1.5 text-xs font-semibold cursor-pointer"
            >
              <Plus size={12} weight="bold" />
              <span>New email in {isSubdomain ? parts[0] : rootDomain}</span>
            </button>
          </div>
        </div>

        {/* Summary Line + Folder Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-mono text-[11px] text-fg-muted flex-wrap">
            <span
              className={`inline-flex items-center gap-1.5 rounded-sm border px-1.5 py-0.5 text-[10px] font-medium ${accent.pill}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${accent.dot}`} />
              <span>{isSubdomain ? 'Subdomain' : 'Root'}</span>
            </span>
            <span>{folderAccounts.length} aliases</span>
            <span>·</span>
            <span className="text-primary">{activeCount} active</span>
            <span>·</span>
            <span className={dormantCount > 0 ? 'text-tertiary' : ''}>
              {dormantCount} dormant
            </span>
            <span>·</span>
            <span>
              {lastMailIso ? `last mail ${formatRelativeMailTime(lastMailIso)}` : 'no mail yet'}
            </span>
          </div>

          <div
            role="tablist"
            className="inline-flex items-center gap-0.5 rounded-md border border-default bg-surface-lowest p-0.5"
          >
            {(
              [
                { id: 'aliases', label: 'Aliases' },
                { id: 'activity', label: `Activity (${folderActivity.length})` },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={`px-2.5 py-1 rounded-sm text-xs font-semibold cursor-pointer ${
                  tab === t.id
                    ? 'bg-fg-primary text-canvas'
                    : 'text-fg-secondary hover:text-fg-primary'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Tab Body */}
      {tab === 'aliases' && (
        <MailAccountList
          accounts={filteredFolderAccounts}
          detectionByAccountId={detectionByAccountId}
          controlsByAccountId={controlsByAccountId}
          credentials={credentials}
          serviceRules={serviceRules}
          customServices={customServices}
          selectedAccountId={selectedAccountId}
          statusFilter={statusFilter}
          onStatusFilterChange={setStatusFilter}
          showFolderColumn={false}
          hasActiveFilters={statusFilter !== 'all'}
          onSelectAccount={onSelectAccount}
          onTogglePause={onTogglePause}
          onCopyAddress={onCopyAddress}
          onSaveServiceRule={onSaveServiceRule}
          onCreateCustomService={onCreateCustomService}
          onBulkPause={onBulkPause}
          onBulkDelete={onBulkDelete}
          onNewAlias={() => onNewEmailInFolder(folderDomain)}
          onResetFilters={() => setStatusFilter('all')}
        />
      )}

      {tab === 'activity' && (
        <div className="flex-1 min-h-0 flex flex-col gap-2">
          <div className="shrink-0 flex flex-wrap items-center gap-1">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'login-code', label: 'Login codes' },
                { id: 'security-alert', label: 'Security alerts' },
                { id: 'order', label: 'Orders' },
                { id: 'marketing', label: 'Marketing' },
              ] as const
            ).map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => setTypeFilter(chip.id)}
                className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold cursor-pointer ${
                  typeFilter === chip.id
                    ? 'bg-fg-primary text-canvas border-fg-primary'
                    : 'bg-surface-low border-default text-fg-secondary hover:text-fg-primary'
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>

          <MailActivityList
            items={folderActivity}
            accounts={folderAccounts}
            credentials={credentials}
            controlsByAccountId={controlsByAccountId}
            serviceRules={serviceRules}
            customServices={customServices}
            typeFilter={typeFilter}
            onSaveServiceRule={onSaveServiceRule}
            onCreateCustomService={onCreateCustomService}
            onMarkRead={onMarkRead}
            onMarkAllRead={onMarkAllRead}
            onSelectAccount={onSelectAccount}
            onOpenMessage={onOpenMessage}
            onNavigate={onNavigate}
          />
        </div>
      )}
    </div>
  );
};
