import React, { useState } from 'react';
import { Check, Copy, PencilSimple, Star } from '@phosphor-icons/react';
import type { TwoFactorTokenItem } from '../../../two-factor/types/two-factor.types';
import type { PasswordCredential } from '../../types/passwords.types';
import { extractHostname } from '../../utils/password-strength.utils';
import { CredentialSiteIcon } from '../CredentialSiteIcon';

interface PasswordsFavoritesPanelProps {
  credentials: PasswordCredential[];
  tokenById: Map<string, TwoFactorTokenItem>;
  onToggleFavorite: (credential: PasswordCredential) => void;
  onEdit: (credential: PasswordCredential) => void;
  onBrowseAll: () => void;
  onCopyPassword: (password: string, siteName: string) => void;
}

export const PasswordsFavoritesPanel: React.FC<PasswordsFavoritesPanelProps> = ({
  credentials,
  tokenById,
  onToggleFavorite,
  onEdit,
  onBrowseAll,
  onCopyPassword,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = (id: string, password: string, siteName: string) => {
    onCopyPassword(password, siteName);
    setCopiedId(id);
    window.setTimeout(() => {
      setCopiedId((curr) => (curr === id ? null : curr));
    }, 1500);
  };

  if (credentials.length === 0) {
    return (
      <div className="p-10 flex flex-col items-center justify-center text-center gap-2.5">
        <div className="w-11 h-11 rounded-md bg-surface-container border border-default flex items-center justify-center text-tertiary">
          <Star size={22} weight="duotone" />
        </div>
        <p className="font-sans text-sm font-semibold text-fg-primary">
          No favorite credentials yet
        </p>
        <p className="text-xs text-fg-secondary max-w-sm">
          Pin your most-used logins with the star icon in All Logins for instant one-click access.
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
    <div className="flex-1 min-h-0 p-3 sm:p-4 flex flex-col">
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain pr-1 grid grid-cols-1 md:grid-cols-3 gap-3 content-start">
        {credentials.map((cred) => {
          const has2FA = Boolean(
            cred.linkedTwoFactorId && tokenById.has(cred.linkedTwoFactorId)
          );
          const host = extractHostname(cred.websiteUrl);

          return (
            <article
              key={cred.id}
              className="rounded-md border border-default bg-surface-container p-3.5 flex flex-col justify-between gap-2.5"
            >
              <div className="flex items-start justify-between gap-2">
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
                      {[cred.username || host || 'No username', has2FA ? '2FA Linked' : '']
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onToggleFavorite(cred)}
                  aria-label={`Unfavorite ${cred.siteName}`}
                  className="text-tertiary hover:opacity-80 cursor-pointer shrink-0"
                >
                  <Star size={16} weight="fill" />
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-default/60">
                <button
                  type="button"
                  onClick={() => handleCopy(cred.id, cred.password, cred.siteName)}
                  className="inline-flex items-center gap-1 font-mono text-xs text-fg-secondary hover:text-primary cursor-pointer"
                >
                  {copiedId === cred.id ? (
                    <>
                      <Check size={12} weight="bold" className="text-primary" />
                      <span className="text-primary">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy size={12} />
                      <span>Copy Password</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onEdit(cred)}
                  className="inline-flex items-center gap-1 font-mono text-xs text-fg-muted hover:text-fg-primary cursor-pointer"
                >
                  <PencilSimple size={12} />
                  <span>Edit</span>
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
