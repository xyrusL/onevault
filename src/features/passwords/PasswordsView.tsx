import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowsClockwise,
  MagnifyingGlass,
  Tag,
  Trash,
  WarningCircle,
} from '@phosphor-icons/react';
import { ClipboardToast } from '../../shared/components/feedback/ClipboardToast';
import {
  BaseModal,
  ModalAlert,
  ModalButton,
} from '../../shared/components/modals';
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
  CredentialDetailDrawer,
  PasswordsAuditPanel,
  PasswordsFavoritesPanel,
  PasswordsTablePanel,
  PasswordsTwoFactorPanel,
} from './components/panels';
import { preferencesService } from '../settings/services/preferences.service';
import { passwordsService } from './services/passwords.service';
import type {
  CreatePasswordPayload,
  PasswordCredential,
  PasswordSortField,
  PasswordStrengthInfo,
  PasswordTabId,
  SortDirection,
} from './types/passwords.types';
import {
  buildPasswordCountMap,
  computeVaultHealth,
  evaluatePasswordStrength,
  generateSecurePassword,
  getCalendarDayKey,
  recordPasswordRotation,
} from './utils/password-strength.utils';

const PAGE_SIZE_STORAGE_KEY = 'onevault.passwords.pageSize.v2';
const PAGE_SIZE_OPTIONS = [25, 50, 100];

function readStoredPageSize(): number {
  try {
    const raw = localStorage.getItem(PAGE_SIZE_STORAGE_KEY);
    const parsed = Number(raw);
    return PAGE_SIZE_OPTIONS.includes(parsed) ? parsed : 50;
  } catch {
    return 50;
  }
}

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
  const [pageSize, setPageSize] = useState<number>(readStoredPageSize);
  const [sortField, setSortField] = useState<PasswordSortField>('siteName');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [selectedDetailId, setSelectedDetailId] = useState<string | null>(null);
  const [isListScrolled, setIsListScrolled] = useState(false);
  const [scrollToRowId, setScrollToRowId] = useState<string | null>(null);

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

  // Guided "Fix Next" state
  const [guidedQueue, setGuidedQueue] = useState<string[]>([]);
  const [guidedIndex, setGuidedIndex] = useState(0);

  // Bulk / batch action modals
  const [confirmBulkAction, setConfirmBulkAction] = useState<
    'delete' | 'rotate' | null
  >(null);
  const [rotateWeakIds, setRotateWeakIds] = useState<string[] | null>(null);
  const [isBulkTagModalOpen, setIsBulkTagModalOpen] = useState(false);
  const [bulkTagInput, setBulkTagInput] = useState('');
  const [isBulkProcessing, setIsBulkProcessing] = useState(false);

  // Clipboard toast state
  const [clipboardToast, setClipboardToast] = useState<{
    message: string;
    remainingSeconds: number | null;
    totalSeconds?: number;
    copiedSecret?: string;
  } | null>(null);
  const clipboardTimerRef = useRef<number | null>(null);

  const clearClipboardTimer = useCallback(() => {
    if (clipboardTimerRef.current !== null) {
      window.clearInterval(clipboardTimerRef.current);
      clipboardTimerRef.current = null;
    }
  }, []);

  const clearSystemClipboard = useCallback(async () => {
    clearClipboardTimer();
    try {
      await navigator.clipboard.writeText('');
    } catch {
      // Ignore clipboard clear errors when document is unfocused
    }
    setClipboardToast(null);
  }, [clearClipboardTimer]);

  const handleCopyPassword = useCallback(
    async (password: string, siteName: string) => {
      if (!password) return;
      try {
        await navigator.clipboard.writeText(password);
      } catch {
        return;
      }
      clearClipboardTimer();
      const clearDelay = preferencesService.getPreferences().clipboardClearSeconds;
      if (!clearDelay || clearDelay <= 0) {
        setClipboardToast({
          message: `Copied ${siteName} password`,
          remainingSeconds: null,
        });
        clipboardTimerRef.current = window.setTimeout(() => {
          setClipboardToast(null);
          clipboardTimerRef.current = null;
        }, 2200) as unknown as number;
        return;
      }

      setClipboardToast({
        message: `${siteName} password`,
        remainingSeconds: clearDelay,
        totalSeconds: clearDelay,
        copiedSecret: password,
      });

      clipboardTimerRef.current = window.setInterval(() => {
        setClipboardToast((prev) => {
          if (!prev || prev.remainingSeconds === null) return null;
          if (prev.remainingSeconds <= 1) {
            clearClipboardTimer();
            void navigator.clipboard.writeText('').catch(() => {});
            return null;
          }
          return { ...prev, remainingSeconds: prev.remainingSeconds - 1 };
        });
      }, 1000);
    },
    [clearClipboardTimer]
  );

  const handleCopyText = useCallback(
    async (text: string, label: string) => {
      if (!text) return;
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        return;
      }
      clearClipboardTimer();
      setClipboardToast({ message: label, remainingSeconds: null });
      clipboardTimerRef.current = window.setTimeout(() => {
        setClipboardToast(null);
        clipboardTimerRef.current = null;
      }, 2000) as unknown as number;
    },
    [clearClipboardTimer]
  );

  useEffect(() => () => clearClipboardTimer(), [clearClipboardTimer]);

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

  // Listen for global ⌘K search or dashboard focus events
  useEffect(() => {
    const handleFocusCred = (e: Event) => {
      const custom = e as CustomEvent<{
        credentialId?: string;
        tab?: PasswordTabId;
      }>;
      if (custom.detail?.tab) {
        setActiveTab(custom.detail.tab);
      }
      if (custom.detail?.credentialId) {
        setActiveTab('all');
        setSelectedDetailId(custom.detail.credentialId);
      }
    };
    window.addEventListener('onevault-passwords-focus', handleFocusCred);
    return () =>
      window.removeEventListener('onevault-passwords-focus', handleFocusCred);
  }, []);

  // Live 1-second ticker so linked 2FA TOTP codes & relative times stay synchronized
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

  const showUpdatedColumn = useMemo(() => {
    const uniqueDays = new Set(
      credentials.map((c) => getCalendarDayKey(c.updatedAt)).filter(Boolean)
    );
    return uniqueDays.size > 1;
  }, [credentials]);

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

  const { linkedCount, linked2FACount, linkedAliasCount } = useMemo(() => {
    let total = 0;
    let twoFa = 0;
    let aliases = 0;
    for (const cred of credentials) {
      const has2FA = Boolean(
        cred.linkedTwoFactorId && tokenById.has(cred.linkedTwoFactorId)
      );
      const hasAlias = Boolean(
        cred.username && mailAliasSet.has(cred.username.trim().toLowerCase())
      );
      if (has2FA) twoFa++;
      if (hasAlias) aliases++;
      if (has2FA || hasAlias) total++;
    }
    return {
      linkedCount: total,
      linked2FACount: twoFa,
      linkedAliasCount: aliases,
    };
  }, [credentials, tokenById, mailAliasSet]);

  const searchFilteredAll = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = !q
      ? [...credentials]
      : credentials.filter(
          (c) =>
            c.siteName.toLowerCase().includes(q) ||
            c.websiteUrl.toLowerCase().includes(q) ||
            c.username.toLowerCase().includes(q) ||
            c.notes.toLowerCase().includes(q)
        );

    const healthRank: Record<string, number> = {
      weak: 0,
      reused: 1,
      strong: 2,
    };

    filtered.sort((a, b) => {
      let cmp = 0;
      if (sortField === 'siteName') {
        cmp = a.siteName.localeCompare(b.siteName, undefined, {
          sensitivity: 'base',
        });
      } else if (sortField === 'username') {
        cmp = a.username.localeCompare(b.username, undefined, {
          sensitivity: 'base',
        });
      } else if (sortField === 'health') {
        const la = strengthById.get(a.id)?.level ?? 'strong';
        const lb = strengthById.get(b.id)?.level ?? 'strong';
        cmp = healthRank[la] - healthRank[lb];
      } else if (sortField === 'updatedAt') {
        cmp = a.updatedAt.localeCompare(b.updatedAt);
      }
      return sortDirection === 'asc' ? cmp : -cmp;
    });

    return filtered;
  }, [credentials, searchQuery, sortField, sortDirection, strengthById]);

  const totalPages = Math.max(1, Math.ceil(searchFilteredAll.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedAll = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return searchFilteredAll.slice(start, start + pageSize);
  }, [searchFilteredAll, safePage, pageSize]);

  const availableLetters = useMemo(() => {
    const set = new Set<string>();
    for (const cred of searchFilteredAll) {
      const ch = cred.siteName.trim().charAt(0).toUpperCase();
      set.add(/^[A-Z]$/.test(ch) ? ch : '#');
    }
    return set;
  }, [searchFilteredAll]);

  const handleJumpToLetter = useCallback(
    (letter: string) => {
      const idx = searchFilteredAll.findIndex((cred) => {
        const ch = cred.siteName.trim().charAt(0).toUpperCase();
        const normalized = /^[A-Z]$/.test(ch) ? ch : '#';
        return normalized === letter;
      });
      if (idx === -1) return;
      const targetPage = Math.floor(idx / pageSize) + 1;
      setCurrentPage(targetPage);
      setScrollToRowId(searchFilteredAll[idx].id);
    },
    [searchFilteredAll, pageSize]
  );

  const handleClearScrollToRow = useCallback(() => {
    setScrollToRowId(null);
  }, []);

  const handleSortChange = (field: PasswordSortField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
    setCurrentPage(1);
  };

  const handlePageSizeChange = (size: number) => {
    setPageSize(size);
    setCurrentPage(1);
    try {
      localStorage.setItem(PAGE_SIZE_STORAGE_KEY, String(size));
    } catch {
      // Ignore storage errors
    }
  };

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
      const prev = credentials.find((c) => c.id === existingId);
      if (prev && prev.password !== payload.password) {
        recordPasswordRotation(existingId, prev.password);
      }
      const updated = await passwordsService.update(existingId, payload);
      setCredentials((list) =>
        list.map((item) => (item.id === existingId ? updated : item))
      );

      // Advance guided fix flow if active
      if (guidedQueue.length > 0) {
        const nextIdx = guidedIndex + 1;
        if (nextIdx < guidedQueue.length) {
          const nextCred = credentials.find((c) => c.id === guidedQueue[nextIdx]);
          if (nextCred) {
            setGuidedIndex(nextIdx);
            window.setTimeout(() => {
              setFormModalState({
                isOpen: true,
                mode: 'rotate',
                credential: nextCred,
              });
            }, 60);
            return;
          }
        }
        setGuidedQueue([]);
        setGuidedIndex(0);
      }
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
    setSelectedIds((prev) => {
      if (!prev.has(id)) return prev;
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
    if (selectedDetailId === id) {
      setSelectedDetailId(null);
    }
  };

  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleToggleSelectAll = () => {
    const pageIds = paginatedAll.map((c) => c.id);
    const allSelected =
      pageIds.length > 0 && pageIds.every((id) => selectedIds.has(id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        for (const id of pageIds) next.delete(id);
      } else {
        for (const id of pageIds) next.add(id);
      }
      return next;
    });
  };

  const handleExecuteBulkDelete = async () => {
    const ids = Array.from(selectedIds);
    setIsBulkProcessing(true);
    try {
      for (const id of ids) {
        await passwordsService.remove(id);
      }
      setCredentials((prev) => prev.filter((item) => !selectedIds.has(item.id)));
      setSelectedIds(new Set());
      setConfirmBulkAction(null);
    } finally {
      setIsBulkProcessing(false);
    }
  };

  const handleExecuteRotateIds = async (ids: string[]) => {
    setIsBulkProcessing(true);
    try {
      const updatedMap = new Map<string, PasswordCredential>();
      for (const id of ids) {
        const existing = credentials.find((c) => c.id === id);
        if (!existing) continue;
        recordPasswordRotation(id, existing.password);
        const newPassword = generateSecurePassword({
          length: 24,
          uppercase: true,
          lowercase: true,
          numbers: true,
          symbols: true,
        });
        const updated = await passwordsService.update(id, {
          password: newPassword,
        });
        updatedMap.set(id, updated);
      }
      setCredentials((prev) =>
        prev.map((item) => updatedMap.get(item.id) ?? item)
      );
      setSelectedIds(new Set());
      setConfirmBulkAction(null);
      setRotateWeakIds(null);
      setClipboardToast({
        message: `Rotated ${updatedMap.size} ${updatedMap.size === 1 ? 'password' : 'passwords'}`,
        remainingSeconds: null,
      });
    } finally {
      setIsBulkProcessing(false);
    }
  };

  const handleBulkFavorite = async () => {
    const ids = Array.from(selectedIds);
    const updatedMap = new Map<string, PasswordCredential>();
    for (const id of ids) {
      const cred = credentials.find((c) => c.id === id);
      if (!cred) continue;
      const updated = await passwordsService.update(id, {
        isFavorite: !cred.isFavorite,
      });
      updatedMap.set(id, updated);
    }
    setCredentials((prev) =>
      prev.map((item) => updatedMap.get(item.id) ?? item)
    );
    setSelectedIds(new Set());
  };

  const handleExecuteBulkTag = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTag = bulkTagInput.trim().replace(/^#+/, '');
    if (!cleanTag) return;
    const tagToken = `#${cleanTag}`;
    setIsBulkProcessing(true);
    try {
      const updatedMap = new Map<string, PasswordCredential>();
      for (const id of Array.from(selectedIds)) {
        const cred = credentials.find((c) => c.id === id);
        if (!cred) continue;
        const currentNotes = cred.notes.trim();
        if (currentNotes.includes(tagToken)) continue;
        const nextNotes = currentNotes ? `${currentNotes}\n${tagToken}` : tagToken;
        const updated = await passwordsService.update(id, { notes: nextNotes });
        updatedMap.set(id, updated);
      }
      setCredentials((prev) =>
        prev.map((item) => updatedMap.get(item.id) ?? item)
      );
      setIsBulkTagModalOpen(false);
      setBulkTagInput('');
      setSelectedIds(new Set());
    } finally {
      setIsBulkProcessing(false);
    }
  };

  const handleStartGuidedFix = (orderedIds: string[]) => {
    if (orderedIds.length === 0) return;
    const firstCred = credentials.find((c) => c.id === orderedIds[0]);
    if (!firstCred) return;
    setGuidedQueue(orderedIds);
    setGuidedIndex(0);
    setFormModalState({
      isOpen: true,
      mode: 'rotate',
      credential: firstCred,
    });
  };

  const detailCredential = useMemo(
    () => credentials.find((c) => c.id === selectedDetailId) ?? null,
    [credentials, selectedDetailId]
  );

  const tabs: Array<{
    id: PasswordTabId;
    label: string;
    mobileLabel: string;
    count: number;
  }> = [
    { id: 'all', label: 'All Logins', mobileLabel: 'All', count: credentials.length },
    { id: '2fa', label: '2FA Linked', mobileLabel: '2FA', count: twoFactorLinkedList.length },
    { id: 'reused', label: 'At Risk', mobileLabel: 'At Risk', count: actionableList.length },
    { id: 'fav', label: 'Favorites', mobileLabel: 'Fav', count: favoritesList.length },
  ];

  return (
    <section className="h-full flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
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

      <PasswordsSummaryCards
        health={healthSummary}
        linkedCount={linkedCount}
        linked2FACount={linked2FACount}
        linkedAliasCount={linkedAliasCount}
        isCompact={isListScrolled}
      />

      <section
        aria-label="Stored credentials"
        className="flex-1 min-h-0 rounded-md border border-default bg-surface-low flex flex-col overflow-hidden"
      >
        {/* Filter Tabs & Search Toolbar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2 px-3 sm:px-4 py-2 sm:py-2.5 border-b border-default bg-surface-container shrink-0">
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
                  onClick={() => {
                    setActiveTab(tab.id);
                    setIsListScrolled(false);
                  }}
                  className={`px-1.5 sm:px-2.5 py-1 rounded-sm font-sans text-xs font-semibold text-center whitespace-nowrap transition-colors duration-100 cursor-pointer ${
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

          <div className="flex items-center gap-2.5 w-full lg:w-auto">
            {activeTab === 'all' && (
              <span className="hidden xl:inline font-mono text-xs text-fg-secondary whitespace-nowrap tabular-nums">
                {searchQuery.trim()
                  ? `${searchFilteredAll.length} of ${credentials.length} logins`
                  : `${credentials.length} logins`}
              </span>
            )}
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
        </div>

        {activeTab === 'all' && (
          <PasswordsTablePanel
            credentials={paginatedAll}
            totalFiltered={searchFilteredAll.length}
            currentPage={safePage}
            pageSize={pageSize}
            pageSizeOptions={PAGE_SIZE_OPTIONS}
            onPageChange={setCurrentPage}
            onPageSizeChange={handlePageSizeChange}
            sortField={sortField}
            sortDirection={sortDirection}
            onSortChange={handleSortChange}
            availableLetters={availableLetters}
            onJumpToLetter={handleJumpToLetter}
            scrollToRowId={scrollToRowId}
            onClearScrollToRow={handleClearScrollToRow}
            onScrollStateChange={setIsListScrolled}
            selectedIds={selectedIds}
            onToggleSelect={handleToggleSelect}
            onToggleSelectAll={handleToggleSelectAll}
            onClearSelection={() => setSelectedIds(new Set())}
            onBulkRotate={() => setConfirmBulkAction('rotate')}
            onBulkDelete={() => setConfirmBulkAction('delete')}
            onBulkFavorite={() => void handleBulkFavorite()}
            onBulkTag={() => setIsBulkTagModalOpen(true)}
            strengthById={strengthById}
            tokenById={tokenById}
            mailAliasSet={mailAliasSet}
            nowMs={nowMs}
            showUpdatedColumn={showUpdatedColumn}
            isLoading={isLoading}
            hasSearchQuery={Boolean(searchQuery.trim())}
            onSelectRow={(cred) => setSelectedDetailId(cred.id)}
            onEdit={(cred) =>
              setFormModalState({ isOpen: true, mode: 'edit', credential: cred })
            }
            onDelete={(cred) => setDeletingCredential(cred)}
            onToggleFavorite={(cred) => void handleToggleFavorite(cred)}
            onOpenCreate={() =>
              setFormModalState({ isOpen: true, mode: 'create', credential: null })
            }
            onCopyPassword={(pwd, site) => void handleCopyPassword(pwd, site)}
            onCopyText={(txt, lbl) => void handleCopyText(txt, lbl)}
          />
        )}

        {activeTab === '2fa' && (
          <PasswordsTwoFactorPanel
            credentials={twoFactorLinkedList}
            tokenById={tokenById}
            strengthById={strengthById}
            availableTokenCount={twoFactorTokens.length}
            nowMs={nowMs}
            onBrowseAll={() => setActiveTab('all')}
            onCopyPassword={(pwd, site) => void handleCopyPassword(pwd, site)}
            onCopyText={(txt, lbl) => void handleCopyText(txt, lbl)}
          />
        )}

        {activeTab === 'reused' && (
          <PasswordsAuditPanel
            credentials={actionableList}
            strengthById={strengthById}
            onRotate={(cred) => {
              setGuidedQueue([]);
              setFormModalState({ isOpen: true, mode: 'rotate', credential: cred });
            }}
            onStartGuidedFix={handleStartGuidedFix}
            onRotateAllWeak={(weakIds) => setRotateWeakIds(weakIds)}
            onSelectRow={(cred) => setSelectedDetailId(cred.id)}
            onScrollStateChange={setIsListScrolled}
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
            onBrowseAll={() => setActiveTab('all')}
            onCopyPassword={(pwd, site) => void handleCopyPassword(pwd, site)}
          />
        )}
      </section>

      {/* Detail Side Drawer */}
      <CredentialDetailDrawer
        credential={detailCredential}
        strength={detailCredential ? strengthById.get(detailCredential.id) : undefined}
        linkedToken={
          detailCredential?.linkedTwoFactorId
            ? tokenById.get(detailCredential.linkedTwoFactorId)
            : undefined
        }
        isMailAlias={Boolean(
          detailCredential?.username &&
            mailAliasSet.has(detailCredential.username.trim().toLowerCase())
        )}
        nowMs={nowMs}
        onClose={() => setSelectedDetailId(null)}
        onEdit={(cred) =>
          setFormModalState({ isOpen: true, mode: 'edit', credential: cred })
        }
        onRotate={(cred) => {
          setGuidedQueue([]);
          setFormModalState({ isOpen: true, mode: 'rotate', credential: cred });
        }}
        onDelete={(cred) => setDeletingCredential(cred)}
        onToggleFavorite={(cred) => void handleToggleFavorite(cred)}
        onCopyPassword={(pwd, site) => void handleCopyPassword(pwd, site)}
        onCopyText={(txt, lbl) => void handleCopyText(txt, lbl)}
      />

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
        guidedProgress={
          guidedQueue.length > 0
            ? { current: guidedIndex + 1, total: guidedQueue.length }
            : null
        }
        onClose={() => {
          setGuidedQueue([]);
          setGuidedIndex(0);
          setFormModalState((prev) => ({ ...prev, isOpen: false }));
        }}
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

      {/* Bulk Delete / Rotate Confirmation Modal */}
      <BaseModal
        isOpen={confirmBulkAction !== null}
        onClose={() => !isBulkProcessing && setConfirmBulkAction(null)}
        title={
          confirmBulkAction === 'delete'
            ? `Delete ${selectedIds.size} Credentials`
            : `Rotate ${selectedIds.size} Passwords`
        }
        subtitle="Bulk vault operation"
        icon={
          confirmBulkAction === 'delete' ? (
            <Trash size={16} weight="bold" />
          ) : (
            <ArrowsClockwise size={16} weight="bold" />
          )
        }
        iconTone={confirmBulkAction === 'delete' ? 'error' : 'primary'}
        footer={
          <>
            <ModalButton
              variant="secondary"
              onClick={() => setConfirmBulkAction(null)}
              disabled={isBulkProcessing}
            >
              Cancel
            </ModalButton>
            <ModalButton
              variant={confirmBulkAction === 'delete' ? 'danger' : 'primary'}
              disabled={isBulkProcessing}
              onClick={() =>
                confirmBulkAction === 'delete'
                  ? void handleExecuteBulkDelete()
                  : void handleExecuteRotateIds(Array.from(selectedIds))
              }
            >
              {isBulkProcessing
                ? 'Processing...'
                : confirmBulkAction === 'delete'
                  ? 'Delete Selected'
                  : 'Rotate Selected'}
            </ModalButton>
          </>
        }
      >
        <ModalAlert tone={confirmBulkAction === 'delete' ? 'error' : 'warning'}>
          {confirmBulkAction === 'delete'
            ? `This will permanently remove ${selectedIds.size} selected credentials from your vault.`
            : `This will generate new unique 24-character passwords for ${selectedIds.size} selected credentials. Remember to update them on each website.`}
        </ModalAlert>
      </BaseModal>

      {/* Rotate All Weak Confirmation Modal */}
      <BaseModal
        isOpen={rotateWeakIds !== null}
        onClose={() => !isBulkProcessing && setRotateWeakIds(null)}
        title={`Rotate All Weak (${rotateWeakIds?.length ?? 0})`}
        subtitle="Batch generate 24-character high-entropy passwords"
        icon={<ArrowsClockwise size={16} weight="bold" />}
        iconTone="primary"
        footer={
          <>
            <ModalButton
              variant="secondary"
              onClick={() => setRotateWeakIds(null)}
              disabled={isBulkProcessing}
            >
              Cancel
            </ModalButton>
            <ModalButton
              variant="primary"
              disabled={isBulkProcessing}
              onClick={() =>
                rotateWeakIds && void handleExecuteRotateIds(rotateWeakIds)
              }
            >
              {isBulkProcessing ? 'Rotating...' : 'Rotate All Weak'}
            </ModalButton>
          </>
        }
      >
        <ModalAlert tone="warning">
          This will replace all {rotateWeakIds?.length ?? 0} weak passwords in your vault with unique 24-character random secrets. Previous password lengths will be saved to local rotation history.
        </ModalAlert>
      </BaseModal>

      {/* Bulk Tag Modal */}
      <BaseModal
        isOpen={isBulkTagModalOpen}
        onClose={() => !isBulkProcessing && setIsBulkTagModalOpen(false)}
        title={`Tag ${selectedIds.size} Credentials`}
        subtitle="Appends #tag to credential notes"
        icon={<Tag size={16} weight="bold" />}
        iconTone="secondary"
        footer={
          <>
            <ModalButton
              variant="secondary"
              onClick={() => setIsBulkTagModalOpen(false)}
              disabled={isBulkProcessing}
            >
              Cancel
            </ModalButton>
            <ModalButton
              variant="primary"
              type="submit"
              form="bulk-tag-form"
              disabled={isBulkProcessing || !bulkTagInput.trim()}
            >
              {isBulkProcessing ? 'Applying...' : 'Apply Tag'}
            </ModalButton>
          </>
        }
      >
        <form id="bulk-tag-form" onSubmit={(e) => void handleExecuteBulkTag(e)}>
          <label className="flex flex-col gap-1.5">
            <span className="font-sans text-xs font-semibold text-fg-secondary">
              Tag name
            </span>
            <input
              type="text"
              value={bulkTagInput}
              onChange={(e) => setBulkTagInput(e.target.value)}
              placeholder="e.g. work, finance, personal"
              autoFocus
              className="rounded-md bg-surface-lowest border border-default px-3 py-2 text-xs text-fg-primary focus:border-focus focus:outline-none"
            />
          </label>
        </form>
      </BaseModal>

      {/* Clipboard Auto-Clear Toast */}
      {clipboardToast && (
        <ClipboardToast
          message={clipboardToast.message}
          remainingSeconds={clipboardToast.remainingSeconds}
          totalSeconds={clipboardToast.totalSeconds}
          onClearNow={() => void clearSystemClipboard()}
          onDismiss={() => {
            clearClipboardTimer();
            setClipboardToast(null);
          }}
        />
      )}
    </section>
  );
};
