import React, { useState } from 'react';
import { Check, Copy, Key } from '@phosphor-icons/react';
import { twoFactorService } from '../../../two-factor/services/two-factor.service';
import type { TwoFactorTokenItem } from '../../../two-factor/types/two-factor.types';
import type {
  PasswordCredential,
  PasswordStrengthInfo,
} from '../../types/passwords.types';
import { extractHostname } from '../../utils/password-strength.utils';
import { CredentialSiteIcon } from '../CredentialSiteIcon';

interface PasswordsTwoFactorPanelProps {
  credentials: PasswordCredential[];
  tokenById: Map<string, TwoFactorTokenItem>;
  strengthById: Map<string, PasswordStrengthInfo>;
  availableTokenCount: number;
  nowMs: number;
  onBrowseAll: () => void;
  onCopyPassword: (password: string, siteName: string) => void;
  onCopyText: (text: string, label: string) => void;
}

export const PasswordsTwoFactorPanel: React.FC<PasswordsTwoFactorPanelProps> = ({
  credentials,
  tokenById,
  strengthById,
  availableTokenCount,
  nowMs,
  onBrowseAll,
  onCopyPassword,
  onCopyText,
}) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const markCopied = (key: string) => {
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((curr) => (curr === key ? null : curr));
    }, 1500);
  };

  if (credentials.length === 0) {
    return (
      <div className="p-10 flex flex-col items-center justify-center text-center gap-2.5">
        <div className="w-11 h-11 rounded-md bg-surface-container border border-default flex items-center justify-center text-secondary">
          <Key size={22} weight="duotone" />
        </div>
        <p className="font-sans text-sm font-semibold text-fg-primary">
          No 2FA-linked credentials yet
        </p>
        <p className="text-xs text-fg-secondary max-w-sm">
          {availableTokenCount > 0
            ? `You have ${availableTokenCount} authenticator ${availableTokenCount === 1 ? 'token' : 'tokens'} in OneVault 2FA. Edit a credential to link one and view live 30s TOTP codes side-by-side.`
            : 'Edit any credential and link an authenticator from OneVault 2FA to view live 30s TOTP codes side-by-side.'}
        </p>
        <button
          type="button"
          onClick={onBrowseAll}
          className="mt-1 inline-flex items-center gap-1.5 rounded-md border border-default bg-surface-container hover:bg-surface-high text-fg-primary px-3 py-1.5 text-xs font-semibold cursor-pointer"
        >
          Browse All Logins
        </button>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 p-3 sm:p-4 flex flex-col gap-2.5 sm:gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
        <span className="text-xs text-fg-secondary">
          Credentials paired with live 30s TOTP authenticators from OneVault 2FA.
        </span>
        <span className="font-mono text-xs text-secondary">RFC 6238 Synced</span>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain pr-1 grid grid-cols-1 md:grid-cols-2 gap-3 content-start">
        {credentials.map((cred) => {
          const token = cred.linkedTwoFactorId
            ? tokenById.get(cred.linkedTwoFactorId)
            : undefined;
          if (!token) return null;

          const live = twoFactorService.generateLiveCode(token, nowMs);
          const strength = strengthById.get(cred.id);
          const host = extractHostname(cred.websiteUrl);

          return (
            <article
              key={cred.id}
              className="rounded-md border border-default bg-surface-container p-3.5 flex flex-col gap-3"
            >
              <header className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <CredentialSiteIcon
                    siteName={cred.siteName}
                    websiteUrl={cred.websiteUrl}
                  />
                  <div className="min-w-0">
                    <h3 className="font-sans text-sm font-semibold text-fg-primary truncate">
                      {cred.siteName}
                    </h3>
                    <span className="font-mono text-xs text-fg-secondary truncate block">
                      {[cred.username, host].filter(Boolean).join(' · ') || token.label}
                    </span>
                  </div>
                </div>
                {strength && (
                  <span className="rounded-sm bg-on-primary text-primary px-2 py-0.5 font-mono text-xs font-semibold shrink-0">
                    {strength.label}
                  </span>
                )}
              </header>

              <div className="grid grid-cols-2 gap-2">
                <div className="bg-surface-lowest border border-default rounded-md px-2.5 py-2 flex items-center justify-between gap-2">
                  <span className="font-mono text-xs text-fg-primary">••••••••</span>
                  <button
                    type="button"
                    onClick={() => {
                      onCopyPassword(cred.password, cred.siteName);
                      markCopied(`2fa-pwd-${cred.id}`);
                    }}
                    aria-label="Copy password"
                    className="text-fg-muted hover:text-primary cursor-pointer"
                  >
                    {copiedKey === `2fa-pwd-${cred.id}` ? (
                      <Check size={14} weight="bold" className="text-primary" />
                    ) : (
                      <Copy size={14} />
                    )}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onCopyText(live.rawCode, '2FA code copied');
                    markCopied(`2fa-totp-${cred.id}`);
                  }}
                  className="bg-surface-lowest border border-default hover:border-secondary/60 rounded-md px-2.5 py-2 flex items-center justify-between gap-2 cursor-pointer transition-colors"
                >
                  <span className="font-mono text-xs font-semibold text-secondary tabular-nums">
                    {copiedKey === `2fa-totp-${cred.id}` ? 'Copied!' : live.formattedCode}
                  </span>
                  <span className="font-mono text-xs text-primary tabular-nums">
                    {live.remainingSeconds}s
                  </span>
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
