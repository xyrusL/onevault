import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MagnifyingGlass, WarningCircle } from '@phosphor-icons/react';
import { useViewportPageSize } from '../../shared/hooks';
import { mailService } from '../mail/services/mail.service';
import type { MailAccountItem } from '../mail/types/mail.types';
import { twoFactorService } from '../two-factor/services/two-factor.service';
import type { TwoFactorTokenItem } from '../two-factor/types/two-factor.types';
import { PasswordsHeader } from './components/PasswordsHeader';
import { PasswordsSummaryCards } from './components/PasswordsSummaryCards';
import {
  CredentialFormModal,
  DeleteCredentialModal,
  ExportPasswordsModal,
  GeneratePasswordModal,
  ImportPasswordsModal,
} from './components/modals';
import {
  PasswordsAuditPanel,
  PasswordsFavoritesPanel,
  PasswordsTablePanel,
  PasswordsTwoFactorPanel,
} from './components/panels';
import { passwordsService } from './services/passwords.service';
import type {
  CreatePasswordPayload,
  PasswordCredential,
  PasswordStrengthInfo,
  PasswordTabId,
} from './types/passwords.types';
import {
  buildPasswordCountMap,
  computeVaultHealth,
  evaluatePasswordStrength,
} from './utils/password-strength.utils';

export const PasswordsView: React.FC = () => {
  const cachedCredentials = passwordsService.getCached();
  const [credentials, setCredentials] = useState<PasswordCredential[]>(
    () => cachedCredentials ?? []
  );
  const [twoFactorTokens, setTwoFactorTokens] = useState<TwoFactorTokenItem[]>(
    () => twoFactorService.getCached() ?? []
  );
  const [mailAccounts, setMailAccounts] = useState<MailAccountItem[]>(
    () => mailService.getCached()?.accounts ?? []
  );

  const [isLoading, setIsLoading] = useState<boolean>(() => !cachedCredentials);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const [activeTab, setActiveTab] = useState<PasswordTabId>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  const [isGenModalOpen, setIsGenModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [formModalState, setFormModalState] = useState<{
    isOpen: boolean;
    mode: 'create' | 'edit' | 'rotate';
    credential: PasswordCredential | null;
    initialPassword?: string;
  }>({
    isOpen: false,
    mode: 'create',
    credential: null,
  });
  const [deletingCredential, setDeletingCredential] =
    useState<PasswordCredential | null>(null);

  const tableContainerRef = useRef<HTMLElement>(null);
  const pageSize = useViewportPageSize({
    containerRef: tableContainerRef,
    rowHeight: 50,
    mobileRowHeight: 46,
    mobileBreakpoint: 768,
    headerReserve: 84,
    mobileHeaderReserve: 84,
    footerReserve: 44,
    mobileFooterReserve: 62,
    minRows: 4,
    maxRows: 24,
    rowSelector: '[data-pwd-row]',
  });

  const loadVaultData = useCallback(async () => {
    if (!passwordsService.getCached()?.length) {
      setIsLoading(true);
    }
    setLoadError(null);
    try {
      const [creds, tokens, accounts] = await Promise.all([
        passwordsService.list(),
        twoFactorService.list().catch(() => twoFactorService.getCached() ?? []),
        mailService.list().catch(() => mailService.getCached()?.accounts ?? []),
      ]);
      setCredentials(creds);
      setTwoFactorTokens(tokens);
      setMailAccounts(accounts);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Unable to load password vault.'
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadVaultData();
  }, [loadVaultData]);

  // Live 1-second ticker so linked 2FA TOTP codes stay synchronized
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const tokenById = useMemo(() => {
    const map = new Map<string, TwoFactorTokenItem>();
    for (const token of twoFactorTokens) {
      map.set(token.id, token);
    }
    return map;
  }, [twoFactorTokens]);

  const mailAliasSet = useMemo(() => {
    const set = new Set<string>();
    for (const acc of mailAccounts) {
      if (acc.email) set.add(acc.email.trim().toLowerCase());
    }
    return set;
  }, [mailAccounts]);

  const strengthById = useMemo(() => {
    const counts = buildPasswordCountMap(credentials);
    const map = new Map<string, PasswordStrengthInfo>();
    for (const cred of credentials) {
      map.set(cred.id, evaluatePasswordStrength(cred.password, counts));
    }
    return map;
  }, [credentials]);

  const healthSummary = useMemo(
    () => computeVaultHealth(credentials),
    [credentials]
  );

  const twoFactorLinkedList = useMemo(
    () =>
      credentials.filter(
        (c) => Boolean(c.linkedTwoFactorId && tokenById.has(c.linkedTwoFactorId))
      ),
    [credentials, tokenById]
  );

  const actionableList = useMemo(
    () =>
      credentials.filter((c) => {
        const level = strengthById.get(c.id)?.level;
        return level === 'reused' || level === 'weak';
      }),
    [credentials, strengthById]
  );

  const favoritesList = useMemo(
    () => credentials.filter((c) => c.isFavorite),
    [credentials]
  );

  const linkedCount = useMemo(() => {
    let count = 0;
    for (const cred of credentials) {
      const has2FA = Boolean(
        cred.linkedTwoFactorId && tokenById.has(cred.linkedTwoFactorId)
      );
      const hasAlias = Boolean(
        cred.username && mailAliasSet.has(cred.username.trim().toLowerCase())
      );
      if (has2FA || hasAlias) count++;
    }
    return count;
  }, [credentials, tokenById, mailAliasSet]);

  const searchFilteredAll = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return credentials;
    return credentials.filter(
      (c) =>
        c.siteName.toLowerCase().includes(q) ||
        c.websiteUrl.toLowerCase().includes(q) ||
        c.username.toLowerCase().includes(q) ||
        c.notes.toLowerCase().includes(q)
    );
  }, [credentials, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(searchFilteredAll.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedAll = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return searchFilteredAll.slice(start, start + pageSize);
  }, [searchFilteredAll, safePage, pageSize]);

  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    setCurrentPage(1);
    if (activeTab !== 'all' && value.trim()) {
      setActiveTab('all');
    }
  };

  const handleSaveCredential = async (
    payload: CreatePasswordPayload,
    existingId?: string
  ) => {
    if (existingId) {
      const updated = await passwordsService.update(existingId, payload);
      setCredentials((prev) =>
        prev.map((item) => (item.id === existingId ? updated : item))
      );
    } else {
      const created = await passwordsService.create(payload);
      setCredentials((prev) => [created, ...prev]);
    }
  };

  const handleToggleFavorite = async (credential: PasswordCredential) => {
    const updated = await passwordsService.toggleFavorite(credential);
    setCredentials((prev) =>
      prev.map((item) => (item.id === credential.id ? updated : item))
    );
  };

  const handleDeleteCredential = async (id: string) => {
    await passwordsService.remove(id);
    setCredentials((prev) => prev.filter((item) => item.id !== id));
  };

  const tabs: Array<{
    id: PasswordTabId;
    label: string;
    mobileLabel: string;
    count: number;
  }> = [
    { id: 'all', label: 'All Logins', mobileLabel: 'All', count: credentials.length },
    { id: '2fa', label: '2FA Linked', mobileLabel: '2FA', count: twoFactorLinkedList.length },
    { id: 'reused', label: 'Reused / Weak', mobileLabel: 'Weak', count: actionableList.length },
    { id: 'fav', label: 'Favorites', mobileLabel: 'Fav', count: favoritesList.length },
  ];

  return (
    <section className="flex-1 flex flex-col gap-3">
      <PasswordsHeader
        onOpenImport={() => setIsImportModalOpen(true)}
        onOpenExport={() => setIsExportModalOpen(true)}
        onOpenGenerator={() => setIsGenModalOpen(true)}
        onOpenCreate={() =>
          setFormModalState({ isOpen: true, mode: 'create', credential: null })
        }
      />

      {loadError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-lg bg-surface-low border border-default px-3 py-2 text-xs font-medium text-danger"
        >
          <span className="inline-flex items-center gap-2 min-w-0">
            <WarningCircle size={15} weight="fill" className="shrink-0" />
            <span className="truncate">{loadError}</span>
          </span>
          <button
            type="button"
            onClick={() => void loadVaultData()}
            className="shrink-0 rounded-md border border-default bg-surface-container px-2.5 py-1 text-fg-secondary hover:text-fg-primary cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      <PasswordsSummaryCards health={healthSummary} linkedCount={linkedCount} />

      <section
        ref={tableContainerRef}
        aria-label="Stored credentials"
        className="flex-1 min-h-0 rounded-md border border-default bg-surface-low flex flex-col overflow-hidden"
      >
        {/* Filter Tabs & Search Toolbar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2 px-3 sm:px-4 py-2 sm:py-2.5 border-b border-default bg-surface-container">
          <div
            role="tablist"
            aria-label="Credential views"
            className="grid grid-cols-4 sm:inline-flex items-center gap-1 bg-surface-lowest border border-default rounded-md p-1 w-full lg:w-auto"
          >
            {tabs.map((tab) => {
              const isSelected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  type="button"
                  aria-selected={isSelected}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-1.5 sm:px-2.5 py-1 rounded-sm font-mono text-[10px] sm:text-[11px] font-semibold text-center whitespace-nowrap transition-colors duration-100 cursor-pointer ${
                    isSelected
                      ? 'bg-fg-primary text-canvas'
                      : 'text-fg-secondary hover:text-fg-primary hover:bg-surface-high'
                  }`}
                >
                  <span className="sm:hidden">
                    {tab.mobileLabel} ({tab.count})
                  </span>
                  <span className="hidden sm:inline">
                    {tab.label} ({tab.count})
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-72">
            <MagnifyingGlass
              size={14}
              className="text-fg-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Search site, username, or alias..."
              aria-label="Search passwords"
              className="w-full pl-8 pr-3 py-1.5 rounded-md bg-surface-lowest border border-default text-xs text-fg-primary placeholder:text-fg-placeholder focus:border-focus focus:outline-none"
            />
          </div>
        </div>

        {activeTab === 'all' && (
          <PasswordsTablePanel
            credentials={paginatedAll}
            totalFiltered={searchFilteredAll.length}
            currentPage={safePage}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            strengthById={strengthById}
            tokenById={tokenById}
            mailAliasSet={mailAliasSet}
            nowMs={nowMs}
            isLoading={isLoading}
            hasSearchQuery={Boolean(searchQuery.trim())}
            onEdit={(cred) =>
              setFormModalState({ isOpen: true, mode: 'edit', credential: cred })
            }
            onDelete={(cred) => setDeletingCredential(cred)}
            onToggleFavorite={(cred) => void handleToggleFavorite(cred)}
            onOpenCreate={() =>
              setFormModalState({ isOpen: true, mode: 'create', credential: null })
            }
          />
        )}

        {activeTab === '2fa' && (
          <PasswordsTwoFactorPanel
            credentials={twoFactorLinkedList}
            tokenById={tokenById}
            strengthById={strengthById}
            nowMs={nowMs}
          />
        )}

        {activeTab === 'reused' && (
          <PasswordsAuditPanel
            credentials={actionableList}
            strengthById={strengthById}
            onRotate={(cred) =>
              setFormModalState({ isOpen: true, mode: 'rotate', credential: cred })
            }
          />
        )}

        {activeTab === 'fav' && (
          <PasswordsFavoritesPanel
            credentials={favoritesList}
            tokenById={tokenById}
            onToggleFavorite={(cred) => void handleToggleFavorite(cred)}
            onEdit={(cred) =>
              setFormModalState({ isOpen: true, mode: 'edit', credential: cred })
            }
          />
        )}
      </section>

      <GeneratePasswordModal
        isOpen={isGenModalOpen}
        onClose={() => setIsGenModalOpen(false)}
        onUsePassword={(pwd) =>
          setFormModalState({
            isOpen: true,
            mode: 'create',
            credential: null,
            initialPassword: pwd,
          })
        }
      />

      <CredentialFormModal
        isOpen={formModalState.isOpen}
        mode={formModalState.mode}
        initialCredential={formModalState.credential}
        initialPassword={formModalState.initialPassword}
        twoFactorTokens={twoFactorTokens}
        mailAccounts={mailAccounts}
        onClose={() =>
          setFormModalState((prev) => ({ ...prev, isOpen: false }))
        }
        onSave={handleSaveCredential}
      />

      <DeleteCredentialModal
        credential={deletingCredential}
        onClose={() => setDeletingCredential(null)}
        onConfirmDelete={handleDeleteCredential}
      />

      <ImportPasswordsModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        onImport={async (items, duplicateMode) => {
          const res = await passwordsService.bulkImport(items, duplicateMode);
          const refreshed = await passwordsService.list();
          setCredentials(refreshed);
          return res;
        }}
      />

      <ExportPasswordsModal
        isOpen={isExportModalOpen}
        credentials={credentials}
        onClose={() => setIsExportModalOpen(false)}
        onVerifyPassword={(pwd) => passwordsService.verifyExportPassword(pwd)}
      />
    </section>
  );
};
