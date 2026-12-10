import React, { useEffect, useMemo, useState } from 'react';
import { CircleNotch, Globe, Trash, Warning } from '@phosphor-icons/react';
import { BaseModal } from '../../../../shared/components/modals';
import type { DomainRecordItem } from '../../types/domains.types';

interface AffectedDnsRecord {
  record: DomainRecordItem;
  reason: string;
}

const isMailTxtRecord = (r: DomainRecordItem): boolean => {
  if (r.type.toUpperCase() !== 'TXT') return false;
  const c = r.content.toLowerCase();
  return c.includes('v=spf1') || c.includes('v=dmarc1') || c.includes('v=dkim1');
};

/** Detects DNS records in the same zone that share a hostname, reference, or mail dependency with the target record. */
function detectAffectedDnsRecords(
  target: DomainRecordItem,
  allRecords: DomainRecordItem[]
): AffectedDnsRecord[] {
  const targetName = target.name.toLowerCase();
  const targetType = target.type.toUpperCase();
  const targetIsMail = targetType === 'MX' || isMailTxtRecord(target);
  const seen = new Set<string>();
  const results: AffectedDnsRecord[] = [];

  for (const r of allRecords) {
    if (r.id === target.id) continue;
    if (r.domainName.toLowerCase() !== target.domainName.toLowerCase()) continue;

    const rName = r.name.toLowerCase();
    const rContent = r.content.toLowerCase().replace(/\.$/, '');
    const rType = r.type.toUpperCase();

    let reason: string | null = null;
    if (rContent === targetName || (rType === 'SRV' && rContent.endsWith(` ${targetName}`))) {
      reason = 'Points to target';
    } else if (rName === targetName) {
      reason = 'Same hostname';
    } else if (targetIsMail && (rType === 'MX' || isMailTxtRecord(r))) {
      reason = 'Related mail DNS';
    }

    if (reason && !seen.has(r.id)) {
      seen.add(r.id);
      results.push({ record: r, reason });
    }
  }

  return results;
}

interface DeleteRecordModalProps {
  isOpen: boolean;
  record: DomainRecordItem | null;
  allDomainRecords: DomainRecordItem[];
  onClose: () => void;
  onConfirm: (record: DomainRecordItem) => Promise<void>;
}

export const DeleteRecordModal: React.FC<DeleteRecordModalProps> = ({
  isOpen,
  record,
  allDomainRecords,
  onClose,
  onConfirm,
}) => {
  const [confirmName, setConfirmName] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setConfirmName('');
      setError(null);
      setIsDeleting(false);
    }
  }, [isOpen, record]);

  const affectedRecords = useMemo(
    () => (record ? detectAffectedDnsRecords(record, allDomainRecords) : []),
    [record, allDomainRecords]
  );

  if (!record) return null;

  const isMx = record.type.toUpperCase() === 'MX';
  const isApex = record.subdomain === '@' || record.name.toLowerCase() === record.domainName.toLowerCase();
  const mxCount = allDomainRecords.filter(
    (r) => r.domainName.toLowerCase() === record.domainName.toLowerCase() && r.type.toUpperCase() === 'MX'
  ).length;
  const requiresTypedConfirmation = isMx && (isApex || mxCount <= 1);
  const canConfirm = !requiresTypedConfirmation || confirmName.trim().toLowerCase() === record.name.toLowerCase();

  const handleDelete = async () => {
    if (!canConfirm || isDeleting) return;
    setIsDeleting(true);
    setError(null);
    try {
      await onConfirm(record);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete record.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={onClose}
      title="Delete DNS record"
      subtitle={record.domainName}
      icon={<Trash size={15} />}
      iconTone="error"
      maxWidthClass="max-w-md"
      bodyClassName="p-4 space-y-3"
      footer={
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-sm border border-default bg-surface-container px-3 py-1.5 text-xs font-medium text-fg-secondary hover:text-fg-primary hover:bg-surface-high cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!canConfirm || isDeleting}
            onClick={() => void handleDelete()}
            className="inline-flex items-center gap-1.5 rounded-sm border border-error/60 bg-error px-3.5 py-1.5 text-xs font-semibold text-on-error hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            {isDeleting && <CircleNotch size={13} className="animate-spin" />}
            <span>Delete</span>
          </button>
        </div>
      }
    >
      <div className="rounded-sm border border-default bg-surface-lowest p-3 space-y-1">
        <div className="flex items-center gap-2">
          <span className="rounded-sm border border-default bg-surface-container px-1.5 py-0.5 font-mono text-[10px] font-medium text-fg-primary">
            {record.type}
          </span>
          <span className="font-mono text-xs font-semibold text-fg-primary truncate">
            {record.name}
          </span>
        </div>
        <div className="font-mono text-xs text-fg-secondary truncate">
          {record.type === 'MX' && record.priority !== undefined ? `P${record.priority} · ` : ''}
          {record.content}
        </div>
      </div>

      {affectedRecords.length > 0 && (
        <div className="rounded-sm border border-warning/40 bg-warning-container/20 p-3 space-y-2">
          <div className="flex items-start gap-2 text-xs text-warning font-medium">
            <Globe size={15} weight="duotone" className="mt-0.5 shrink-0" />
            <span>
              Detected DNS records that may be affected ({affectedRecords.length}):
            </span>
          </div>
          <div className="max-h-36 overflow-y-auto overscroll-contain space-y-1.5 rounded-sm border border-subtle bg-surface-lowest p-2">
            {affectedRecords.map(({ record: rel, reason }) => (
              <div
                key={rel.id}
                className="flex items-center justify-between gap-2 text-[11px] font-mono"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="rounded-sm border border-default bg-surface-container px-1.5 py-0.5 text-[10px] font-medium text-fg-primary shrink-0">
                    {rel.type}
                  </span>
                  <span className="text-fg-primary truncate">{rel.name}</span>
                </div>
                <span className="text-[10px] text-fg-muted shrink-0">{reason}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {requiresTypedConfirmation && (
        <div className="rounded-sm border border-error/50 bg-error-container/30 p-3 space-y-2">
          <div className="flex items-start gap-2 text-xs text-error font-medium">
            <Warning size={15} className="mt-0.5 shrink-0" />
            <span>
              Deleting this may stop mail delivery. Type{' '}
              <strong className="font-mono">{record.name}</strong> to confirm.
            </span>
          </div>
          <input
            type="text"
            value={confirmName}
            onChange={(e) => setConfirmName(e.target.value)}
            placeholder={record.name}
            className="w-full rounded-sm border border-error/40 bg-surface-lowest px-2.5 py-1.5 font-mono text-xs text-fg-primary focus:border-focus outline-hidden"
          />
        </div>
      )}

      {error && (
        <p role="alert" className="text-xs text-error">
          {error}
        </p>
      )}
    </BaseModal>
  );
};
