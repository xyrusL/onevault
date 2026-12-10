import React, { useMemo } from 'react';
import { HardDrives, ShieldCheck } from '@phosphor-icons/react';
import type { DomainRecordItem } from '../../types/domains.types';
import { classifyMailPurpose, type MailPurposeSection } from '../../utils/mail-health.utils';
import { RecordGroupRow, type RecordGroup } from '../records/RecordGroupRow';

interface MailPurposeViewProps {
  records: DomainRecordItem[];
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

const SECTION_META: Array<{
  key: MailPurposeSection;
  title: string;
  subtitle: string;
}> = [
  {
    key: 'receiving',
    title: 'Receiving (MX)',
    subtitle: 'Mail servers that accept incoming email for a hostname',
  },
  {
    key: 'sending',
    title: 'Sending and policy (SPF, DKIM, DMARC)',
    subtitle: 'Authentication and policy records',
  },
];

function groupRecordsByNameAndType(records: DomainRecordItem[]): RecordGroup[] {
  const map = new Map<string, DomainRecordItem[]>();
  for (const r of records) {
    const key = `${r.domainName.toLowerCase()}::${r.name.toLowerCase()}::${r.type.toUpperCase()}`;
    const list = map.get(key) || [];
    list.push(r);
    map.set(key, list);
  }
  return Array.from(map.entries()).map(([key, list]) => ({
    key,
    name: list[0].name,
    subdomain: list[0].subdomain,
    domainName: list[0].domainName,
    type: list[0].type,
    records: list,
    allLocked: list.every((r) => Boolean(r.locked)),
  }));
}

export const MailPurposeView: React.FC<MailPurposeViewProps> = ({
  records,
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
  const sections = useMemo(() => {
    const buckets: Record<MailPurposeSection, DomainRecordItem[]> = {
      receiving: [],
      sending: [],
    };
    for (const r of records) {
      buckets[classifyMailPurpose(r)].push(r);
    }
    return SECTION_META.map((meta) => {
      const list = buckets[meta.key];
      const hostCount = new Set(list.map((r) => r.name.toLowerCase())).size;
      return {
        ...meta,
        records: list,
        hostCount,
        groups: groupRecordsByNameAndType(list),
      };
    }).filter((s) => s.records.length > 0);
  }, [records]);

  if (sections.length === 0) {
    return null;
  }

  return (
    <div className="divide-y divide-[var(--dom-border)]">
      {sections.map((section) => (
        <div key={section.key}>
          <div className="flex flex-wrap items-center justify-between gap-2 bg-[var(--dom-panel)] px-4 py-2.5 border-b border-[var(--dom-border-subtle)]">
            <div className="flex items-center gap-2">
              {section.key === 'receiving' ? (
                <HardDrives
                  size={15}
                  weight="duotone"
                  style={{ color: 'var(--dom-status-good)' }}
                />
              ) : (
                <ShieldCheck
                  size={15}
                  weight="duotone"
                  style={{ color: 'var(--dom-accent)' }}
                />
              )}
              <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-[var(--dom-text-primary)]">
                {section.title}
              </h3>
              <span className="rounded-sm bg-[var(--dom-control)] px-2 py-0.5 font-mono text-[11px] tabular-nums text-[var(--dom-text-primary)]">
                {section.hostCount} host{section.hostCount === 1 ? '' : 's'},{' '}
                {section.records.length} record{section.records.length === 1 ? '' : 's'}
              </span>
            </div>
            <span className="hidden md:inline text-[11px] text-[var(--dom-text-secondary)]">
              {section.subtitle}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <tbody>
                {section.groups.map((group) => (
                  <RecordGroupRow
                    key={group.key}
                    group={group}
                    selectedIds={selectedIds}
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
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
};
