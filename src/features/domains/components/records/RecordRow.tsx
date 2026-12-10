import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  DotsThree,
  Eye,
  PencilSimple,
  Trash,
} from '@phosphor-icons/react';
import type { DomainRecordItem } from '../../types/domains.types';
import {
  formatTtl,
  isCloudflareProxyPlaceholder,
  ManagedBadge,
  RecordTypeBadge,
} from '../shared/HudPrimitives';

interface RecordRowProps {
  record: DomainRecordItem;
  isChildRow?: boolean;
  isSelected: boolean;
  hasAnySelection: boolean;
  onToggleSelect: (recordId: string) => void;
  onOpenModal: (record: DomainRecordItem) => void;
  onToggleProxy: (record: DomainRecordItem) => void;
  onDuplicate: (record: DomainRecordItem) => void;
  onDelete: (record: DomainRecordItem) => void;
  onCopyValue: (value: string) => void;
  onFocusRow?: (record: DomainRecordItem) => void;
}

export const RecordRow: React.FC<RecordRowProps> = ({
  record,
  isChildRow = false,
  isSelected,
  hasAnySelection,
  onToggleSelect,
  onOpenModal,
  onToggleProxy,
  onDuplicate,
  onDelete,
  onCopyValue,
  onFocusRow,
}) => {
  const [copied, setCopied] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [menuOpen]);

  const isApex =
    record.subdomain === '@' ||
    record.name.toLowerCase() === record.domainName.toLowerCase();
  const isLocked = Boolean(record.locked);
  const isPlaceholder = isCloudflareProxyPlaceholder(record);
  const displayValue = isPlaceholder ? 'Hidden by Cloudflare proxy' : record.content;
  const isCname = record.type.toUpperCase() === 'CNAME';
  const isMx = record.type.toUpperCase() === 'MX';
  const canProxy = ['A', 'AAAA', 'CNAME'].includes(record.type.toUpperCase());

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    onCopyValue(record.content);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  return (
    <tr
      data-record-row
      tabIndex={0}
      onFocus={() => onFocusRow?.(record)}
      onMouseEnter={() => onFocusRow?.(record)}
      onClick={() => onOpenModal(record)}
      className={`group h-11 border-b border-[var(--dom-border-subtle)] border-l-2 transition-colors duration-120 cursor-pointer outline-hidden ${
        isSelected
          ? 'bg-[var(--dom-hover)] border-l-[var(--dom-accent)]'
          : isChildRow
            ? 'bg-[var(--dom-panel)] border-l-transparent hover:bg-[var(--dom-hover)] hover:border-l-[var(--dom-accent)] focus:border-l-[var(--dom-accent)]'
            : 'border-l-transparent hover:bg-[var(--dom-hover)] hover:border-l-[var(--dom-accent)] focus:border-l-[var(--dom-accent)]'
      }`}
    >
      {/* Checkbox (consistent on both editable and managed rows) */}
      <td
        className="w-9 pl-3 pr-1 py-2 align-middle"
        onClick={(e) => e.stopPropagation()}
      >
        <span
          className={`inline-flex items-center justify-center transition-opacity ${
            isSelected || hasAnySelection
              ? 'opacity-100'
              : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
          }`}
        >
          <input
            type="checkbox"
            checked={isSelected}
            disabled={isLocked}
            title={isLocked ? 'Managed by Cloudflare. Read only.' : undefined}
            onChange={() => onToggleSelect(record.id)}
            aria-label={`Select ${record.name} ${record.type}`}
            className="h-3.5 w-3.5 rounded-sm border-[var(--dom-border)] bg-[var(--dom-control)] accent-[var(--dom-accent)] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          />
        </span>
      </td>

      {/* Type (Cloudflare column 1) */}
      <td className={`py-2 align-middle w-20 ${isChildRow ? 'pl-5 pr-2' : 'px-3'}`}>
        <div className="flex items-center">
          {isChildRow && (
            <span
              aria-hidden="true"
              className="inline-block w-2 h-2.5 -mt-1 mr-1.5 border-l border-b border-[var(--dom-border)] rounded-bl-[2px] shrink-0"
            />
          )}
          <RecordTypeBadge type={record.type} />
        </div>
      </td>

      {/* Name (Cloudflare column 2) */}
      <td className="px-3 py-2 align-middle max-w-[240px]">
        <div className={`flex items-center gap-1.5 min-w-0 ${isChildRow ? 'pl-4' : ''}`}>
          {isApex ? (
            <>
              <span className="font-mono text-xs font-medium text-[var(--dom-text-primary)] truncate">
                {record.domainName}
              </span>
              <span className="rounded-sm bg-[var(--dom-control)] px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[var(--dom-text-secondary)] shrink-0">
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
        </div>
      </td>

      {/* Content (Cloudflare column 3) */}
      <td className="px-3 py-2 align-middle max-w-[340px]">
        <div className="flex items-center gap-1.5 min-w-0">
          {isMx && record.priority !== undefined && (
            <span className="rounded-sm bg-[var(--dom-control)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--dom-text-primary)] shrink-0 tabular-nums">
              P{record.priority}
            </span>
          )}
          {isCname && (
            <ArrowRight size={12} weight="bold" className="text-[var(--dom-text-secondary)] shrink-0" />
          )}
          <span
            title={record.content}
            className={`font-mono text-xs truncate ${
              isPlaceholder
                ? 'text-[var(--dom-text-secondary)] italic'
                : 'text-[var(--dom-text-primary)]'
            }`}
          >
            {displayValue}
          </span>
          {!isPlaceholder && (
            <button
              type="button"
              onClick={handleCopy}
              aria-label={`Copy content for ${record.name}`}
              title="Copy content"
              className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded-sm text-[var(--dom-text-secondary)] hover:text-[var(--dom-text-primary)] hover:bg-[var(--dom-control-hover)] transition-opacity cursor-pointer shrink-0"
            >
              {copied ? (
                <Check size={12} weight="bold" style={{ color: 'var(--dom-status-good)' }} />
              ) : (
                <Copy size={12} />
              )}
            </button>
          )}
        </div>
      </td>

      {/* Proxy status (Cloudflare column 4) */}
      <td
        className="px-3 py-2 align-middle w-32"
        onClick={(e) => {
          if (canProxy && !isLocked) {
            e.stopPropagation();
          }
        }}
      >
        {canProxy && !isLocked ? (
          <button
            type="button"
            onClick={() => onToggleProxy(record)}
            title={
              record.proxied
                ? 'Traffic goes through Cloudflare. Your origin IP is hidden.'
                : 'Traffic goes directly to the target.'
            }
            className="inline-flex items-center gap-1.5 rounded-sm px-1.5 py-0.5 -ml-1.5 text-xs text-[var(--dom-text-primary)] hover:bg-[var(--dom-control-hover)] transition-colors duration-120 whitespace-nowrap cursor-pointer"
          >
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full shrink-0"
              style={{
                backgroundColor: record.proxied
                  ? 'var(--dom-proxied)'
                  : 'var(--dom-dns-only)',
              }}
            />
            <span>{record.proxied ? 'Proxied' : 'DNS only'}</span>
          </button>
        ) : (
          <span
            title={
              record.proxied
                ? 'Traffic goes through Cloudflare. Your origin IP is hidden.'
                : 'Traffic goes directly to the target.'
            }
            className="inline-flex items-center gap-1.5 text-xs text-[var(--dom-text-secondary)] whitespace-nowrap"
          >
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full shrink-0"
              style={{
                backgroundColor: record.proxied
                  ? 'var(--dom-proxied)'
                  : 'var(--dom-dns-only)',
              }}
            />
            <span>{record.proxied ? 'Proxied' : 'DNS only'}</span>
          </span>
        )}
      </td>

      {/* TTL (Cloudflare column 5) */}
      <td className="px-3 py-2 align-middle w-20 font-mono text-xs text-[var(--dom-text-secondary)] whitespace-nowrap">
        {formatTtl(record.ttl)}
      </td>

      {/* Actions (Cloudflare column 6) */}
      <td
        className="px-3 py-2 align-middle text-right w-36"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="inline-flex items-center justify-end gap-1.5 relative" ref={menuRef}>
          {isLocked && <ManagedBadge reason={record.lockReason} />}

          <button
            type="button"
            onClick={() => onOpenModal(record)}
            aria-label={isLocked ? `View ${record.name}` : `Edit ${record.name}`}
            title={isLocked ? 'View' : 'Edit'}
            className="p-1.5 rounded-sm text-[var(--dom-text-secondary)] hover:text-[var(--dom-text-primary)] hover:bg-[var(--dom-control-hover)] transition-colors duration-120 cursor-pointer"
          >
            {isLocked ? <Eye size={14} weight="regular" /> : <PencilSimple size={14} weight="regular" />}
          </button>

          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label={`More actions for ${record.name}`}
            aria-expanded={menuOpen}
            className="p-1.5 rounded-sm text-[var(--dom-text-secondary)] hover:text-[var(--dom-text-primary)] hover:bg-[var(--dom-control-hover)] transition-colors duration-120 cursor-pointer"
          >
            <DotsThree size={15} weight="bold" />
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 top-8 z-30 w-36 rounded-sm border border-[var(--dom-border)] bg-[var(--dom-panel)] py-1 text-left"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onCopyValue(record.content);
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-[var(--dom-text-primary)] hover:bg-[var(--dom-control-hover)] cursor-pointer"
              >
                <Copy size={13} />
                <span>Copy value</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onDuplicate(record);
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-[var(--dom-text-primary)] hover:bg-[var(--dom-control-hover)] cursor-pointer"
              >
                <PencilSimple size={13} />
                <span>Duplicate</span>
              </button>
              {!isLocked && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onDelete(record);
                  }}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-[var(--dom-status-missing)] hover:bg-[var(--dom-status-missing)] hover:text-[var(--dom-text-primary)] transition-colors duration-120 cursor-pointer"
                >
                  <Trash size={13} />
                  <span>Delete</span>
                </button>
              )}
            </div>
          )}
        </div>
      </td>
    </tr>
  );
};
