import React, { useState } from 'react';
import { CheckCircle, Trash } from '@phosphor-icons/react';
import { ResetVaultModal } from '../modals/ResetVaultModal';

interface DangerZoneSectionProps {
  totalRecords?: number;
  onVaultReset: () => void;
}

export const DangerZoneSection: React.FC<DangerZoneSectionProps> = ({
  totalRecords,
  onVaultReset,
}) => {
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const [resetMessage, setResetMessage] = useState<string | null>(null);

  return (
    <div className="space-y-1.5 flex flex-col">
      <div>
        <h2 className="font-display text-[11px] font-semibold uppercase tracking-wider text-error">
          Danger zone
        </h2>
      </div>

      {resetMessage && (
        <div
          aria-live="polite"
          className="flex items-center gap-2 rounded-md bg-on-primary/40 border border-primary/30 px-3 py-1.5 text-xs text-primary"
        >
          <CheckCircle size={14} weight="fill" className="shrink-0" />
          <span>{resetMessage}</span>
        </div>
      )}

      <div className="rounded-lg bg-surface-low border border-error/35 divide-y divide-subtle">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2.5">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-fg-primary">
              Reset or delete vault data
            </div>
            <div className="text-[11px] text-fg-secondary mt-0.5">
              Permanently remove all vault records or clear a specific collection
              {typeof totalRecords === 'number'
                ? ` (currently ${totalRecords} records in D1)`
                : ''}
              . Your administrator login stays intact.
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsResetModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-error/40 bg-error-container/60 hover:bg-error hover:text-on-error text-[11px] font-semibold text-on-error-container transition-colors cursor-pointer self-start sm:self-center shrink-0"
          >
            <Trash size={12} weight="bold" />
            <span>Reset vault…</span>
          </button>
        </div>
      </div>

      <ResetVaultModal
        isOpen={isResetModalOpen}
        onClose={() => setIsResetModalOpen(false)}
        onResetComplete={(deletedCount) => {
          setResetMessage(`Deleted ${deletedCount} record${deletedCount === 1 ? '' : 's'} from storage.`);
          onVaultReset();
          setTimeout(() => setResetMessage(null), 6000);
        }}
      />
    </div>
  );
};
