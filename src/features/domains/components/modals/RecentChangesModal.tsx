import React, { useState } from 'react';
import { ArrowUUpLeft, CircleNotch, ClockCounterClockwise } from '@phosphor-icons/react';
import { BaseModal } from '../../../../shared/components/modals';
import type { DnsAuditEntry } from '../../types/domains.types';
import { formatRelativeTime } from '../shared/HudPrimitives';

interface RecentChangesModalProps {
  isOpen: boolean;
  entries: DnsAuditEntry[];
  onClose: () => void;
  onUndoMostRecent: (entry: DnsAuditEntry) => Promise<void>;
}

export const RecentChangesModal: React.FC<RecentChangesModalProps> = ({
  isOpen,
  entries,
  onClose,
  onUndoMostRecent,
}) => {
  const [isUndoing, setIsUndoing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleUndo = async (entry: DnsAuditEntry) => {
    setIsUndoing(true);
    setError(null);
    try {
      await onUndoMostRecent(entry);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to undo change.');
    } finally {
      setIsUndoing(false);
    }
  };

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={onClose}
      title="Recent changes"
      subtitle="Last 10 DNS record changes"
      icon={<ClockCounterClockwise size={15} />}
      maxWidthClass="max-w-lg"
      bodyClassName="p-4 space-y-2.5"
      footer={
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-sm border border-default bg-surface-container px-3 py-1.5 text-xs font-semibold text-fg-primary hover:bg-surface-high cursor-pointer"
          >
            Close
          </button>
        </div>
      }
    >
      {error && (
        <div className="rounded-sm border border-error/50 bg-error-container/30 px-3 py-2 text-xs text-error">
          {error}
        </div>
      )}

      {entries.length === 0 ? (
        <div className="py-8 text-center text-xs text-fg-muted">
          No DNS changes recorded yet.
        </div>
      ) : (
        <div className="divide-y divide-subtle rounded-sm border border-default bg-surface-lowest">
          {entries.map((entry, idx) => {
            const beforeVal = entry.before?.content ?? '—';
            const afterVal = entry.after?.content ?? '—';
            return (
              <div key={entry.id} className="px-3 py-2.5 flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="rounded-sm border border-default bg-surface-container px-1.5 py-0.2 font-mono text-[10px] uppercase text-fg-primary">
                      {entry.action}
                    </span>
                    <span className="rounded-sm border border-default bg-surface-container px-1.5 py-0.2 font-mono text-[10px] text-fg-secondary">
                      {entry.recordType}
                    </span>
                    <span className="font-mono text-xs font-medium text-fg-primary truncate">
                      {entry.recordName}
                    </span>
                  </div>
                  <div className="font-mono text-[11px] text-fg-muted truncate">
                    {beforeVal} → {afterVal}
                  </div>
                  <div className="font-mono text-[10px] text-fg-muted">
                    {formatRelativeTime(entry.createdAt).replace('Updated ', '')} · {entry.actor}
                  </div>
                </div>

                {idx === 0 && (
                  <button
                    type="button"
                    disabled={isUndoing}
                    onClick={() => void handleUndo(entry)}
                    className="inline-flex items-center gap-1 rounded-sm border border-default bg-surface-container px-2 py-1 text-xs font-medium text-fg-primary hover:border-focus cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    {isUndoing ? (
                      <CircleNotch size={12} className="animate-spin" />
                    ) : (
                      <ArrowUUpLeft size={12} />
                    )}
                    <span>Undo</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </BaseModal>
  );
};
