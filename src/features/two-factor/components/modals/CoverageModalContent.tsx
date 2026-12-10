import React, { useState } from 'react';
import { CaretDown, CaretRight, Plus, ShieldCheck } from '@phosphor-icons/react';
import type { PasswordCredential } from '../../../passwords/types/passwords.types';
import type { TwoFactorCoverageGroup } from '../../types/two-factor.types';
import { TwoFactorIssuerIcon } from '../TwoFactorIssuerIcon';

interface CoverageModalContentProps {
  supportedGroups: TwoFactorCoverageGroup[];
  otherGroups: TwoFactorCoverageGroup[];
  protectedCount: number;
  totalCount: number;
  onAddForCredential: (credential: PasswordCredential) => void;
  onClose: () => void;
}

export const CoverageModalContent: React.FC<CoverageModalContentProps> = ({
  supportedGroups,
  otherGroups,
  protectedCount,
  totalCount,
  onAddForCredential,
  onClose,
}) => {
  const [expandedDomain, setExpandedDomain] = useState<string | null>(
    supportedGroups[0]?.domain ?? null
  );
  const [showOther, setShowOther] = useState(false);

  const renderGroup = (group: TwoFactorCoverageGroup) => {
    const isExpanded = expandedDomain === group.domain;
    const count = group.credentials.length;
    return (
      <div key={group.domain} className="border-b border-subtle last:border-b-0">
        <button
          type="button"
          onClick={() =>
            setExpandedDomain((curr) => (curr === group.domain ? null : group.domain))
          }
          className="w-full flex items-center justify-between gap-2.5 px-3 py-2.5 text-left hover:bg-surface-container/60 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-default bg-surface-container p-1">
              <TwoFactorIssuerIcon issuer={group.displayName} size="sm" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-fg-primary truncate">
                {group.domain}
              </div>
              <div className="text-[11px] text-fg-muted">
                {group.displayName} · {count} {count === 1 ? 'login' : 'logins'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {group.supports2fa && (
              <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                2FA supported
              </span>
            )}
            {isExpanded ? (
              <CaretDown size={13} className="text-fg-muted" />
            ) : (
              <CaretRight size={13} className="text-fg-muted" />
            )}
          </div>
        </button>

        {isExpanded && (
          <div className="bg-surface-lowest/70 px-3 py-1.5 space-y-1 border-t border-subtle">
            {group.credentials.map((cred) => (
              <div
                key={cred.id}
                className="flex items-center justify-between gap-2 py-1 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-medium text-fg-primary truncate block">
                    {cred.username || cred.siteName}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onAddForCredential(cred)}
                  className="inline-flex items-center gap-1 rounded-md bg-primary hover:bg-primary-container text-on-primary px-2 py-1 text-[11px] font-semibold shrink-0 cursor-pointer"
                >
                  <Plus size={11} weight="bold" />
                  <span>Add 2FA</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2 rounded-lg border border-default bg-surface-container px-3 py-2 text-xs">
        <span className="inline-flex items-center gap-1.5 text-fg-secondary">
          <ShieldCheck size={14} weight="duotone" className="text-primary" />
          <span>
            <strong className="text-fg-primary">{protectedCount}</strong> of{' '}
            <strong className="text-fg-primary">{totalCount}</strong> logins have 2FA linked
          </span>
        </span>
      </div>

      {supportedGroups.length === 0 ? (
        <div className="rounded-lg border border-default bg-surface-lowest px-4 py-6 text-center text-xs text-fg-muted">
          No unprotected logins matched known 2FA services.
        </div>
      ) : (
        <div className="max-h-72 overflow-y-auto rounded-lg border border-default bg-surface-low">
          {supportedGroups.map(renderGroup)}
        </div>
      )}

      {otherGroups.length > 0 && (
        <div>
          <button
            type="button"
            onClick={() => setShowOther((prev) => !prev)}
            className="text-xs font-medium text-fg-secondary hover:text-fg-primary cursor-pointer"
          >
            {showOther
              ? `Hide other services (${otherGroups.length})`
              : `Show other unprotected services (${otherGroups.length})`}
          </button>
          {showOther && (
            <div className="mt-2 max-h-52 overflow-y-auto rounded-lg border border-default bg-surface-low">
              {otherGroups.map(renderGroup)}
            </div>
          )}
        </div>
      )}

      <div className="flex justify-end pt-2 border-t border-subtle">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center justify-center rounded-md border border-default bg-elevated px-3 py-1.5 text-xs font-medium text-fg-secondary hover:text-fg-primary cursor-pointer"
        >
          Close
        </button>
      </div>
    </div>
  );
};
