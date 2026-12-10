import React, { useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  Key,
  NoteBlank,
  Pause,
  Play,
} from '@phosphor-icons/react';
import type { PasswordCredential } from '../../passwords/types/passwords.types';
import {
  isVaultDestination,
  type MailAccountItem,
  type MailAliasControl,
} from '../types/mail.types';
import type { AccountServiceDetectionSummary } from '../types/mail-service-detector.types';
import {
  formatExactMailTimestamp,
  formatRelativeMailTime,
  getAliasLifecycleStatus,
  getDomainAccent,
} from '../utils/mail-intelligence.utils';
import {
  resolveAliasServices,
  type CustomServiceDef,
  type UserServiceRule,
} from '../utils/mail-service-rules.utils';
import { ServiceTagChipWithPopover } from './ServiceTagChipWithPopover';

interface MailAccountRowProps {
  account: MailAccountItem;
  detection?: AccountServiceDetectionSummary;
  control?: MailAliasControl;
  linkedCredentials: PasswordCredential[];
  serviceRules: UserServiceRule[];
  customServices: CustomServiceDef[];
  showFolderColumn?: boolean;
  selectionMode?: boolean;
  isSelected: boolean;
  isBulkSelected: boolean;
  onToggleBulk: (id: string) => void;
  onSelectAccount: (account: MailAccountItem) => void;
  onTogglePause: (accountId: string, paused: boolean) => void;
  onCopyAddress: (email: string) => void;
  onSaveServiceRule: (rule: UserServiceRule) => void;
  onCreateCustomService: (def: CustomServiceDef) => void;
}

export const MailAccountRow: React.FC<MailAccountRowProps> = ({
  account,
  detection,
  control,
  linkedCredentials,
  serviceRules,
  customServices,
  showFolderColumn = true,
  selectionMode = false,
  isSelected,
  isBulkSelected,
  onToggleBulk,
  onSelectAccount,
  onTogglePause,
  onCopyAddress,
  onSaveServiceRule,
  onCreateCustomService,
}) => {
  const [copied, setCopied] = useState(false);

  const accent = getDomainAccent(account.domain);
  const activityItems = detection?.activityItems ?? [];
  const lastActivityIso = activityItems[0]?.receivedAt;
  const status = getAliasLifecycleStatus(
    activityItems.length,
    lastActivityIso,
    control
  );

  const resolvedServices = resolveAliasServices(
    account,
    activityItems,
    linkedCredentials,
    serviceRules,
    customServices
  );

  const isVault = isVaultDestination(account.forwardTo);

  const parts = account.domain.split('.');
  const folderShort = parts.length > 2 ? parts[0] : account.domain;

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    onCopyAddress(account.email);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const gridColsClass = selectionMode
    ? showFolderColumn
      ? 'grid-cols-[24px_minmax(0,1fr)_auto_auto] md:grid-cols-[24px_minmax(260px,1.5fr)_130px_96px_92px_92px]'
      : 'grid-cols-[24px_minmax(0,1fr)_auto_auto] md:grid-cols-[24px_minmax(260px,1.5fr)_96px_92px_92px]'
    : showFolderColumn
      ? 'grid-cols-[minmax(0,1fr)_auto_auto] md:grid-cols-[minmax(260px,1.5fr)_130px_96px_92px_92px]'
      : 'grid-cols-[minmax(0,1fr)_auto_auto] md:grid-cols-[minmax(260px,1.5fr)_96px_92px_92px]';

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onSelectAccount(account)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelectAccount(account);
        }
      }}
      className={`group grid ${gridColsClass} items-center gap-2.5 px-3 h-11 border-l-2 ${accent.border} transition-colors cursor-pointer ${
        isSelected ? 'bg-surface-container' : 'hover:bg-surface-container/60'
      }`}
    >
      {selectionMode && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="flex items-center justify-center"
        >
          <button
            type="button"
            role="checkbox"
            aria-checked={isBulkSelected}
            aria-label={`Select ${account.email}`}
            onClick={() => onToggleBulk(account.id)}
            className={`w-4 h-4 rounded-[4px] border flex items-center justify-center transition-colors cursor-pointer ${
              isBulkSelected
                ? 'border-primary bg-primary text-on-primary'
                : 'border-default bg-surface-lowest hover:border-strong'
            }`}
          >
            {isBulkSelected && <Check size={10} weight="bold" />}
          </button>
        </div>
      )}

      {/* Single-Line Address + 4-State Service Chip + Note Tooltip + Custom Forward */}
      <div className="flex items-center gap-2 min-w-0">
        <span className="font-mono text-xs truncate">
          <strong className="font-semibold text-fg-primary">{account.localPart}</strong>
          <span className={`font-medium ${accent.text}`}>@{account.domain}</span>
        </span>

        {resolvedServices.primary && (
          <div className="hidden sm:inline-flex shrink-0">
            <ServiceTagChipWithPopover
              tag={resolvedServices.primary}
              extraCount={resolvedServices.extras.length}
              matchTarget={{ type: 'account', value: account.email }}
              customServices={customServices}
              onSaveRule={onSaveServiceRule}
              onCreateCustomService={onCreateCustomService}
            />
          </div>
        )}

        {account.note && (
          <span
            title={account.note}
            className="hidden sm:inline-flex items-center text-fg-muted hover:text-fg-primary shrink-0"
          >
            <NoteBlank size={12} weight="duotone" />
          </span>
        )}

        {isVault && (
          <span
            title="Stored in Vault Inbox"
            className="hidden sm:inline-flex items-center rounded bg-surface-lowest border border-default px-1.5 py-0.5 font-mono text-[10px] text-fg-secondary shrink-0"
          >
            Vault Inbox
          </span>
        )}

        {linkedCredentials.length > 0 && (
          <span
            title={`Used by ${linkedCredentials.map((c) => c.siteName).join(', ')}`}
            className="hidden lg:inline-flex items-center gap-1 rounded bg-on-primary/40 border border-primary/30 px-1.5 py-0.5 font-mono text-[10px] text-primary shrink-0"
          >
            <Key size={9} weight="bold" />
            <span>{linkedCredentials[0].siteName}</span>
          </span>
        )}
      </div>

      {/* Folder */}
      {showFolderColumn && (
        <div className="hidden md:flex items-center min-w-0">
          <span
            title={accent.isSubdomain ? `Subdomain · ${account.domain}` : `Root domain · ${account.domain}`}
            className={`inline-flex items-center gap-1.5 rounded-sm border px-1.5 py-0.5 font-mono text-[10px] font-medium truncate max-w-full ${accent.pill}`}
          >
            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${accent.dot}`} />
            <span className="truncate">{folderShort}</span>
          </span>
        </div>
      )}

      {/* Last Mail */}
      <div
        className="hidden md:block font-mono text-[11px] text-fg-muted tabular-nums truncate"
        title={lastActivityIso ? formatExactMailTimestamp(lastActivityIso) : 'No mail received yet'}
      >
        {formatRelativeMailTime(lastActivityIso)}
      </div>

      {/* Status Dot */}
      <div className="flex items-center justify-end md:justify-start gap-1.5 font-mono text-[11px]">
        <span
          className={`w-2 h-2 rounded-full shrink-0 ${
            status === 'paused'
              ? 'bg-fg-muted'
              : status === 'dormant'
                ? 'bg-tertiary'
                : 'bg-primary'
          }`}
        />
        <span
          className={`capitalize ${
            status === 'paused'
              ? 'text-fg-muted'
              : status === 'dormant'
                ? 'text-tertiary'
                : 'text-fg-secondary'
          }`}
        >
          {status}
        </span>
      </div>

      {/* Actions: Subtle by default, full contrast on hover/focus */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex items-center justify-end gap-0.5 opacity-100 md:opacity-45 md:group-hover:opacity-100 md:focus-within:opacity-100 transition-opacity"
      >
        <button
          type="button"
          onClick={handleCopy}
          title="Copy address"
          aria-label={`Copy ${account.email}`}
          className="p-1 rounded text-fg-muted hover:text-fg-primary hover:bg-surface-high cursor-pointer"
        >
          {copied ? (
            <Check size={13} weight="bold" className="text-primary" />
          ) : (
            <Copy size={13} />
          )}
        </button>
        <button
          type="button"
          onClick={() => onTogglePause(account.id, !control?.paused)}
          title={control?.paused ? 'Resume forwarding' : 'Pause forwarding'}
          aria-label={control?.paused ? 'Resume forwarding' : 'Pause forwarding'}
          className="p-1 rounded text-fg-muted hover:text-fg-primary hover:bg-surface-high cursor-pointer"
        >
          {control?.paused ? <Play size={13} /> : <Pause size={13} />}
        </button>
        <button
          type="button"
          onClick={() => onSelectAccount(account)}
          title="Open alias details"
          aria-label={`Open ${account.email}`}
          className="p-1 rounded text-fg-muted hover:text-fg-primary hover:bg-surface-high cursor-pointer"
        >
          <Eye size={13} />
        </button>
      </div>
    </div>
  );
};
