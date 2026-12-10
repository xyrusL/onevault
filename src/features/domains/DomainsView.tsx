import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUUpLeft,
  Check,
  CircleNotch,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import { DomainsHeader } from './components/DomainsHeader';
import {
  DeleteRecordModal,
  RecentChangesModal,
  RecordModal,
  type RecordModalMode,
  type RecordModalPrefill,
} from './components/modals';
import { DnsRecordsView, type DomainsTabCategory } from './components/records';
import { getDomainsThemeVars } from './config/domains-theme.tokens';
import { useDomainsStore } from './hooks/useDomainsStore';
import { domainsService } from './services/domains.service';
import type {
  CreateRecordPayload,
  DnsAuditEntry,
  DomainItem,
  DomainRecordItem,
  MailCheckItem,
  UpdateRecordPayload,
} from './types/domains.types';

interface DomainToastState {
  id: number;
  message: string;
  undoRecord?: DomainRecordItem | null;
  undoProxy?: { domainName: string; recordId: string; previousProxied: boolean } | null;
  dnsStatus?: 'checking' | 'live' | null;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  return (
    tag === 'input' ||
    tag === 'textarea' ||
    tag === 'select' ||
    target.isContentEditable
  );
}

export const DomainsView: React.FC = () => {
  const store = useDomainsStore();
  const themeVars = useMemo(() => getDomainsThemeVars(), []);
  const [selectedDomainName, setSelectedDomainName] = useState<string | null>(() => {
    const cached = domainsService.getCachedDomains();
    return cached.length > 0 ? cached[0].name : null;
  });
  const [activeTab, setActiveTab] = useState<DomainsTabCategory>('all');

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const focusedRecordRef = useRef<DomainRecordItem | null>(null);

  const [recordModalOpen, setRecordModalOpen] = useState(false);
  const [recordModalMode, setRecordModalMode] = useState<RecordModalMode>('add');
  const [activeRecord, setActiveRecord] = useState<DomainRecordItem | null>(null);
  const [modalPrefill, setModalPrefill] = useState<RecordModalPrefill | null>(null);

  const [deletingRecord, setDeletingRecord] = useState<DomainRecordItem | null>(null);
  const [recentChangesOpen, setRecentChangesOpen] = useState(false);
  const [toast, setToast] = useState<DomainToastState | null>(null);

  const selectedDomain = useMemo(() => {
    if (!selectedDomainName) return null;
    return (
      store.domains.find(
        (d) => d.name.toLowerCase() === selectedDomainName.toLowerCase()
      ) ?? null
    );
  }, [store.domains, selectedDomainName]);

  useEffect(() => {
    if (!toast) return;
    const delay = toast.undoRecord || toast.undoProxy ? 30_000 : 5_000;
    const t = window.setTimeout(() => setToast(null), delay);
    return () => window.clearTimeout(t);
  }, [toast]);

  const handleOpenAddModal = useCallback(
    (prefill?: RecordModalPrefill) => {
      const target = selectedDomain || store.domains[0] || null;
      if (!target) return;
      if (!selectedDomain) setSelectedDomainName(target.name);
      setRecordModalMode('add');
      setActiveRecord(null);
      setModalPrefill(prefill ?? null);
      setRecordModalOpen(true);
    },
    [selectedDomain, store.domains]
  );

  const handleOpenRecordModal = useCallback((record: DomainRecordItem) => {
    setActiveRecord(record);
    setRecordModalMode(record.locked ? 'view' : 'edit');
    setModalPrefill(null);
    setRecordModalOpen(true);
  }, []);

  // Global keyboard shortcuts: N (new record), / (focus search), E (edit focused row)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isEditableElement(e.target)) return;
      if (document.querySelector('[role="dialog"]')) return;

      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        handleOpenAddModal();
      } else if (e.key === '/') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'e' || e.key === 'E') {
        if (focusedRecordRef.current) {
          e.preventDefault();
          handleOpenRecordModal(focusedRecordRef.current);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleOpenAddModal, handleOpenRecordModal]);

  // Listen for Cmd+K command palette actions
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ action: string; domainName?: string }>).detail;
      if (!detail) return;
      if (detail.action === 'add-record') {
        if (detail.domainName) setSelectedDomainName(detail.domainName);
        setRecordModalMode('add');
        setActiveRecord(null);
        setModalPrefill(null);
        setRecordModalOpen(true);
      } else if (detail.action === 'mail-setup') {
        if (detail.domainName) setSelectedDomainName(detail.domainName);
        else if (!selectedDomainName && store.domains.length > 0) {
          setSelectedDomainName(store.domains[0].name);
        }
        setActiveTab('mail');
      }
    };
    window.addEventListener('onevault-domains-command', handler);
    return () => window.removeEventListener('onevault-domains-command', handler);
  }, [selectedDomainName, store.domains]);

  const showToast = useCallback(
    (
      message: string,
      opts?: {
        undoRecord?: DomainRecordItem | null;
        undoProxy?: { domainName: string; recordId: string; previousProxied: boolean } | null;
        dnsStatus?: 'checking' | 'live' | null;
      }
    ) => {
      setToast({
        id: Date.now(),
        message,
        undoRecord: opts?.undoRecord ?? null,
        undoProxy: opts?.undoProxy ?? null,
        dnsStatus: opts?.dnsStatus ?? null,
      });
    },
    []
  );

  const runDnsCheckToast = useCallback(
    (domainName: string, name: string, type: string, content: string, baseMessage: string) => {
      showToast(baseMessage, { dnsStatus: 'checking' });
      void domainsService
        .verifyDnsPropagation(domainName, name, type, content)
        .then((res) => {
          setToast((prev) =>
            prev ? { ...prev, dnsStatus: res.live ? 'live' : null } : prev
          );
        })
        .catch(() => {
          setToast((prev) => (prev ? { ...prev, dnsStatus: null } : prev));
        });
    },
    [showToast]
  );

  const handleDuplicateRecord = (record: DomainRecordItem) => {
    setSelectedDomainName(record.domainName);
    setRecordModalMode('add');
    setActiveRecord(null);
    setModalPrefill({
      subdomain: record.subdomain === '@' ? 'copy' : `${record.subdomain}-copy`,
      type: record.type,
      content: record.content,
      priority: record.priority,
      proxied: record.proxied,
      ttl: record.ttl,
      comment: record.comment ?? undefined,
    });
    setRecordModalOpen(true);
  };

  const handleToggleProxy = async (record: DomainRecordItem) => {
    if (record.locked) return;
    const previousProxied = Boolean(record.proxied);
    try {
      await store.updateRecord(record.domainName, record.id, {
        proxied: !previousProxied,
        ttl: !previousProxied ? 1 : record.ttl,
      });
      showToast(
        !previousProxied ? 'Proxy enabled (Proxied).' : 'Proxy disabled (DNS only).',
        {
          undoProxy: {
            domainName: record.domainName,
            recordId: record.id,
            previousProxied,
          },
        }
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update proxy status.');
    }
  };

  const handleMailCheckAction = (domain: DomainItem, check: MailCheckItem) => {
    const domainRecs = store.recordsByDomain[domain.name.toLowerCase()] || [];

    if (check.action === 'View' && check.recordIds.length > 0) {
      const target = domainRecs.find((r) => r.id === check.recordIds[0]);
      if (target) {
        handleOpenRecordModal(target);
        return;
      }
    }

    if (check.action === 'Fix' && check.recordIds.length > 0) {
      const target = domainRecs.find((r) => r.id === check.recordIds[0]);
      if (target) {
        if (check.suggestedFix) {
          setActiveRecord({
            ...target,
            content: check.suggestedFix.content,
          });
          setRecordModalMode('edit');
          setModalPrefill(null);
          setRecordModalOpen(true);
          return;
        }
        handleOpenRecordModal(target);
        return;
      }
    }

    const prefillMap: Record<MailCheckItem['key'], RecordModalPrefill> = {
      receiving: { templateId: 'mx' },
      spf: { templateId: 'spf' },
      dkim: {
        type: 'TXT',
        subdomain: 'default._domainkey',
        content: '',
        proxied: false,
      },
      dmarc: { templateId: 'dmarc' },
    };
    handleOpenAddModal(prefillMap[check.key]);
  };

  const handleCreateRecord = async (domainName: string, payload: CreateRecordPayload) => {
    const created = await store.createRecord(domainName, payload);
    runDnsCheckToast(domainName, created.name, created.type, created.content, 'Record added');
  };

  const handleUpdateRecord = async (
    domainName: string,
    recordId: string,
    payload: UpdateRecordPayload
  ) => {
    const updated = await store.updateRecord(domainName, recordId, payload);
    runDnsCheckToast(domainName, updated.name, updated.type, updated.content, 'Record updated');
  };

  const handleConfirmDeleteRecord = async (record: DomainRecordItem) => {
    await store.deleteRecord(record.domainName, record.id);
    showToast('Record deleted.', { undoRecord: record });
  };

  const handleBulkDeleteRecords = async (records: DomainRecordItem[]) => {
    for (const r of records) {
      await store.deleteRecord(r.domainName, r.id);
    }
    showToast(`Deleted ${records.length} record(s).`);
  };

  const handleUndoDelete = async (record: DomainRecordItem) => {
    setToast(null);
    await store.createRecord(record.domainName, {
      subdomain: record.subdomain,
      type: record.type,
      content: record.content,
      priority: record.priority,
      ttl: record.ttl,
      proxied: record.proxied,
      comment: record.comment ?? undefined,
    });
    showToast('Record restored');
  };

  const handleUndoProxy = async (undo: NonNullable<DomainToastState['undoProxy']>) => {
    setToast(null);
    await store.updateRecord(undo.domainName, undo.recordId, {
      proxied: undo.previousProxied,
    });
    showToast('Proxy status restored');
  };

  const handleUndoAuditEntry = async (entry: DnsAuditEntry) => {
    if (entry.action === 'delete' && entry.before) {
      await store.createRecord(entry.zoneName, {
        subdomain: entry.before.subdomain,
        type: entry.before.type,
        content: entry.before.content,
        priority: entry.before.priority,
        ttl: entry.before.ttl,
        proxied: entry.before.proxied,
        comment: entry.before.comment ?? undefined,
      });
      showToast('Record restored');
    } else if (entry.action === 'create' && entry.after) {
      await store.deleteRecord(entry.zoneName, entry.after.id);
      showToast('Record creation undone');
    } else if (entry.action === 'update' && entry.before && entry.after) {
      await store.updateRecord(entry.zoneName, entry.after.id, {
        subdomain: entry.before.subdomain,
        type: entry.before.type,
        content: entry.before.content,
        priority: entry.before.priority,
        ttl: entry.before.ttl,
        proxied: entry.before.proxied,
        comment: entry.before.comment ?? undefined,
      });
      showToast('Record update undone');
    }
    await store.loadRecentChanges();
  };

  const handleManageAliases = (domainName: string) => {
    const nextPath = `/mail?domain=${encodeURIComponent(domainName)}`;
    window.history.pushState(null, '', nextPath);
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  const handleCopyText = (text: string, label = 'Copied to clipboard') => {
    void navigator.clipboard.writeText(text);
    showToast(label);
  };

  const activeModalDomain =
    (activeRecord
      ? store.domains.find((d) => d.name.toLowerCase() === activeRecord.domainName.toLowerCase())
      : null) ||
    selectedDomain ||
    store.domains[0] ||
    null;

  const activeModalExistingRecords = activeModalDomain
    ? store.recordsByDomain[activeModalDomain.name.toLowerCase()] || []
    : [];

  return (
    <section
      style={themeVars}
      className="flex-1 flex flex-col gap-2.5"
    >
      <DomainsHeader
        onRefresh={() => void store.refreshAll()}
        isRefreshing={store.isRefreshing}
        latestFetchedAt={store.latestFetchedAt}
        onOpenRecentChanges={() => {
          void store.loadRecentChanges();
          setRecentChangesOpen(true);
        }}
        recentChangesCount={store.recentChanges.length}
        onAddRecord={() => handleOpenAddModal()}
        canAddRecord={store.domains.length > 0}
      />

      {store.error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-sm border border-[var(--dom-border)] bg-[var(--dom-surface)] p-3 text-xs font-medium"
          style={{
            borderLeftWidth: '3px',
            borderLeftColor: 'var(--dom-status-missing)',
            color: 'var(--dom-status-missing)',
          }}
        >
          <WarningCircle size={16} weight="bold" className="shrink-0" />
          <span>{store.error}</span>
          <button
            type="button"
            onClick={() => void store.refreshAll()}
            className="ml-auto underline font-semibold cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {store.isLoadingDomains && store.domains.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 rounded-sm border border-[var(--dom-border)] bg-[var(--dom-panel)] text-[var(--dom-text-secondary)] space-y-2">
          <CircleNotch size={24} weight="bold" className="animate-spin text-[var(--dom-text-primary)]" />
          <span className="text-xs font-medium">Fetching Cloudflare domains list...</span>
        </div>
      ) : store.domains.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 rounded-sm border border-[var(--dom-border)] bg-[var(--dom-panel)] text-center space-y-2">
          <p className="text-sm font-semibold text-[var(--dom-text-primary)]">No domains found</p>
          <p className="text-xs text-[var(--dom-text-secondary)] max-w-sm">
            No Cloudflare zones or local domains are configured yet.
          </p>
        </div>
      ) : (
        <div className="flex-1 flex flex-col gap-2.5">
          <DnsRecordsView
            selectedDomain={selectedDomain}
            allDomains={store.domains}
            recordsByDomain={store.recordsByDomain}
            fetchedAtByDomain={store.fetchedAtByDomain}
            isLoading={store.isLoadingRecords}
            isRefreshing={store.isRefreshing}
            activeTab={activeTab}
            searchInputRef={searchInputRef}
            onChangeTab={setActiveTab}
            onSelectDomain={(domain) =>
              setSelectedDomainName(domain ? domain.name : null)
            }
            onRefresh={() => void store.refreshAll()}
            onOpenRecordModal={handleOpenRecordModal}
            onToggleProxy={(rec) => void handleToggleProxy(rec)}
            onDuplicateRecord={handleDuplicateRecord}
            onDeleteRecord={(record) => setDeletingRecord(record)}
            onBulkDeleteRecords={handleBulkDeleteRecords}
            onMailCheckAction={handleMailCheckAction}
            onSetupMail={(domain) => {
              setSelectedDomainName(domain.name);
              handleOpenAddModal({ templateId: 'mx' });
            }}
            onManageAliases={handleManageAliases}
            onCopyText={handleCopyText}
            onFocusRow={(rec) => {
              focusedRecordRef.current = rec;
            }}
          />
        </div>
      )}

      <RecordModal
        isOpen={recordModalOpen}
        mode={recordModalMode}
        domain={activeModalDomain}
        allDomains={store.domains}
        recordsByDomain={store.recordsByDomain}
        record={activeRecord}
        prefill={modalPrefill}
        existingRecords={activeModalExistingRecords}
        onClose={() => setRecordModalOpen(false)}
        onCreate={handleCreateRecord}
        onUpdate={handleUpdateRecord}
        onRequestDelete={(rec) => setDeletingRecord(rec)}
      />

      <DeleteRecordModal
        isOpen={Boolean(deletingRecord)}
        record={deletingRecord}
        allDomainRecords={
          deletingRecord
            ? store.recordsByDomain[deletingRecord.domainName.toLowerCase()] || []
            : []
        }
        onClose={() => setDeletingRecord(null)}
        onConfirm={handleConfirmDeleteRecord}
      />

      <RecentChangesModal
        isOpen={recentChangesOpen}
        entries={store.recentChanges}
        onClose={() => setRecentChangesOpen(false)}
        onUndoMostRecent={handleUndoAuditEntry}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-16 md:bottom-4 right-4 z-[9999] flex items-center gap-2.5 rounded-sm border border-[var(--dom-border)] bg-[var(--dom-panel)] px-3 py-2 text-xs text-[var(--dom-text-primary)]"
          style={{ borderLeftWidth: '3px', borderLeftColor: 'var(--dom-accent)' }}
        >
          <Check size={14} weight="bold" style={{ color: 'var(--dom-status-good)' }} className="shrink-0" />
          <span>{toast.message}</span>

          {toast.dnsStatus === 'checking' && (
            <span className="inline-flex items-center gap-1 rounded-sm bg-[var(--dom-control)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--dom-text-secondary)]">
              <CircleNotch size={10} className="animate-spin" />
              <span>Checking DNS</span>
            </span>
          )}
          {toast.dnsStatus === 'live' && (
            <span
              className="inline-flex items-center gap-1 rounded-sm bg-[var(--dom-control)] px-1.5 py-0.5 font-mono text-[10px]"
              style={{ color: 'var(--dom-status-good)' }}
            >
              <span>Live</span>
            </span>
          )}

          {toast.undoRecord && (
            <button
              type="button"
              onClick={() => void handleUndoDelete(toast.undoRecord!)}
              className="inline-flex items-center gap-1 rounded-sm border border-[var(--dom-border)] bg-[var(--dom-control)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--dom-text-primary)] hover:bg-[var(--dom-control-hover)] cursor-pointer"
            >
              <ArrowUUpLeft size={11} />
              <span>Undo</span>
            </button>
          )}

          {toast.undoProxy && (
            <button
              type="button"
              onClick={() => void handleUndoProxy(toast.undoProxy!)}
              className="inline-flex items-center gap-1 rounded-sm border border-[var(--dom-border)] bg-[var(--dom-control)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--dom-text-primary)] hover:bg-[var(--dom-control-hover)] cursor-pointer"
            >
              <ArrowUUpLeft size={11} />
              <span>Undo</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="p-0.5 text-[var(--dom-text-secondary)] hover:text-[var(--dom-text-primary)] cursor-pointer"
          >
            <X size={12} />
          </button>
        </div>
      )}
    </section>
  );
};
