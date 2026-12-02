import React from 'react';
import { ArrowsClockwise, ShieldCheck } from '@phosphor-icons/react';
import type {
  PasswordCredential,
  PasswordStrengthInfo,
} from '../../types/passwords.types';
import { CredentialSiteIcon } from '../CredentialSiteIcon';

interface PasswordsAuditPanelProps {
  credentials: PasswordCredential[];
  strengthById: Map<string, PasswordStrengthInfo>;
  onRotate: (credential: PasswordCredential) => void;
}

export const PasswordsAuditPanel: React.FC<PasswordsAuditPanelProps> = ({
  credentials,
  strengthById,
  onRotate,
}) => {
  if (credentials.length === 0) {
    return (
      <div className="p-8 flex flex-col items-center justify-center text-center gap-2">
        <div className="w-10 h-10 rounded-md bg-on-primary border border-primary/30 flex items-center justify-center text-primary">
          <ShieldCheck size={20} weight="duotone" />
        </div>
        <p className="font-display text-sm font-semibold text-fg-primary">
          100% Vault Health
        </p>
        <p className="text-xs text-fg-secondary max-w-sm">
          All stored credentials use unique, high-entropy passwords. No reused or weak passwords detected.
        </p>
      </div>
    );
  }

  return (
    <div className="p-4 flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-md bg-on-tertiary/60 border border-tertiary/30">
        <span className="text-xs text-tertiary">
          {credentials.length} {credentials.length === 1 ? 'credential shares a password or falls' : 'credentials share passwords or fall'} below 12 characters. Rotate them to reach 100% vault health.
        </span>
        <span className="font-mono text-[11px] font-semibold text-tertiary">
          {credentials.length} Actionable
        </span>
      </div>

      <div className="max-h-[420px] overflow-y-auto overscroll-contain divide-y divide-default border border-default rounded-md bg-surface-lowest">
        {credentials.map((cred) => {
          const info = strengthById.get(cred.id);
          const isWeak = info?.level === 'weak';

          return (
            <div
              key={cred.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-4 py-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <CredentialSiteIcon
                  siteName={cred.siteName}
                  websiteUrl={cred.websiteUrl}
                />
                <div className="min-w-0">
                  <div className="font-display text-sm font-semibold text-fg-primary truncate">
                    {cred.siteName}
                  </div>
                  <div
                    className={`font-mono text-[11px] truncate ${
                      isWeak ? 'text-error' : 'text-tertiary'
                    }`}
                  >
                    {info?.reason ?? 'Needs rotation'}
                    {cred.username ? ` · ${cred.username}` : ''}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onRotate(cred)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md bg-primary hover:bg-primary-container text-on-primary text-xs font-semibold transition-colors cursor-pointer shrink-0"
              >
                <ArrowsClockwise size={13} weight="bold" />
                <span>Rotate Password</span>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
