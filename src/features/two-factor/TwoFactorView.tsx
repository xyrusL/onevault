import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DownloadSimple,
  Key,
  LinkSimple,
  Plus,
  ShieldCheck,
  Trash,
  UploadSimple,
  WarningCircle,
} from '@phosphor-icons/react';
import { ClipboardToast } from '../../shared/components/feedback/ClipboardToast';
import { BaseModal } from '../../shared/components/modals';
import { passwordsService } from '../passwords/services/passwords.service';
import type { PasswordCredential } from '../passwords/types/passwords.types';
import { TwoFactorCoverageBar } from './components/TwoFactorCoverageBar';
import { TwoFactorHeader } from './components/TwoFactorHeader';
import { TwoFactorIssuerIcon } from './components/TwoFactorIssuerIcon';
import { TwoFactorTokenGrid } from './components/TwoFactorTokenGrid';
import {
  CoverageModalContent,
  CreateTwoFactorModalContent,
  ExportTwoFactorModalContent,
  ImportTwoFactorModalContent,
  LinkLoginModalContent,
  RemoveTwoFactorModalContent,
  TwoFactorDetailsModalContent,
} from './components/modals';
import { twoFactorService } from './services/two-factor.service';
import type {
  ClockSyncStatus,
  CreateTwoFactorPayload,
  ParsedImportToken,
  TwoFactorFilterTab,
  TwoFactorSettings,
  TwoFactorTokenItem,
  TwoFactorTokenMeta,
  TwoFactorViewMode,
} from './types/two-factor.types';
import { groupUnprotectedLogins } from './utils/two-factor-coverage.utils';

export const TwoFactorView: React.FC = () => {
  const cachedTokens = twoFactorService.getCached();
  const cachedCredentials = passwordsService.getCached();

  const [tokens, setTokens] = useState<TwoFactorTokenItem[]>(
    () => cachedTokens ?? []
  );
  const [credentials, setCredentials] = useState<PasswordCredential[]>(
    () => cachedCredentials ?? []
  );
  const [metaMap, setMetaMap] = useState<Record<string, TwoFactorTokenMeta>>(
    () => twoFactorService.getAllMeta()
  );
  const [settings, setSettings] = useState<TwoFactorSettings>(
    () => twoFactorService.getSettings()
  );

  const [isLoading, setIsLoading] = useState<boolean>(() => !cachedTokens);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [clockSync, setClockSync] = useState<ClockSyncStatus>({
    state: 'checking',
    driftSeconds: 0,
  });

  const [filterTab, setFilterTab] = useState<TwoFactorFilterTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<TwoFactorViewMode>('grid');

  // Modals
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [initialLinkCredentialId, setInitialLinkCredentialId] = useState<string | null>(null);
  const [selectedToken, setSelectedToken] = useState<TwoFactorTokenItem | null>(null);
  const [removeTarget, setRemoveTarget] = useState<TwoFactorTokenItem | null>(null);
  const [linkModalToken, setLinkModalToken] = useState<TwoFactorTokenItem | null>(null);
  const [isCoverageModalOpen, setIsCoverageModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);

  // Toast
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 2400);
  }, []);

  useEffect(() => {
    const onSettingsSync = () => setSettings(twoFactorService.getSettings());
    window.addEventListener('onevault-twofactor-settings-updated', onSettingsSync);
    return () => {
      window.removeEventListener('onevault-twofactor-settings-updated', onSettingsSync);
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const loadAll = useCallback(async () => {
    if (!twoFactorService.getCached()?.length) {
      setIsLoading(true);
    }
    setLoadError(null);
    try {
      const [tokenList, credList] = await Promise.all([
        twoFactorService.list(),
        passwordsService.list().catch(() => passwordsService.getCached() ?? []),
      ]);
      setTokens(tokenList);
      setCredentials(credList);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Unable to load 2FA authenticators.'
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  const runClockCheck = useCallback(async () => {
    setClockSync((prev) => ({ ...prev, state: 'checking' }));
    const res = await twoFactorService.checkClockSync();
    setClockSync(res);
  }, []);

  useEffect(() => {
    void loadAll();
    void runClockCheck();
  }, [loadAll, runClockCheck]);

  // Live 1-second ticker so all TOTP codes and countdown rings stay synchronized
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const validTokenIds = useMemo(
    () => new Set(tokens.map((t) => t.id)),
    [tokens]
  );

  const linkedCredentialByTokenId = useMemo(() => {
    const map = new Map<string, PasswordCredential>();
    for (const cred of credentials) {
      if (cred.linkedTwoFactorId && validTokenIds.has(cred.linkedTwoFactorId)) {
        if (!map.has(cred.linkedTwoFactorId)) {
          map.set(cred.linkedTwoFactorId, cred);
        }
      }
    }
    return map;
  }, [credentials, validTokenIds]);

  const coverage = useMemo(
    () => groupUnprotectedLogins(credentials, validTokenIds),
    [credentials, validTokenIds]
  );

  const handleLinkCredential = useCallback(
    async (tokenId: string, credentialId: string | null) => {
      const updates: Array<Promise<unknown>> = [];
      const previouslyLinked = credentials.filter(
        (c) => c.linkedTwoFactorId === tokenId && c.id !== credentialId
      );

      for (const oldCred of previouslyLinked) {
        updates.push(passwordsService.update(oldCred.id, { linkedTwoFactorId: null }));
      }
      if (credentialId) {
        updates.push(passwordsService.update(credentialId, { linkedTwoFactorId: tokenId }));
      }

      setCredentials((prev) =>
        prev.map((c) => {
          if (c.linkedTwoFactorId === tokenId && c.id !== credentialId) {
            return { ...c, linkedTwoFactorId: null };
          }
          if (credentialId && c.id === credentialId) {
            return { ...c, linkedTwoFactorId: tokenId };
          }
          return c;
        })
      );

      await Promise.all(updates);
    },
    [credentials]
  );

  const handleCreateToken = async (
    payload: CreateTwoFactorPayload,
    options: {
      linkedCredentialId: string | null;
      note?: string;
    }
  ) => {
    const created = await twoFactorService.create(payload);
    setTokens((prev) => [created, ...prev]);

    if (options.note) {
      const nextMeta = twoFactorService.updateMeta(created.id, {
        note: options.note,
      });
      setMetaMap((prev) => ({ ...prev, [created.id]: nextMeta }));
    }

    if (options.linkedCredentialId) {
      await handleLinkCredential(created.id, options.linkedCredentialId);
    }

    setInitialLinkCredentialId(null);
    setIsCreateModalOpen(false);
    showToast(`Added ${created.issuer} authenticator`);
  };

  const handleDeleteToken = async (tokenId: string) => {
    const linked = credentials.filter((c) => c.linkedTwoFactorId === tokenId);
    if (linked.length > 0) {
      await Promise.all(
        linked.map((c) => passwordsService.update(c.id, { linkedTwoFactorId: null }))
      );
      setCredentials((prev) =>
        prev.map((c) =>
          c.linkedTwoFactorId === tokenId ? { ...c, linkedTwoFactorId: null } : c
        )
      );
    }

    await twoFactorService.remove(tokenId);
    setTokens((prev) => prev.filter((t) => t.id !== tokenId));
    setMetaMap((prev) => {
      const next = { ...prev };
      delete next[tokenId];
      return next;
    });
    setSelectedToken(null);
    setRemoveTarget(null);
    showToast('Authenticator removed');
  };

  const handleCopyCode = useCallback(
    (token: TwoFactorTokenItem, rawCode: string) => {
      navigator.clipboard.writeText(rawCode).catch(() => {});
      const lastUsedAt = twoFactorService.markUsed(token.id);
      setMetaMap((prev) => ({
        ...prev,
        [token.id]: { ...(prev[token.id] ?? {}), lastUsedAt },
      }));
      showToast(`Copied ${token.issuer || '2FA'} code`);
    },
    [showToast]
  );

  const handleCopyText = useCallback(
    (value: string, label: string) => {
      navigator.clipboard.writeText(value).catch(() => {});
      showToast(`Copied ${label}`);
    },
    [showToast]
  );

  const handleTogglePin = useCallback((tokenId: string) => {
    const pinned = twoFactorService.togglePin(tokenId);
    setMetaMap((prev) => ({
      ...prev,
      [tokenId]: { ...(prev[tokenId] ?? {}), pinned },
    }));
  }, []);

  const handleUpdateMeta = useCallback(
    (tokenId: string, patch: Partial<TwoFactorTokenMeta>) => {
      const nextMeta = twoFactorService.updateMeta(tokenId, patch);
      setMetaMap((prev) => ({ ...prev, [tokenId]: nextMeta }));
    },
    []
  );

  const handleToggleHideCodes = useCallback(() => {
    const next = twoFactorService.updateSettings({
      hideCodesUntilClicked: !settings.hideCodesUntilClicked,
    });
    setSettings(next);
  }, [settings.hideCodesUntilClicked]);

  const handleImportTokens = async (items: ParsedImportToken[]): Promise<number> => {
    let added = 0;
    const createdList: TwoFactorTokenItem[] = [];
    for (const item of items) {
      const created = await twoFactorService.create({
        issuer: item.issuer,
        label: item.label,
        secret: item.secret,
        algorithm: item.algorithm,
        digits: item.digits,
        period: item.period,
        otpauthUri: item.otpauthUri,
      });
      if (item.note) {
        const meta = twoFactorService.updateMeta(created.id, { note: item.note });
        setMetaMap((prev) => ({ ...prev, [created.id]: meta }));
      }
      createdList.push(created);
      added++;
    }
    if (createdList.length > 0) {
      setTokens((prev) => [...createdList.reverse(), ...prev]);
    }
    return added;
  };

  const openCreateModal = (presetCredentialId: string | null = null) => {
    setInitialLinkCredentialId(presetCredentialId);
    setIsCreateModalOpen(true);
  };

  const selectedEffective = selectedToken
    ? twoFactorService.resolveEffectiveToken(selectedToken, metaMap[selectedToken.id])
    : null;

  return (
    <section className="flex-1 flex flex-col gap-2.5">
      <TwoFactorHeader
        totalTokensCount={tokens.length}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        clockSync={clockSync}
        onRecheckClock={() => void runClockCheck()}
        hideCodesUntilClicked={settings.hideCodesUntilClicked}
        onToggleHideCodes={handleToggleHideCodes}
        onCreateClick={() => openCreateModal(null)}
        onImportClick={() => setIsImportModalOpen(true)}
        onExportClick={() => setIsExportModalOpen(true)}
      />

      <TwoFactorCoverageBar
        protectedCount={coverage.protectedCount}
        totalLogins={coverage.totalCount}
        onFindLoginsClick={() => setIsCoverageModalOpen(true)}
      />

      {loadError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-lg bg-surface border border-default px-3 py-2 text-xs font-medium text-danger"
        >
          <span className="inline-flex items-center gap-2 min-w-0">
            <WarningCircle size={15} weight="fill" className="shrink-0" />
            <span className="truncate">{loadError}</span>
          </span>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="shrink-0 rounded-md border border-default bg-elevated px-2.5 py-1 text-fg-secondary hover:text-fg-primary cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      <TwoFactorTokenGrid
        tokens={tokens}
        metaMap={metaMap}
        linkedCredentialByTokenId={linkedCredentialByTokenId}
        nowMs={nowMs}
        isLoading={isLoading}
        filterTab={filterTab}
        onFilterTabChange={setFilterTab}
        searchQuery={searchQuery}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        hideCodesUntilClicked={settings.hideCodesUntilClicked}
        onSelectToken={(item) => setSelectedToken(item)}
        onCopyCode={handleCopyCode}
        onTogglePin={handleTogglePin}
        onOpenLinkModal={(item) => setLinkModalToken(item)}
        onRequestRemove={(item) => setRemoveTarget(item)}
        onAddClick={() => openCreateModal(null)}
      />

      {/* Merged Add 2FA + Live Code Generator Modal */}
      <BaseModal
        isOpen={isCreateModalOpen}
        onClose={() => {
          setIsCreateModalOpen(false);
          setInitialLinkCredentialId(null);
        }}
        title="Add authenticator"
        subtitle="Drop a QR image, scan with camera, or enter a secret key."
        icon={<Plus size={15} weight="bold" />}
        iconTone="primary"
        maxWidthClass="max-w-sm"
        bodyClassName="p-3"
      >
        <CreateTwoFactorModalContent
          nowMs={nowMs}
          credentials={credentials}
          initialLinkCredentialId={initialLinkCredentialId}
          onCancel={() => {
            setIsCreateModalOpen(false);
            setInitialLinkCredentialId(null);
          }}
          onCreate={handleCreateToken}
          onUseOnceCopied={(rawCode, issuerLabel) => {
            navigator.clipboard.writeText(rawCode).catch(() => {});
            setIsCreateModalOpen(false);
            setInitialLinkCredentialId(null);
            showToast(`Copied ${issuerLabel} code`);
          }}
        />
      </BaseModal>

      {/* Authenticator Details Modal */}
      <BaseModal
        isOpen={Boolean(selectedToken)}
        onClose={() => setSelectedToken(null)}
        title={selectedEffective ? `${selectedEffective.issuer || 'Unknown'}` : 'Authenticator details'}
        subtitle={selectedEffective?.label}
        icon={
          selectedEffective ? (
            <TwoFactorIssuerIcon issuer={selectedEffective.issuer} size="sm" />
          ) : (
            <Key size={15} weight="duotone" />
          )
        }
        maxWidthClass="max-w-sm"
        bodyClassName="p-3"
      >
        {selectedToken && (
          <TwoFactorDetailsModalContent
            token={selectedToken}
            meta={metaMap[selectedToken.id] ?? {}}
            linkedCredential={linkedCredentialByTokenId.get(selectedToken.id)}
            credentials={credentials}
            nowMs={nowMs}
            onClose={() => setSelectedToken(null)}
            onTogglePin={handleTogglePin}
            onUpdateMeta={handleUpdateMeta}
            onLinkCredential={handleLinkCredential}
            onRequestRemove={(item) => setRemoveTarget(item)}
            onCopyFeedback={handleCopyText}
          />
        )}
      </BaseModal>

      {/* Remove Warning Modal */}
      <BaseModal
        isOpen={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        title="Remove authenticator"
        subtitle={
          removeTarget
            ? twoFactorService.resolveEffectiveToken(removeTarget, metaMap[removeTarget.id]).issuer
            : undefined
        }
        icon={<Trash size={15} weight="duotone" />}
        iconTone="error"
        maxWidthClass="max-w-sm"
        bodyClassName="p-3"
      >
        {removeTarget && (
          <RemoveTwoFactorModalContent
            issuer={
              twoFactorService.resolveEffectiveToken(removeTarget, metaMap[removeTarget.id]).issuer
            }
            onCancel={() => setRemoveTarget(null)}
            onConfirm={() => handleDeleteToken(removeTarget.id)}
          />
        )}
      </BaseModal>

      {/* Link Login Modal */}
      <BaseModal
        isOpen={Boolean(linkModalToken)}
        onClose={() => setLinkModalToken(null)}
        title="Link login"
        subtitle={
          linkModalToken
            ? `Connect ${twoFactorService.resolveEffectiveToken(linkModalToken, metaMap[linkModalToken.id]).issuer} to a vault login`
            : undefined
        }
        icon={<LinkSimple size={15} weight="bold" />}
        maxWidthClass="max-w-sm"
        bodyClassName="p-3"
      >
        {linkModalToken && (
          <LinkLoginModalContent
            token={linkModalToken}
            meta={metaMap[linkModalToken.id] ?? {}}
            credentials={credentials}
            currentLinkedId={linkedCredentialByTokenId.get(linkModalToken.id)?.id ?? null}
            onLink={(credId) => handleLinkCredential(linkModalToken.id, credId)}
            onClose={() => setLinkModalToken(null)}
          />
        )}
      </BaseModal>

      {/* Find Logins to Protect Modal */}
      <BaseModal
        isOpen={isCoverageModalOpen}
        onClose={() => setIsCoverageModalOpen(false)}
        title="Find logins to protect"
        subtitle="Services in your vault that support 2FA, sorted by login count"
        icon={<ShieldCheck size={15} weight="duotone" />}
        iconTone="primary"
        maxWidthClass="max-w-md"
        bodyClassName="p-3"
      >
        <CoverageModalContent
          supportedGroups={coverage.supported}
          otherGroups={coverage.other}
          protectedCount={coverage.protectedCount}
          totalCount={coverage.totalCount}
          onAddForCredential={(cred) => {
            setIsCoverageModalOpen(false);
            openCreateModal(cred.id);
          }}
          onClose={() => setIsCoverageModalOpen(false)}
        />
      </BaseModal>

      {/* Import Authenticators Modal */}
      <BaseModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        title="Import authenticators"
        subtitle="Google Authenticator, Aegis, 2FAS, or otpauth:// links"
        icon={<UploadSimple size={15} weight="duotone" />}
        maxWidthClass="max-w-sm"
        bodyClassName="p-3"
      >
        <ImportTwoFactorModalContent
          existingTokens={tokens}
          onImportTokens={handleImportTokens}
          onClose={() => setIsImportModalOpen(false)}
        />
      </BaseModal>

      {/* Export Authenticators Modal */}
      <BaseModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        title="Export authenticators"
        subtitle="Back up your 2FA secrets to a file"
        icon={<DownloadSimple size={15} weight="duotone" />}
        maxWidthClass="max-w-sm"
        bodyClassName="p-3"
      >
        <ExportTwoFactorModalContent
          tokens={tokens}
          metaMap={metaMap}
          onClose={() => setIsExportModalOpen(false)}
        />
      </BaseModal>

      {toastMessage && (
        <ClipboardToast
          message={toastMessage}
          remainingSeconds={null}
          onDismiss={() => setToastMessage(null)}
        />
      )}
    </section>
  );
};
