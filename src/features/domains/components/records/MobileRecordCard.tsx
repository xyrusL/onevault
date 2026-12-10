import React from 'react';
import { ArrowRight, Copy, Eye, PencilSimple, Trash } from '@phosphor-icons/react';
import type { DomainRecordItem } from '../../types/domains.types';
import {
  formatTtl,
  isCloudflareProxyPlaceholder,
  ManagedBadge,
  RecordTypeBadge,
} from '../shared/HudPrimitives';

interface MobileRecordCardProps {
  record: DomainRecordItem;
  onOpenModal: (record: DomainRecordItem) => void;
  onDelete: (record: DomainRecordItem) => void;
  onCopyValue: (value: string) => void;
}

export const MobileRecordCard: React.FC<MobileRecordCardProps> = ({
  record,
  onOpenModal,
  onDelete,
  onCopyValue,
}) => {
  const isLocked = Boolean(record.locked);
  const isApex =
    record.subdomain === '@' ||
    record.name.toLowerCase() === record.domainName.toLowerCase();
  const isPlaceholder = isCloudflareProxyPlaceholder(record);
  const displayValue = isPlaceholder ? 'Hidden by Cloudflare proxy' : record.content;

  return (
    <div
      onClick={() => onOpenModal(record)}
      className="px-3 py-2.5 flex items-start justify-between gap-2 hover:bg-[var(--dom-hover)] transition-colors duration-120 cursor-pointer"
    >
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-center gap-1.5 flex-wrap">
          <RecordTypeBadge type={record.type} />
          {isApex ? (
            <>
              <span className="font-mono text-xs font-medium text-[var(--dom-text-primary)] truncate">
                {record.domainName}
              </span>
              <span className="rounded-sm bg-[var(--dom-control)] px-1 py-0.2 font-mono text-[10px] text-[var(--dom-text-secondary)]">
                Root
              </span>
            </>
          ) : (
            <span className="font-mono text-xs truncate">
              <strong className="font-semibold text-[var(--dom-text-primary)]">
                {record.subdomain}
              </strong>
              <span className="text-[var(--dom-text-secondary)]">.{record.domainName}</span>
            </span>
          )}
          {isLocked && <ManagedBadge reason={record.lockReason} />}
        </div>

        <div className="flex items-center gap-1.5 font-mono text-xs text-[var(--dom-text-primary)] truncate">
          {record.type === 'MX' && record.priority !== undefined && (
            <span className="rounded-sm bg-[var(--dom-control)] px-1 text-[10px] font-semibold shrink-0">
              P{record.priority}
            </span>
          )}
          {record.type === 'CNAME' && (
            <ArrowRight size={11} className="shrink-0 text-[var(--dom-text-secondary)]" />
          )}
          <span
            className={`truncate ${
              isPlaceholder ? 'italic text-[var(--dom-text-secondary)]' : ''
            }`}
          >
            {displayValue}
          </span>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-[var(--dom-text-secondary)] font-mono">
          <span>{record.proxied ? 'Proxied' : 'DNS only'}</span>
          <span>·</span>
          <span>TTL {formatTtl(record.ttl)}</span>
        </div>
      </div>

      <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
        {!isPlaceholder && (
          <button
            type="button"
            onClick={() => onCopyValue(record.content)}
            aria-label={`Copy value for ${record.name}`}
            className="p-1.5 rounded-sm text-[var(--dom-text-secondary)] hover:text-[var(--dom-text-primary)] cursor-pointer"
          >
            <Copy size={14} />
          </button>
        )}
        <button
          type="button"
          onClick={() => onOpenModal(record)}
          aria-label={isLocked ? `View ${record.name}` : `Edit ${record.name}`}
          className="p-1.5 rounded-sm text-[var(--dom-text-secondary)] hover:text-[var(--dom-text-primary)] cursor-pointer"
        >
          {isLocked ? <Eye size={14} /> : <PencilSimple size={14} />}
        </button>
        {!isLocked && (
          <button
            type="button"
            onClick={() => onDelete(record)}
            aria-label={`Delete ${record.name}`}
            className="p-1.5 rounded-sm text-[var(--dom-text-secondary)] hover:text-[var(--dom-status-missing)] cursor-pointer"
          >
            <Trash size={14} />
          </button>
        )}
      </div>
    </div>
  );
};
