import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CircleNotch, EnvelopeSimple, FolderPlus, Plus, Trash, WarningCircle } from '@phosphor-icons/react';
import { ClipboardToast } from '../../shared/components/feedback/ClipboardToast';
import { BaseModal } from '../../shared/components/modals';
import type { PortalSectionId } from '../../shared/layouts/portal-layout';
import { passwordsService } from '../passwords/services/passwords.service';
import type { PasswordCredential } from '../passwords/types/passwords.types';
import {
  CreateMailModalContent,
  type CreateMailSubmitOptions,
} from './components/CreateMailModalContent';
import { CreateSubdomainModalContent } from './components/CreateSubdomainModalContent';
import { DeleteSubdomainModalContent } from './components/DeleteSubdomainModalContent';
import { MailAccountList } from './components/MailAccountList';
import { MailActivityList } from './components/MailActivityList';
import { MailAliasPanelModal } from './components/MailAliasPanelModal';
import { MailFolderDetailView } from './components/MailFolderDetailView';
import { MailFolderGridView } from './components/MailFolderGridView';
import { MailHeader } from './components/MailHeader';
import { MailInboxModalContent } from './components/MailInboxModalContent';
import type { ServiceCountOption } from './components/ServiceMultiSelect';
import { ServiceBadgeStyleProvider } from './context/ServiceBadgeStyleContext';
import { mailInboxService } from './services/mail-inbox.service';
import { mailService } from './services/mail.service';
import type { MailActivityItem } from './types/mail-inbox.types';
import {
  type CreateMailPayload,
  type CreateSubdomainPayload,
  type ForwardTarget,
  type MailAccountItem,
  type MailActivityTypeFilter,
  type MailAliasControl,
  type MailDomain,
  type MailFolderInfo,
  type MailStatusFilter,
  type MailTimeRangeFilter,
  type MailViewMode,
  type UpdateMailPayload,
} from './types/mail.types';
import {
  findLinkedCredentials,
  generateStrongPassword,
  getAliasLifecycleStatus,
  loadAliasControls,
  saveAliasControl,
} from './utils/mail-intelligence.utils';
import {
  accountMatchesSearch,
  buildServiceDetectionMap,
} from './utils/mail-service-detector.utils';
import {
  loadCustomServices,
  loadServiceRules,
  resolveActivityService,
  resolveAliasServices,
  saveCustomService,
  saveServiceRule,
  UNLABELED_SERVICE_KEY,
  type CustomServiceDef,
  type UserServiceRule,
} from './utils/mail-service-rules.utils';

interface MailViewProps {
  onNavigate?: (section: PortalSectionId) => void;
}

export const MailView: React.FC<MailViewProps> = ({ onNavigate }) => {
  const cached = mailService.getCached();
  const [accounts, setAccounts] = useState<MailAccountItem[]>(
    () => cached?.accounts ?? []
  );
  const [domains, setDomains] = useState<MailDomain[]>(
    () => cached?.domains ?? []
  );
  const [forwardTargets, setForwardTargets] = useState<ForwardTarget[]>(
    () => cached?.forwardTargets ?? []
  );
  const [activityItems, setActivityItems] = useState<MailActivityItem[]>(
    () => mailInboxService.getCachedActivity() ?? []
  );
  const [credentials, setCredentials] = useState<PasswordCredential[]>(
    () => passwordsService.getCached() ?? []
  );
  const [controlsByAccountId, setControlsByAccountId] = useState<
    Record<string, MailAliasControl>
  >(() => loadAliasControls());
  const [serviceRules, setServiceRules] = useState<UserServiceRule[]>(() =>
    loadServiceRules()
  );
  const [customServices, setCustomServices] = useState<CustomServiceDef[]>(() =>
    loadCustomServices()
  );

  const [isLoading, setIsLoading] = useState<boolean>(() => !cached);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [copyToast, setCopyToast] = useState<string | null>(null);

  // Level 1 & Level 2 Navigation
  const [viewMode, setViewMode] = useState<MailViewMode>('folders');
  const [activeFolderDomain, setActiveFolderDomain] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedServices, setSelectedServices] = useState<string[]>([]);
  const [typeFilter, setTypeFilter] = useState<MailActivityTypeFilter>('all');
  const [timeRange, setTimeRange] = useState<MailTimeRangeFilter>('all');
  const [statusFilter, setStatusFilter] = useState<MailStatusFilter>('all');

  // Modals
  const [panelAccountId, setPanelAccountId] = useState<string | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [createInitialDomain, setCreateInitialDomain] = useState<string | undefined>();
  const [isCreateSubdomainOpen, setIsCreateSubdomainOpen] = useState(false);
  const [createSubdomainRoot, setCreateSubdomainRoot] = useState('');
  const [deleteSubdomainTarget, setDeleteSubdomainTarget] = useState<string | null>(null);
  const [inboxAccount, setInboxAccount] = useState<MailAccountItem | null>(null);
  const [initialInboxMsgId, setInitialInboxMsgId] = useState<string | null>(null);

  const handleCopyAddress = useCallback((email: string) => {
    void navigator.clipboard?.writeText(email);
    setCopyToast(`Copied ${email}`);
    window.setTimeout(() => setCopyToast(null), 2400);
  }, []);

  const loadAll = useCallback(async () => {
    if (!mailService.getCached()) setIsLoading(true);
    setLoadError(null);
    try {
      const [accs, doms, targets, acts, creds] = await Promise.all([
        mailService.list(),
        mailService.listDomains(),
        mailService.listForwardTargets(),
        mailInboxService.listActivity().catch(() => []),
        passwordsService.getCached()?.length
          ? Promise.resolve(passwordsService.getCached() ?? [])
          : passwordsService.list().catch(() => []),
      ]);
      setAccounts(accs);
      setDomains(doms);
      setForwardTargets(targets);
      setActivityItems(acts);
      setCredentials(creds);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Unable to load mail telemetry.'
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const allDomains = useMemo<MailDomain[]>(() => {
    const map = new Map<string, MailDomain>();
    for (const d of domains) map.set(d.name.toLowerCase(), d);
    for (const a of accounts) {
      if (a.domain && !map.has(a.domain.toLowerCase())) {
        map.set(a.domain.toLowerCase(), {
          id: a.domain.toLowerCase(),
          name: a.domain.toLowerCase(),
          status: 'active',
        });
      }
    }
    return Array.from(map.values());
  }, [domains, accounts]);

  const detectionMap = useMemo(
    () => buildServiceDetectionMap(accounts, activityItems),
    [accounts, activityItems]
  );

  // Resolve services per alias + compute counts for ServiceMultiSelect & Unlabeled stat
  const { aliasResolutionById, serviceCountOptions, unlabeledCount } = useMemo(() => {
    const map = new Map<string, ReturnType<typeof resolveAliasServices>>();
    const counts = new Map<string, number>();
    let unlabeled = 0;

    for (const acc of accounts) {
      const det = detectionMap.byAccountId.get(acc.id);
      const linked = findLinkedCredentials(acc, credentials);
      const res = resolveAliasServices(
        acc,
        det?.activityItems ?? [],
        linked,
        serviceRules,
        customServices
      );
      map.set(acc.id, res);

      if (res.isUnlabeled) {
        unlabeled++;
      } else {
        for (const s of res.allServices) {
          if (s.state !== 'unknown') {
            counts.set(s.name, (counts.get(s.name) ?? 0) + 1);
          }
        }
      }
    }

    const opts: ServiceCountOption[] = Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

    return {
      aliasResolutionById: map,
      serviceCountOptions: opts,
      unlabeledCount: unlabeled,
    };
  }, [accounts, detectionMap, credentials, serviceRules, customServices]);

  const statCounts = useMemo(() => {
    const now = Date.now();
    const sevenDaysMs = 7 * 86400 * 1000;
    const inbound7d = activityItems.filter((i) => {
      const t = new Date(i.receivedAt).getTime();
      return !Number.isNaN(t) && now - t <= sevenDaysMs;
    }).length;

    let dormantCount = 0;
    for (const acc of accounts) {
      const det = detectionMap.byAccountId.get(acc.id);
      const st = getAliasLifecycleStatus(
        det?.activityItems.length ?? 0,
        det?.activityItems[0]?.receivedAt,
        controlsByAccountId[acc.id]
      );
      if (st === 'dormant') dormantCount++;
    }

    return {
      totalAliases: accounts.length,
      inbound7d,
      dormant: dormantCount,
      unlabeled: unlabeledCount,
      deliveredLabel: activityItems.length === 0 ? 'No mail yet' : '100%',
    };
  }, [accounts, activityItems, detectionMap, controlsByAccountId, unlabeledCount]);

  const filteredAccounts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return accounts.filter((acc) => {
      const det = detectionMap.byAccountId.get(acc.id);
      const ctrl = controlsByAccountId[acc.id];
      const st = getAliasLifecycleStatus(
        det?.activityItems.length ?? 0,
        det?.activityItems[0]?.receivedAt,
        ctrl
      );
      const res = aliasResolutionById.get(acc.id);

      if (selectedServices.length > 0) {
        const wantUnlabeled = selectedServices.includes(UNLABELED_SERVICE_KEY);
        const matchesUnlabeled = wantUnlabeled && res?.isUnlabeled;
        const matchesNamed = res?.allServices.some((s) =>
          selectedServices.includes(s.name)
        );
        if (!matchesUnlabeled && !matchesNamed) return false;
      }

      if (statusFilter !== 'all' && statusFilter !== 'attention') {
        if (st !== statusFilter) return false;
      }

      if (q && !accountMatchesSearch(acc, det, q)) return false;

      return true;
    });
  }, [
    accounts,
    detectionMap,
    controlsByAccountId,
    aliasResolutionById,
    selectedServices,
    statusFilter,
    searchQuery,
  ]);

  const filteredActivity = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const now = Date.now();
    const rangeMs =
      timeRange === '24h'
        ? 86400 * 1000
        : timeRange === '7d'
          ? 7 * 86400 * 1000
          : timeRange === '30d'
            ? 30 * 86400 * 1000
            : 0;

    return activityItems.filter((item) => {
      if (selectedServices.length > 0) {
        const svc = resolveActivityService(item, [], serviceRules, customServices);
        const wantUnlabeled = selectedServices.includes(UNLABELED_SERVICE_KEY);
        const matchesUnlabeled = wantUnlabeled && svc.state === 'unknown';
        const matchesNamed = selectedServices.includes(svc.name);
        if (!matchesUnlabeled && !matchesNamed) return false;
      }

      if (rangeMs > 0) {
        const ts = new Date(item.receivedAt).getTime();
        if (!Number.isNaN(ts) && now - ts > rangeMs) return false;
      }

      if (q) {
        const hay = `${item.senderName} ${item.sender} ${item.subject} ${item.recipientEmail}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }, [
    activityItems,
    selectedServices,
    serviceRules,
    customServices,
    timeRange,
    searchQuery,
  ]);

  const hasActiveFilters = Boolean(
    searchQuery.trim() ||
      selectedServices.length > 0 ||
      statusFilter !== 'all' ||
      (viewMode === 'activity' && (typeFilter !== 'all' || timeRange !== 'all'))
  );

  const handleClearFilters = () => {
    setSearchQuery('');
    setSelectedServices([]);
    setTypeFilter('all');
    setTimeRange('all');
    setStatusFilter('all');
  };

  const handleSearchChange = (q: string) => {
    setSearchQuery(q);
    if (q.trim().length > 0 && viewMode === 'folders') {
      setViewMode('aliases');
    }
  };

  const panelAccount = useMemo(
    () => accounts.find((a) => a.id === panelAccountId) ?? null,
    [accounts, panelAccountId]
  );

  const handleCreateAlias = async (
    payload: CreateMailPayload,
    options?: CreateMailSubmitOptions
  ) => {
    const count = options?.batchCount ?? 1;
    const createdList: MailAccountItem[] = [];

    for (let i = 0; i < count; i++) {
      const localPart =
        count > 1 ? `${payload.localPart}-${i + 1}` : payload.localPart;
      const created = await mailService.create({ ...payload, localPart });
      createdList.push(created);

      if (options?.expiresPreset && options.expiresPreset !== 'never') {
        const ms =
          options.expiresPreset === '24h'
            ? 86400 * 1000
            : options.expiresPreset === '7d'
              ? 7 * 86400 * 1000
              : 30 * 86400 * 1000;
        const next = saveAliasControl(created.id, {
          expiresAt: new Date(Date.now() + ms).toISOString(),
        });
        setControlsByAccountId(next);
      }
    }

    setAccounts((prev) => [...createdList, ...prev]);

    if (options?.createPasswordForService && createdList[0]) {
      const pwdCred = await passwordsService
        .create({
          siteName: options.createPasswordForService,
          username: createdList[0].email,
          password: generateStrongPassword(20),
          notes: `Created with alias ${createdList[0].email}`,
        })
        .catch(() => null);
      if (pwdCred) {
        setCredentials((prev) => [pwdCred, ...prev]);
      }
    }

    if (options?.copyAfter && createdList[0]) {
      handleCopyAddress(createdList[0].email);
    }

    if (!options?.addAnother) {
      setIsCreateModalOpen(false);
      setCreateInitialDomain(undefined);
    }
  };

  const handleCreateSubdomain = async (
    payload: CreateSubdomainPayload,
    addFirstEmailAfter = false
  ) => {
    const createdSub = await mailService.createSubdomain(payload);
    const updatedDomains = await mailService.listDomains();
    setDomains(updatedDomains);
    setIsCreateSubdomainOpen(false);

    if (addFirstEmailAfter) {
      setCreateInitialDomain(createdSub.fullDomain);
      setIsCreateModalOpen(true);
    }
  };

  const handleUpdateAccount = async (id: string, payload: UpdateMailPayload) => {
    const updated = await mailService.update(id, payload);
    setAccounts((prev) => prev.map((a) => (a.id === id ? updated : a)));
  };

  const handleMoveToFolder = async (
    account: MailAccountItem,
    targetDomain: string
  ) => {
    const created = await mailService.create({
      localPart: account.localPart,
      domain: targetDomain,
      forwardTo: account.forwardTo,
      note: account.note || undefined,
    });
    await mailService.remove(account.id);
    setAccounts((prev) => [
      created,
      ...prev.filter((a) => a.id !== account.id),
    ]);
    setPanelAccountId(created.id);
  };

  const handleUpdateControl = (
    accountId: string,
    patch: Partial<MailAliasControl>
  ) => {
    const next = saveAliasControl(accountId, patch);
    setControlsByAccountId(next);
  };

  const handleSaveServiceRule = (rule: UserServiceRule) => {
    setServiceRules(saveServiceRule(rule));
  };

  const handleCreateCustomService = (def: CustomServiceDef) => {
    setCustomServices(saveCustomService(def));
  };

  const handleDeleteAccount = async (account: MailAccountItem) => {
    await mailService.remove(account.id);
    setAccounts((prev) => prev.filter((a) => a.id !== account.id));
    if (panelAccountId === account.id) setPanelAccountId(null);
  };

  const handleBulkPause = (ids: string[], paused: boolean) => {
    let next = controlsByAccountId;
    for (const id of ids) {
      next = saveAliasControl(id, { paused });
    }
    setControlsByAccountId(next);
  };

  const handleBulkDelete = async (ids: string[]) => {
    for (const id of ids) {
      await mailService.remove(id).catch(() => {});
    }
    const idSet = new Set(ids);
    setAccounts((prev) => prev.filter((a) => !idSet.has(a.id)));
    if (panelAccountId && idSet.has(panelAccountId)) {
      setPanelAccountId(null);
    }
  };

  const handleMarkRead = (ids: string[]) => {
    const idSet = new Set(ids);
    setActivityItems((prev) =>
      prev.map((item) => (idSet.has(item.id) ? { ...item, isRead: true } : item))
    );
    for (const id of ids) {
      void mailInboxService.markActivityRead(id).catch(() => {});
    }
  };

  const handleMarkAllRead = () => {
    setActivityItems((prev) => prev.map((i) => ({ ...i, isRead: true })));
    void mailInboxService.markAllActivityRead().catch(() => {});
  };

  const handleDeleteFolder = async (domain: string) => {
    await mailService.deleteSubdomain(domain);
    const [accs, doms] = await Promise.all([
      mailService.list(),
      mailService.listDomains(),
    ]);
    setAccounts(accs);
    setDomains(doms);
    setDeleteSubdomainTarget(null);
    setActiveFolderDomain(null);
  };

  const deleteFolderInfo = useMemo<MailFolderInfo | null>(() => {
    if (!deleteSubdomainTarget) return null;
    const lower = deleteSubdomainTarget.toLowerCase();
    const parts = lower.split('.');
    const rootDomain = parts.length > 2 ? parts.slice(-2).join('.') : lower;
    const isRoot = lower === rootDomain;
    return {
      fullDomain: lower,
      rootDomain,
      subdomainPart: isRoot ? null : lower.slice(0, lower.length - rootDomain.length - 1),
      isRoot,
      totalEmails: accounts.filter((a) => a.domain.toLowerCase() === lower).length,
    };
  }, [deleteSubdomainTarget, accounts]);

  const deleteFolderAffectedAccounts = useMemo(
    () =>
      deleteFolderInfo
        ? accounts.filter((a) => a.domain.toLowerCase() === deleteFolderInfo.fullDomain)
        : [],
    [deleteFolderInfo, accounts]
  );

  return (
    <ServiceBadgeStyleProvider>
      <section className="flex-1 min-h-0 flex flex-col gap-2.5">
        {activeFolderDomain ? (
          <MailFolderDetailView
            folderDomain={activeFolderDomain}
            allDomains={allDomains}
            accounts={accounts}
            activityItems={activityItems}
            detectionByAccountId={detectionMap.byAccountId}
            controlsByAccountId={controlsByAccountId}
            credentials={credentials}
            serviceRules={serviceRules}
            customServices={customServices}
            selectedAccountId={panelAccountId}
            onBack={() => setActiveFolderDomain(null)}
            onSwitchFolder={(dom) => setActiveFolderDomain(dom)}
            onNewEmailInFolder={(dom) => {
              setCreateInitialDomain(dom);
              setIsCreateModalOpen(true);
            }}
            onSelectAccount={(acc) => setPanelAccountId(acc.id)}
            onTogglePause={(id, paused) => handleUpdateControl(id, { paused })}
            onCopyAddress={handleCopyAddress}
            onSaveServiceRule={handleSaveServiceRule}
            onCreateCustomService={handleCreateCustomService}
            onBulkPause={handleBulkPause}
            onBulkDelete={(ids) => void handleBulkDelete(ids)}
            onMarkRead={handleMarkRead}
            onMarkAllRead={handleMarkAllRead}
            onOpenMessage={(acc, msgId) => {
              setInboxAccount(acc);
              setInitialInboxMsgId(msgId);
            }}
            onRequestDeleteFolder={(dom) => setDeleteSubdomainTarget(dom)}
            onNavigate={onNavigate}
          />
        ) : (
          <>
            <MailHeader
              viewMode={viewMode}
              onViewModeChange={(mode) => {
                setViewMode(mode);
                if (mode !== 'aliases') setStatusFilter('all');
              }}
              stats={statCounts}
              searchQuery={searchQuery}
              onSearchChange={handleSearchChange}
              selectedServices={selectedServices}
              onSelectedServicesChange={(svcs) => {
                setSelectedServices(svcs);
                if (svcs.length > 0 && viewMode === 'folders') {
                  setViewMode('aliases');
                }
              }}
              serviceOptions={serviceCountOptions}
              typeFilter={typeFilter}
              onTypeFilterChange={setTypeFilter}
              timeRange={timeRange}
              onTimeRangeChange={setTimeRange}
              statusFilter={statusFilter}
              onStatusFilterChange={setStatusFilter}
              hasActiveFilters={hasActiveFilters}
              onClearFilters={handleClearFilters}
              onNewAlias={() => {
                setCreateInitialDomain(undefined);
                setIsCreateModalOpen(true);
              }}
              onNewSubdomain={() => {
                setCreateSubdomainRoot('');
                setIsCreateSubdomainOpen(true);
              }}
              onReviewDormant={() => {
                setViewMode('aliases');
                setStatusFilter('dormant');
              }}
            />

            {loadError && (
              <div
                role="alert"
                className="shrink-0 flex items-center gap-2 rounded-lg border border-error/40 bg-error-container/30 px-3 py-2 text-xs text-error"
              >
                <WarningCircle size={15} weight="bold" className="shrink-0" />
                <span className="flex-1">{loadError}</span>
                <button
                  type="button"
                  onClick={() => void loadAll()}
                  className="underline font-semibold cursor-pointer"
                >
                  Retry
                </button>
              </div>
            )}

            {isLoading ? (
              <div className="flex-1 min-h-0 flex flex-col items-center justify-center py-16 rounded-lg border border-default bg-surface-low text-fg-muted space-y-2">
                <CircleNotch size={22} weight="bold" className="animate-spin text-primary" />
                <span className="text-xs">Loading mail folders...</span>
              </div>
            ) : viewMode === 'folders' ? (
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
                <MailFolderGridView
                  domains={allDomains}
                  accounts={accounts}
                  activityItems={activityItems}
                  controlsByAccountId={controlsByAccountId}
                  onOpenFolder={(dom) => setActiveFolderDomain(dom)}
                  onNewEmailInFolder={(dom) => {
                    setCreateInitialDomain(dom);
                    setIsCreateModalOpen(true);
                  }}
                  onAddSubdomain={(root) => {
                    setCreateSubdomainRoot(root);
                    setIsCreateSubdomainOpen(true);
                  }}
                />
              </div>
            ) : viewMode === 'aliases' ? (
              <MailAccountList
                accounts={filteredAccounts}
                detectionByAccountId={detectionMap.byAccountId}
                controlsByAccountId={controlsByAccountId}
                credentials={credentials}
                serviceRules={serviceRules}
                customServices={customServices}
                selectedAccountId={panelAccountId}
                statusFilter={statusFilter}
                onStatusFilterChange={setStatusFilter}
                showFolderColumn
                hasActiveFilters={hasActiveFilters}
                onSelectAccount={(acc) => setPanelAccountId(acc.id)}
                onTogglePause={(id, paused) => handleUpdateControl(id, { paused })}
                onCopyAddress={handleCopyAddress}
                onSaveServiceRule={handleSaveServiceRule}
                onCreateCustomService={handleCreateCustomService}
                onBulkPause={handleBulkPause}
                onBulkDelete={(ids) => void handleBulkDelete(ids)}
                onNewAlias={() => setIsCreateModalOpen(true)}
                onResetFilters={handleClearFilters}
              />
            ) : (
              <MailActivityList
                items={filteredActivity}
                accounts={accounts}
                credentials={credentials}
                controlsByAccountId={controlsByAccountId}
                serviceRules={serviceRules}
                customServices={customServices}
                typeFilter={typeFilter}
                onSaveServiceRule={handleSaveServiceRule}
                onCreateCustomService={handleCreateCustomService}
                onMarkRead={handleMarkRead}
                onMarkAllRead={handleMarkAllRead}
                onSelectAccount={(acc) => setPanelAccountId(acc.id)}
                onOpenMessage={(acc, msgId) => {
                  setInboxAccount(acc);
                  setInitialInboxMsgId(msgId);
                }}
                onNavigate={onNavigate}
              />
            )}
          </>
        )}

        {/* Alias Details Modal */}
        <MailAliasPanelModal
          account={panelAccount}
          allDomains={allDomains}
          activityItems={activityItems}
          forwardTargets={forwardTargets}
          control={panelAccount ? controlsByAccountId[panelAccount.id] : undefined}
          credentials={credentials}
          serviceRules={serviceRules}
          customServices={customServices}
          onClose={() => setPanelAccountId(null)}
          onUpdateAccount={handleUpdateAccount}
          onMoveToFolder={handleMoveToFolder}
          onUpdateControl={handleUpdateControl}
          onSaveServiceRule={handleSaveServiceRule}
          onCreateCustomService={handleCreateCustomService}
          onDeleteAccount={handleDeleteAccount}
          onOpenMessage={(acc, msgId) => {
            setInboxAccount(acc);
            setInitialInboxMsgId(msgId);
          }}
          onMarkRead={handleMarkRead}
          onCopyAddress={handleCopyAddress}
          onNavigate={onNavigate}
        />

        {/* Create Email Modal */}
        <BaseModal
          isOpen={isCreateModalOpen}
          onClose={() => {
            setIsCreateModalOpen(false);
            setCreateInitialDomain(undefined);
          }}
          title="Create Email Alias"
          subtitle="Generate a secure forwarding address"
          icon={
            <span className="relative inline-flex items-center justify-center">
              <EnvelopeSimple size={15} weight="bold" />
              <Plus size={8} weight="bold" className="absolute -bottom-0.5 -right-1" />
            </span>
          }
          iconTone="primary"
          iconVariant="solid"
          maxWidthClass="max-w-lg"
          bodyClassName="p-3"
        >
          <CreateMailModalContent
            domains={allDomains}
            accounts={accounts}
            forwardTargets={forwardTargets}
            initialDomain={createInitialDomain}
            onCancel={() => {
              setIsCreateModalOpen(false);
              setCreateInitialDomain(undefined);
            }}
            onCreate={handleCreateAlias}
          />
        </BaseModal>

        {/* New Subdomain Modal */}
        <BaseModal
          isOpen={isCreateSubdomainOpen}
          onClose={() => setIsCreateSubdomainOpen(false)}
          title="New Subdomain"
          icon={<FolderPlus size={15} weight="bold" />}
          iconTone="secondary"
          iconVariant="solid"
          maxWidthClass="max-w-md"
        >
          <CreateSubdomainModalContent
            domains={allDomains}
            initialRootDomain={createSubdomainRoot}
            onCancel={() => setIsCreateSubdomainOpen(false)}
            onCreate={handleCreateSubdomain}
          />
        </BaseModal>

        {/* Delete Subdomain Confirmation Modal */}
        <BaseModal
          isOpen={Boolean(deleteFolderInfo)}
          onClose={() => setDeleteSubdomainTarget(null)}
          title="Delete Subdomain"
          icon={<Trash size={16} weight="duotone" />}
          iconTone="error"
          maxWidthClass="max-w-md"
        >
          {deleteFolderInfo && (
            <DeleteSubdomainModalContent
              folder={deleteFolderInfo}
              affectedAccounts={deleteFolderAffectedAccounts}
              onCancel={() => setDeleteSubdomainTarget(null)}
              onConfirmDelete={handleDeleteFolder}
            />
          )}
        </BaseModal>

        {/* Direct D1 Inbox Message Viewer Modal */}
        <BaseModal
          isOpen={Boolean(inboxAccount)}
          onClose={() => {
            setInboxAccount(null);
            setInitialInboxMsgId(null);
          }}
          title={inboxAccount?.email || 'Vault Inbox'}
          subtitle="Encrypted D1 Mail Storage"
          maxWidthClass="max-w-4xl"
        >
          {inboxAccount && (
            <MailInboxModalContent
              account={inboxAccount}
              initialMessageId={initialInboxMsgId}
            />
          )}
        </BaseModal>

        {copyToast && (
          <ClipboardToast
            message={copyToast}
            remainingSeconds={null}
            onDismiss={() => setCopyToast(null)}
          />
        )}
      </section>
    </ServiceBadgeStyleProvider>
  );
};
