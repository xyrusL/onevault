import React, { useState } from 'react';
import { CheckCircle, Clock, UserCircle, WarningCircle } from '@phosphor-icons/react';
import { authService } from '../../../auth';
import type { AdminAccount } from '../../types/settings.types';
import { ChangeEmailModal } from '../modals/ChangeEmailModal';
import { ChangePasswordModal } from '../modals/ChangePasswordModal';

interface AccountSectionProps {
  account: AdminAccount | null;
  isLoading: boolean;
  totalRecords: number;
  onAccountUpdated: () => void;
}

function formatDateLabel(iso?: string | null): string {
  if (!iso) return 'Unknown';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Unknown';
  return d.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export const AccountSection: React.FC<AccountSectionProps> = ({
  account,
  isLoading,
  totalRecords,
  onAccountUpdated,
}) => {
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const displayEmail = account?.email || authService.getSession()?.email || '';

  return (
    <div className="space-y-1.5 flex flex-col">
      <div>
        <h2 className="font-display text-[11px] font-semibold uppercase tracking-wider text-fg-muted flex items-center gap-1.5">
          <UserCircle size={13} weight="duotone" className="text-primary shrink-0" />
          <span>Account profile</span>
        </h2>
      </div>

      {statusMsg && (
        <div
          aria-live="polite"
          className="flex items-center gap-2 rounded-md bg-on-primary/40 border border-primary/30 px-3 py-1.5 text-xs text-primary"
        >
          <CheckCircle size={14} weight="fill" className="shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Unified Account Profile Card */}
      <div className="rounded-lg bg-surface-low border border-default divide-y divide-subtle">
        {/* Identity Summary */}
        <div className="px-3 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-surface-container border border-default text-primary">
              <UserCircle size={18} weight="duotone" />
            </div>
            <div className="min-w-0">
              <div className="font-display text-xs font-semibold text-fg-primary truncate">
                {isLoading ? 'Loading account...' : displayEmail}
              </div>
              <div className="font-mono text-[11px] text-fg-muted flex items-center gap-1.5 mt-0.5">
                <Clock size={11} />
                <span>
                  Active since {account?.createdAt ? formatDateLabel(account.createdAt) : '—'}
                </span>
              </div>
            </div>
          </div>

          <div className="hidden sm:flex items-center gap-1.5 shrink-0">
            {account?.role && (
              <span className="inline-flex items-center rounded-md border border-primary/30 bg-on-primary/40 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-primary">
                {account.role}
              </span>
            )}
            <span className="inline-flex items-center rounded-md border border-default bg-surface-container px-2 py-0.5 font-mono text-[11px] text-fg-secondary tabular-nums">
              {totalRecords} records
            </span>
          </div>
        </div>

        {/* Email Row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-fg-primary">Email</div>
            <div className="font-mono text-[11px] text-fg-secondary mt-0.5 truncate">
              {isLoading ? 'Loading...' : displayEmail}
            </div>
          </div>
          <button
            type="button"
            disabled={isLoading}
            onClick={() => setIsEmailModalOpen(true)}
            className="px-2.5 py-1 rounded-md border border-default bg-surface-container hover:bg-surface-high text-[11px] font-semibold text-fg-primary transition-colors cursor-pointer disabled:opacity-50 self-start sm:self-center shrink-0"
          >
            Change
          </button>
        </div>

        {/* Master Password Row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-fg-primary">Master password</div>
            <div className="font-mono text-[11px] text-fg-secondary mt-0.5">
              {isLoading
                ? 'Loading...'
                : `Last changed ${formatDateLabel(account?.passwordChangedAt || account?.createdAt)}`}
            </div>
          </div>
          <button
            type="button"
            disabled={isLoading}
            onClick={() => setIsPasswordModalOpen(true)}
            className="px-2.5 py-1 rounded-md border border-default bg-surface-container hover:bg-surface-high text-[11px] font-semibold text-fg-primary transition-colors cursor-pointer disabled:opacity-50 self-start sm:self-center shrink-0"
          >
            Change
          </button>
        </div>
      </div>

      {!isLoading && !account && (
        <div className="flex items-center gap-2 rounded-md bg-error-container/40 border border-error/30 p-3 text-xs text-error">
          <WarningCircle size={15} weight="fill" className="shrink-0" />
          <span>Could not load account details from the server.</span>
        </div>
      )}

      <ChangeEmailModal
        isOpen={isEmailModalOpen}
        currentEmail={displayEmail}
        onClose={() => setIsEmailModalOpen(false)}
        onSuccess={(updatedEmail) => {
          setStatusMsg(`Email updated to ${updatedEmail}.`);
          onAccountUpdated();
          setTimeout(() => setStatusMsg(null), 5000);
        }}
      />

      <ChangePasswordModal
        isOpen={isPasswordModalOpen}
        totalRecords={totalRecords}
        onClose={() => setIsPasswordModalOpen(false)}
        onSuccess={() => {
          setStatusMsg('Master password updated and safety backup downloaded.');
          onAccountUpdated();
          setTimeout(() => setStatusMsg(null), 5000);
        }}
      />
    </div>
  );
};
