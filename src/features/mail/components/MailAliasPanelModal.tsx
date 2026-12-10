import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowSquareOut,
  CalendarBlank,
  CaretDown,
  CaretRight,
  Check,
  CircleNotch,
  Copy,
  EnvelopeSimple,
  Gear,
  Globe,
  Info,
  Key,
  NotePencil,
  Plus,
  SquaresFour,
  Trash,
  Warning,
  X,
} from '@phosphor-icons/react';
import { CustomSelect, type SelectOption } from '../../../shared/components/forms';
import { BaseModal } from '../../../shared/components/modals';
import type { PortalSectionId } from '../../../shared/layouts/portal-layout';
import { domainsService } from '../../domains/services/domains.service';
import type { DomainRecordItem } from '../../domains/types/domains.types';
import type { PasswordCredential } from '../../passwords/types/passwords.types';
import type { MailActivityItem } from '../types/mail-inbox.types';
import {
  isVaultDestination,
  NO_FORWARD,
  type ForwardTarget,
  type MailAccountItem,
  type MailAliasControl,
  type MailDomain,
  type UpdateMailPayload,
} from '../types/mail.types';
import {
  findLinkedCredentials,
  formatExactMailTimestamp,
  formatRelativeMailTime,
  getAliasLifecycleStatus,
  getDomainAccent,
  groupMailActivities,
} from '../utils/mail-intelligence.utils';
import {
  resolveAliasServices,
  type CustomServiceDef,
  type UserServiceRule,
} from '../utils/mail-service-rules.utils';
import { AutoGrowNoteInput } from './AutoGrowNoteInput';
import { ServiceTagChipWithPopover } from './ServiceTagChipWithPopover';

interface MailAliasPanelModalProps {
  account: MailAccountItem | null;
  allDomains: MailDomain[];
  activityItems: MailActivityItem[];
  forwardTargets: ForwardTarget[];
  control?: MailAliasControl;
  credentials: PasswordCredential[];
  serviceRules: UserServiceRule[];
  customServices: CustomServiceDef[];
  onClose: () => void;
  onUpdateAccount: (id: string, payload: UpdateMailPayload) => Promise<void>;
  onMoveToFolder: (account: MailAccountItem, targetDomain: string) => Promise<void>;
  onUpdateControl: (accountId: string, patch: Partial<MailAliasControl>) => void;
  onSaveServiceRule: (rule: UserServiceRule) => void;
  onCreateCustomService: (def: CustomServiceDef) => void;
  onDeleteAccount: (account: MailAccountItem) => Promise<void>;
  onOpenMessage: (account: MailAccountItem, messageId: string) => void;
  onMarkRead: (ids: string[]) => void;
  onCopyAddress: (email: string) => void;
  onNavigate?: (section: PortalSectionId) => void;
}

type PanelTab = 'details' | 'mail';

const EXPIRY_OPTIONS: SelectOption[] = [
  { value: 'never', label: 'Never expires' },
  { value: '24h', label: '24 hours' },
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
];

export const MailAliasPanelModal: React.FC<MailAliasPanelModalProps> = ({
  account,
  allDomains,
  activityItems,
  forwardTargets,
  control,
  credentials,
  serviceRules,
  customServices,
  onClose,
  onUpdateAccount,
  onMoveToFolder,
  onUpdateControl,
  onSaveServiceRule,
  onCreateCustomService,
  onDeleteAccount,
  onOpenMessage,
  onMarkRead,
  onNavigate,
}) => {
  const [tab, setTab] = useState<PanelTab>('details');
  const [copiedCodeKey, setCopiedCodeKey] = useState<string | null>(null);

  const [forwardTo, setForwardTo] = useState(NO_FORWARD);
  const [folderDomain, setFolderDomain] = useState('');
  const [note, setNote] = useState('');
  const [blockedInput, setBlockedInput] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [zoneDnsRecords, setZoneDnsRecords] = useState<DomainRecordItem[]>([]);
  const [loadingDnsRecords, setLoadingDnsRecords] = useState(false);

  useEffect(() => {
    if (!account) return;
    setTab('details');
    const isVault = isVaultDestination(account.forwardTo);
    setForwardTo(isVault ? NO_FORWARD : account.forwardTo);
    setFolderDomain(account.domain);
    setNote(account.note || '');
    setShowAdvanced(false);
    setConfirmDelete(false);
    setIsDeleting(false);
  }, [account]);

  useEffect(() => {
    if (!confirmDelete || !account) return;
    let cancelled = false;
    const domainLower = account.domain.toLowerCase();
    const parts = domainLower.split('.');
    const rootDomain = parts.length > 2 ? parts.slice(-2).join('.') : domainLower;

    setLoadingDnsRecords(true);
    domainsService
      .listRecords(rootDomain, false)
      .then((records) => {
        if (cancelled) return;
        const relevant = records.filter((r) => {
          const rName = r.name.toLowerCase();
          const rType = r.type.toUpperCase();
          const isMailTxt =
            rType === 'TXT' &&
            /v=(spf1|dmarc1|dkim1)/i.test(r.content);
          const matchesHost =
            rName === domainLower ||
            rName === rootDomain ||
            rName.endsWith(`.${domainLower}`);
          return matchesHost && (rType === 'MX' || isMailTxt);
        });
        setZoneDnsRecords(relevant);
      })
      .catch(() => {
        if (!cancelled) setZoneDnsRecords([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingDnsRecords(false);
      });

    return () => {
      cancelled = true;
    };
  }, [confirmDelete, account]);

  const aliasActivities = useMemo(() => {
    if (!account) return [];
    return activityItems.filter(
      (i) =>
        i.mailAccountId === account.id ||
        i.recipientEmail.toLowerCase() === account.email.toLowerCase()
    );
  }, [account, activityItems]);

  const groupedActivities = useMemo(
    () => groupMailActivities(aliasActivities).slice(0, 5),
    [aliasActivities]
  );

  const linkedCreds = useMemo(
    () => (account ? findLinkedCredentials(account, credentials) : []),
    [account, credentials]
  );

  const forwardOptions = useMemo<SelectOption[]>(() => {
    const options: SelectOption[] = [
      { value: NO_FORWARD, label: 'Vault' },
      ...forwardTargets.map((t) => ({ value: t.email, label: t.email })),
    ];
    if (
      account &&
      !isVaultDestination(account.forwardTo) &&
      !options.some((o) => o.value === account.forwardTo)
    ) {
      options.push({ value: account.forwardTo, label: account.forwardTo });
    }
    return options;
  }, [forwardTargets, account]);

  const domainOptions = useMemo<SelectOption[]>(() => {
    const names = allDomains.map((d) => d.name.toLowerCase());
    const roots = names
      .filter((n) => !names.some((o) => o !== n && n.endsWith(`.${o}`)))
      .sort();

    const ordered: string[] = [];
    for (const r of roots) {
      ordered.push(r);
      const subs = names.filter((n) => n !== r && n.endsWith(`.${r}`)).sort();
      ordered.push(...subs);
    }
    for (const n of names) {
      if (!ordered.includes(n)) ordered.push(n);
    }

    return ordered.map((name) => {
      const optAccent = getDomainAccent(name);
      return {
        value: name,
        label: name,
        icon: <span className={`w-2 h-2 rounded-full ${optAccent.dot}`} />,
        badge: optAccent.isSubdomain ? 'Subdomain' : 'Root',
      };
    });
  }, [allDomains]);

  if (!account) return null;

  const accent = getDomainAccent(account.domain);
  const status = getAliasLifecycleStatus(
    aliasActivities.length,
    aliasActivities[0]?.receivedAt,
    control
  );

  const resolvedServices = resolveAliasServices(
    account,
    aliasActivities,
    linkedCreds,
    serviceRules,
    customServices
  );

  const effectiveForwardTo = forwardTo || NO_FORWARD;

  const isFolderChanged =
    folderDomain.toLowerCase() !== account.domain.toLowerCase();
  const isDirty =
    effectiveForwardTo !== (account.forwardTo || NO_FORWARD) ||
    note.trim() !== (account.note || '').trim() ||
    isFolderChanged;

  const expiryValue = control?.expiresAt ? control.expiresAt : 'never';
  const statusLabel = status.charAt(0).toUpperCase() + status.slice(1);
  const latestReceivedAt = aliasActivities[0]?.receivedAt;
  const latestMailLabel = latestReceivedAt
    ? `Last received ${formatExactMailTimestamp(latestReceivedAt)}`
    : 'No mail yet';

  const handleSave = async () => {
    setIsSaving(true);
    try {
      if (isFolderChanged) {
        await onMoveToFolder(account, folderDomain);
      } else {
        await onUpdateAccount(account.id, {
          forwardTo: effectiveForwardTo,
          note,
        });
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddBlockedSender = () => {
    const clean = blockedInput.trim().toLowerCase();
    if (!clean) return;
    const existing = control?.blockedSenders ?? [];
    if (!existing.includes(clean)) {
      onUpdateControl(account.id, { blockedSenders: [...existing, clean] });
    }
    setBlockedInput('');
  };

  const handleExpiryChange = (val: string) => {
    if (val === 'never') {
      onUpdateControl(account.id, { expiresAt: null });
      return;
    }
    const ms =
      val === '24h'
        ? 86400 * 1000
        : val === '7d'
          ? 7 * 86400 * 1000
          : 30 * 86400 * 1000;
    onUpdateControl(account.id, {
      expiresAt: new Date(Date.now() + ms).toISOString(),
    });
  };

  const statusPillClass =
    status === 'active'
      ? 'bg-primary/15 text-primary border-primary/25'
      : status === 'paused'
        ? 'bg-tertiary/15 text-tertiary border-tertiary/25'
        : 'bg-surface-container text-fg-secondary border-default';

  const statusDotClass =
    status === 'active'
      ? 'bg-primary'
      : status === 'paused'
        ? 'bg-tertiary'
        : 'bg-fg-muted';

  return (
    <>
    <BaseModal
      isOpen={Boolean(account)}
      onClose={onClose}
      title={
        <span>
          <span className="text-fg-primary">{account.localPart}</span>
          <span className={accent.text}>@{account.domain}</span>
        </span>
      }
      subtitle={
        <div className="flex items-center gap-1.5 flex-wrap">
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 font-sans text-[10px] font-semibold leading-none ${statusPillClass}`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${statusDotClass}`} />
            <span>{statusLabel}</span>
          </span>
          <span className="text-fg-muted">·</span>
          <span>{latestMailLabel}</span>
        </div>
      }
      icon={
        <div className="relative flex items-center justify-center">
          <EnvelopeSimple size={15} weight="bold" />
          <span
            className={`absolute -top-2 -right-2 w-2 h-2 rounded-full ring-2 ring-[var(--modal-header-bg)] ${accent.dot}`}
          />
        </div>
      }
      iconClassName={accent.pill}
      maxWidthClass="max-w-lg"
      bodyClassName="p-3"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 w-full">
          <div>
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-error/40 bg-error-container/40 hover:bg-error-container px-2.5 py-1.5 text-xs font-semibold text-error cursor-pointer"
            >
              <Trash size={13} />
              <span>Delete</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-default bg-surface-container hover:bg-surface-high px-3 py-1.5 text-xs font-semibold text-fg-secondary cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!isDirty || isSaving}
              onClick={() => void handleSave()}
              className="rounded-md bg-primary hover:bg-primary-container text-on-primary px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {isSaving ? 'Saving...' : 'Save changes'}
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-2.5">
        {/* Tab Bar */}
        <div className="flex items-center">
          <div
            role="tablist"
            className="inline-flex items-center gap-0.5 rounded-md bg-surface-container border border-default p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'details'}
              onClick={() => setTab('details')}
              className={`px-2.5 py-1 rounded-sm text-xs font-semibold cursor-pointer transition-colors ${
                tab === 'details'
                  ? 'bg-fg-primary text-canvas'
                  : 'text-fg-secondary hover:text-fg-primary'
              }`}
            >
              Details
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'mail'}
              onClick={() => setTab('mail')}
              className={`px-2.5 py-1 rounded-sm text-xs font-semibold cursor-pointer transition-colors ${
                tab === 'mail'
                  ? 'bg-fg-primary text-canvas'
                  : 'text-fg-secondary hover:text-fg-primary'
              }`}
            >
              Mail ({groupedActivities.length})
            </button>
          </div>
        </div>

        {/* DETAILS TAB */}
        {tab === 'details' && (
          <div className="space-y-2.5">
            {/* Row 1: Domain + Mail Delivery */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <div className="min-h-[20px] flex items-center gap-1.5">
                  <Globe size={12} className="text-fg-muted shrink-0" />
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-fg-muted">
                    Domain
                  </span>
                  <span
                    title="Domain or subdomain folder for this alias"
                    className="inline-flex items-center text-fg-muted/80"
                  >
                    <Info size={11} />
                  </span>
                </div>
                <CustomSelect
                  value={folderDomain}
                  onChange={setFolderDomain}
                  options={domainOptions}
                  compact
                />
              </div>

              <div className="space-y-1">
                <div className="min-h-[20px] flex items-center gap-1.5">
                  <EnvelopeSimple size={12} className="text-fg-muted shrink-0" />
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-fg-muted">
                    Mail delivery
                  </span>
                </div>

                <CustomSelect
                  value={forwardTo}
                  onChange={setForwardTo}
                  options={forwardOptions}
                  placeholder="Vault"
                  compact
                />
              </div>
            </div>

            {/* Row 2: Full-Width Services Strip */}
            <div className="space-y-1">
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-fg-muted">
                <SquaresFour size={12} className="text-fg-muted shrink-0" />
                <span>Services</span>
              </span>
              <div className="min-h-[34px] rounded-md border border-default bg-surface-container px-2.5 py-1 flex items-center gap-1.5 flex-wrap">
                <ServiceTagChipWithPopover
                  tag={
                    resolvedServices.primary ?? {
                      name: 'Unlabeled',
                      state: 'unknown',
                      source: 'fallback_domain',
                    }
                  }
                  extraCount={resolvedServices.extras.length}
                  matchTarget={{ type: 'account', value: account.email }}
                  customServices={customServices}
                  onSaveRule={onSaveServiceRule}
                  onCreateCustomService={onCreateCustomService}
                />
                {resolvedServices.extras.map((ex) => (
                  <span
                    key={ex.name}
                    className="rounded border border-subtle bg-surface-container px-1.5 py-0.5 font-mono text-[10px] text-fg-secondary"
                  >
                    +{ex.name}
                  </span>
                ))}
              </div>
            </div>

            {/* Auto-growing Note */}
            <AutoGrowNoteInput
              label="Note"
              icon={<NotePencil size={13} />}
              value={note}
              onChange={setNote}
              compact
            />

            {/* Creation Date */}
            <div className="h-[34px] flex items-center justify-between gap-2 rounded-md border border-default bg-surface-container px-2.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-fg-secondary shrink-0">
                <CalendarBlank size={13} className="text-fg-muted" />
                <span>Created</span>
              </span>
              <span className="font-mono text-xs text-fg-primary">
                {formatExactMailTimestamp(account.createdAt)}
              </span>
            </div>

            {/* Compact Linked Passwords Row */}
            {linkedCreds.length > 0 && (
              <div className="flex items-center justify-between gap-2 rounded-md border border-default bg-surface-container px-3 py-2">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-fg-muted shrink-0">
                  Used by
                </span>
                <div className="flex flex-wrap items-center justify-end gap-1.5">
                  {linkedCreds.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        onClose();
                        onNavigate?.('passwords');
                      }}
                      className="inline-flex items-center gap-1 rounded border border-default bg-surface-low hover:bg-surface-container px-2 py-0.5 text-xs font-semibold text-fg-primary cursor-pointer"
                    >
                      <Key size={11} className="text-primary" />
                      <span>{c.siteName}</span>
                      <ArrowSquareOut size={10} className="text-fg-muted" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Collapsible Advanced */}
            <div className="pt-1 border-t border-subtle">
              <button
                type="button"
                onClick={() => setShowAdvanced((s) => !s)}
                className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-fg-secondary hover:text-fg-primary cursor-pointer"
              >
                {showAdvanced ? <CaretDown size={11} /> : <CaretRight size={11} />}
                <Gear size={12} className="text-fg-muted" />
                <span>Advanced (Blocked senders &amp; Expiry)</span>
              </button>

              {showAdvanced && (
                <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-[1.6fr_1fr] gap-2.5">
                  <div className="space-y-1.5">
                    <label className="block font-sans text-xs font-semibold text-fg-primary">
                      Blocked senders
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={blockedInput}
                        onChange={(e) => setBlockedInput(e.target.value)}
                        placeholder="sender@domain.com"
                        className="flex-1 min-w-0 h-[34px] rounded-md border border-default bg-surface-container px-2.5 text-xs text-fg-primary placeholder:text-fg-placeholder focus:border-focus focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleAddBlockedSender}
                        className="inline-flex items-center gap-1 h-[34px] rounded-md border border-default bg-surface-container hover:bg-surface-high px-2.5 text-xs font-semibold text-fg-primary cursor-pointer shrink-0"
                      >
                        <Plus size={11} weight="bold" />
                        <span>Block</span>
                      </button>
                    </div>
                    {(control?.blockedSenders ?? []).length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {control?.blockedSenders.map((s) => (
                          <span
                            key={s}
                            className="inline-flex items-center gap-1 rounded border border-default bg-surface-container px-2 py-0.5 font-mono text-[10px] text-fg-secondary"
                          >
                            <span>{s}</span>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateControl(account.id, {
                                  blockedSenders: (control?.blockedSenders ?? []).filter(
                                    (x) => x !== s
                                  ),
                                })
                              }
                              className="cursor-pointer"
                            >
                              <X size={10} weight="bold" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label className="block font-sans text-xs font-semibold text-fg-primary">
                      Temporary expiry
                    </label>
                    <CustomSelect
                      value={expiryValue.startsWith('20') ? '7d' : expiryValue}
                      onChange={handleExpiryChange}
                      options={EXPIRY_OPTIONS}
                      compact
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* MAIL TAB (last 5 messages) */}
        {tab === 'mail' && (
          <div className="space-y-2">
            {groupedActivities.length === 0 ? (
              <div className="rounded-md border border-default bg-surface-container p-6 text-center text-xs text-fg-muted">
                No mail received on this alias yet.
              </div>
            ) : (
              <div className="divide-y divide-subtle rounded-md border border-default bg-surface-container max-h-64 overflow-y-auto overscroll-contain">
                {groupedActivities.map((grp) => {
                  const item = grp.primary;
                  return (
                    <div
                      key={grp.key}
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        if (grp.hasUnread) onMarkRead(grp.allIds);
                        if (isVaultDestination(item.forwardTo)) {
                          onOpenMessage(account, item.id);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          if (grp.hasUnread) onMarkRead(grp.allIds);
                        }
                      }}
                      className="px-3 py-2 flex items-center justify-between gap-2 hover:bg-surface-container/60 cursor-pointer"
                    >
                      <div className="min-w-0 flex-1 flex items-center gap-2">
                        <span className="font-sans text-xs font-semibold text-fg-primary truncate max-w-[120px] shrink-0">
                          {item.senderName || item.sender}
                        </span>
                        <span className="text-xs text-fg-secondary truncate min-w-0">
                          {item.subject || '(No subject)'}
                        </span>
                        {grp.duplicateCount > 1 && (
                          <span className="font-mono text-[10px] font-semibold text-fg-primary shrink-0">
                            ×{grp.duplicateCount}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {grp.classification.otpCode && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void navigator.clipboard?.writeText(
                                grp.classification.otpCode!
                              );
                              setCopiedCodeKey(grp.key);
                              window.setTimeout(() => setCopiedCodeKey(null), 1500);
                            }}
                            className="inline-flex items-center gap-1 rounded border border-secondary/40 bg-on-secondary/50 px-2 py-0.5 font-mono text-[10px] font-semibold text-secondary cursor-pointer"
                          >
                            {copiedCodeKey === grp.key ? (
                              <Check size={10} weight="bold" />
                            ) : (
                              <Copy size={10} />
                            )}
                            <span>Copy {grp.classification.otpCode}</span>
                          </button>
                        )}
                        <span
                          className="font-mono text-[10px] text-fg-muted"
                          title={formatExactMailTimestamp(item.receivedAt)}
                        >
                          {formatRelativeMailTime(item.receivedAt)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </BaseModal>

    {/* Delete Alias Warning Modal */}
    <BaseModal
      isOpen={confirmDelete}
      onClose={() => {
        if (!isDeleting) setConfirmDelete(false);
      }}
      title="Delete Email Alias"
      subtitle={
        <span>
          <span className="text-fg-primary">{account.localPart}</span>
          <span className={accent.text}>@{account.domain}</span>
        </span>
      }
      icon={<Trash size={15} weight="duotone" />}
      iconTone="error"
      maxWidthClass="max-w-md"
      bodyClassName="p-4 space-y-3"
      footer={
        <div className="flex items-center justify-end gap-2 w-full">
          <button
            type="button"
            disabled={isDeleting}
            onClick={() => setConfirmDelete(false)}
            className="rounded-md border border-default bg-surface-container hover:bg-surface-high px-3 py-1.5 text-xs font-semibold text-fg-secondary cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isDeleting}
            onClick={async () => {
              setIsDeleting(true);
              try {
                await onDeleteAccount(account);
                setConfirmDelete(false);
              } finally {
                setIsDeleting(false);
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-md bg-error hover:bg-error/90 text-on-error px-3.5 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            {isDeleting ? (
              <CircleNotch size={13} className="animate-spin" />
            ) : (
              <Trash size={13} weight="bold" />
            )}
            <span>{isDeleting ? 'Deleting...' : 'Delete Alias'}</span>
          </button>
        </div>
      }
    >
      <div className="flex items-start gap-2.5 rounded-lg bg-error-container/20 border border-error/30 p-3 text-xs text-error leading-relaxed">
        <Warning size={16} weight="fill" className="shrink-0 mt-0.5" />
        <span>
          Deleting this alias will permanently remove its Cloudflare Email Routing rule and stop all incoming mail to this address.
        </span>
      </div>

      <div className="rounded-lg bg-surface-lowest border border-default p-3 space-y-2.5 text-xs">
        <span className="font-mono font-semibold text-fg-muted block text-[10px] uppercase tracking-wider">
          Affected Resources
        </span>

        <div className="space-y-2 text-fg-secondary">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <strong className="text-fg-primary font-medium block">
                Email Routing Rule
              </strong>
              <span className="font-mono text-[11px] text-fg-muted truncate block">
                {account.email} → {isVaultDestination(account.forwardTo) ? 'Vault Inbox' : account.forwardTo}
              </span>
            </div>
            <span className="text-[10px] font-medium text-error shrink-0">
              Will be deleted
            </span>
          </div>

          {(aliasActivities.length > 0 || linkedCreds.length > 0) && (
            <div className="flex items-start justify-between gap-2 pt-1.5 border-t border-subtle">
              <div className="min-w-0">
                <strong className="text-fg-primary font-medium block">
                  Vault Activity &amp; Linked Passwords
                </strong>
                <span className="text-[11px] text-fg-muted block">
                  {aliasActivities.length} mail {aliasActivities.length === 1 ? 'message' : 'messages'}
                  {linkedCreds.length > 0
                    ? ` · Used by ${linkedCreds.map((c) => c.siteName).join(', ')}`
                    : ''}
                </span>
              </div>
              <span className="text-[10px] font-medium text-tertiary shrink-0">
                Unlinked
              </span>
            </div>
          )}

          <div className="pt-1.5 border-t border-subtle space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-fg-primary font-medium">
                <Globe size={13} weight="duotone" className="text-primary shrink-0" />
                <span>Detected Zone DNS Records (@{account.domain})</span>
              </span>
              <span className="text-[10px] text-fg-muted shrink-0">
                Zone DNS · Kept
              </span>
            </div>

            {loadingDnsRecords ? (
              <div className="flex items-center gap-1.5 text-[11px] text-fg-muted">
                <CircleNotch size={11} className="animate-spin" />
                <span>Checking DNS records...</span>
              </div>
            ) : zoneDnsRecords.length === 0 ? (
              <p className="text-[11px] text-fg-muted">
                No MX or mail TXT DNS records detected for this domain.
              </p>
            ) : (
              <div className="max-h-28 overflow-y-auto overscroll-contain space-y-1 rounded-md bg-surface-low border border-subtle p-2">
                {zoneDnsRecords.map((rec) => (
                  <div
                    key={rec.id}
                    className="flex items-center justify-between gap-2 font-mono text-[11px]"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="rounded-sm border border-default bg-surface-container px-1 py-0.5 text-[10px] font-medium text-fg-primary shrink-0">
                        {rec.type}
                      </span>
                      <span className="text-fg-secondary truncate">{rec.name}</span>
                    </div>
                    <span className="text-[10px] text-fg-muted truncate max-w-[140px] shrink-0">
                      {rec.content}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </BaseModal>
    </>
  );
};
