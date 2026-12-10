import React, { useState } from 'react';
import { CaretDown, CaretRight, Eye, EyeSlash } from '@phosphor-icons/react';
import type { DomainRecordItem } from '../../types/domains.types';
import { ManagedBadge, RecordTypeBadge } from '../shared/HudPrimitives';
import { RecordRow } from './RecordRow';

export interface RecordGroup {
  key: string;
  name: string;
  subdomain: string;
  domainName: string;
  type: string;
  records: DomainRecordItem[];
  allLocked: boolean;
}

interface RecordGroupRowProps {
  group: RecordGroup;
  selectedIds: Set<string>;
  hasAnySelection: boolean;
  onToggleSelect: (recordId: string) => void;
  onOpenModal: (record: DomainRecordItem) => void;
  onToggleProxy: (record: DomainRecordItem) => void;
  onDuplicate: (record: DomainRecordItem) => void;
  onDelete: (record: DomainRecordItem) => void;
  onCopyValue: (value: string) => void;
  onFocusRow?: (record: DomainRecordItem) => void;
}

export const RecordGroupRow: React.FC<RecordGroupRowProps> = ({
  group,
  selectedIds,
  hasAnySelection,
  onToggleSelect,
  onOpenModal,
  onToggleProxy,
  onDuplicate,
  onDelete,
  onCopyValue,
  onFocusRow,
}) => {
  const [expanded, setExpanded] = useState(false);

  const sortedRecords = [...group.records].sort(
    (a, b) => (a.priority ?? 999) - (b.priority ?? 999)
  );

  if (sortedRecords.length === 1) {
    const single = sortedRecords[0];
    return (
      <RecordRow
        record={single}
        isSelected={selectedIds.has(single.id)}
        hasAnySelection={hasAnySelection}
        onToggleSelect={onToggleSelect}
        onOpenModal={onOpenModal}
        onToggleProxy={onToggleProxy}
        onDuplicate={onDuplicate}
        onDelete={onDelete}
        onCopyValue={onCopyValue}
        onFocusRow={onFocusRow}
      />
    );
  }

  const isApex =
    group.subdomain === '@' ||
    group.name.toLowerCase() === group.domainName.toLowerCase();
  const unitLabel = group.type.toUpperCase() === 'MX' ? 'servers' : 'records';

  return (
    <>
      <tr
        data-record-row
        onClick={() => setExpanded((prev) => !prev)}
        className="h-11 border-b border-[var(--dom-border-subtle)] border-l-2 border-l-transparent hover:bg-[var(--dom-hover)] hover:border-l-[var(--dom-accent)] transition-colors duration-120 cursor-pointer"
      >
        <td className="w-9 pl-3 pr-1 py-2 align-middle">
          <button
            type="button"
            aria-expanded={expanded}
            aria-label={`${expanded ? 'Collapse' : 'Expand'} ${group.type} group for ${group.name}`}
            onClick={(e) => {
              e.stopPropagation();
              setExpanded((prev) => !prev);
            }}
            className="p-0.5 rounded-sm text-[var(--dom-text-secondary)] hover:text-[var(--dom-text-primary)] cursor-pointer"
          >
            {expanded ? <CaretDown size={13} weight="bold" /> : <CaretRight size={13} weight="bold" />}
          </button>
        </td>

        <td className="px-3 py-2 align-middle w-20">
          <RecordTypeBadge type={group.type} />
        </td>

        <td className="px-3 py-2 align-middle max-w-[240px]">
          <div className="flex items-center gap-1.5 min-w-0">
            {isApex ? (
              <>
                <span className="font-mono text-xs font-medium text-[var(--dom-text-primary)] truncate">
                  {group.domainName}
                </span>
                <span className="rounded-sm bg-[var(--dom-control)] px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[var(--dom-text-secondary)] shrink-0">
                  Root
                </span>
              </>
            ) : (
              <span className="font-mono text-xs truncate">
                <strong className="font-semibold text-[var(--dom-text-primary)]">
                  {group.subdomain}
                </strong>
                <span className="text-[var(--dom-text-secondary)]">.{group.domainName}</span>
              </span>
            )}
          </div>
        </td>

        <td className="px-3 py-2 align-middle" colSpan={3}>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-[var(--dom-text-primary)]">
              {group.type}, {sortedRecords.length} {unitLabel}
            </span>
          </div>
        </td>

        <td className="px-3 py-2 align-middle text-right w-36">
          <div className="inline-flex items-center justify-end gap-1.5">
            {group.allLocked && <ManagedBadge reason="Managed by Cloudflare. Read only." />}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setExpanded((prev) => !prev);
              }}
              aria-label={expanded ? 'Hide records' : 'Show records'}
              title={expanded ? 'Hide records' : 'Show records'}
              className="p-1.5 rounded-sm text-[var(--dom-text-secondary)] hover:text-[var(--dom-text-primary)] hover:bg-[var(--dom-control-hover)] transition-colors duration-120 cursor-pointer"
            >
              {expanded ? <EyeSlash size={14} weight="regular" /> : <Eye size={14} weight="regular" />}
            </button>
          </div>
        </td>
      </tr>

      {expanded &&
        sortedRecords.map((rec) => (
          <RecordRow
            key={rec.id}
            record={rec}
            isChildRow
            isSelected={selectedIds.has(rec.id)}
            hasAnySelection={hasAnySelection}
            onToggleSelect={onToggleSelect}
            onOpenModal={onOpenModal}
            onToggleProxy={onToggleProxy}
            onDuplicate={onDuplicate}
            onDelete={onDelete}
            onCopyValue={onCopyValue}
            onFocusRow={onFocusRow}
          />
        ))}
    </>
  );
};
