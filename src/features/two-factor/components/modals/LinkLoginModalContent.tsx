import React, { useMemo, useState } from 'react';
import { Check, LinkSimple, LinkSimpleBreak, MagnifyingGlass } from '@phosphor-icons/react';
import type { PasswordCredential } from '../../../passwords/types/passwords.types';
import { twoFactorService } from '../../services/two-factor.service';
import type { TwoFactorTokenItem, TwoFactorTokenMeta } from '../../types/two-factor.types';
import {
  extractCredentialDomain,
  suggestMatchingCredentials,
} from '../../utils/two-factor-coverage.utils';

interface LinkLoginModalContentProps {
  token: TwoFactorTokenItem;
  meta: TwoFactorTokenMeta;
  credentials: PasswordCredential[];
  currentLinkedId: string | null;
  onLink: (credentialId: string | null) => Promise<void>;
  onClose: () => void;
}

export const LinkLoginModalContent: React.FC<LinkLoginModalContentProps> = ({
  token,
  meta,
  credentials,
  currentLinkedId,
  onLink,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const effective = twoFactorService.resolveEffectiveToken(token, meta);

  const ordered = useMemo(() => {
    const suggested = suggestMatchingCredentials(
      effective.issuer,
      effective.label,
      credentials,
      false
    );
    const q = query.trim().toLowerCase();
    if (!q) return suggested;
    return suggested.filter((c) => {
      const hay = `${c.siteName} ${c.websiteUrl} ${c.username}`.toLowerCase();
      return hay.includes(q);
    });
  }, [effective.issuer, effective.label, credentials, query]);

  const handleSelect = async (credentialId: string | null) => {
    setBusyId(credentialId ?? '__unlink__');
    try {
      await onLink(credentialId);
      onClose();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="relative flex items-center">
        <MagnifyingGlass
          size={14}
          weight="bold"
          className="pointer-events-none absolute left-2.5 text-fg-muted"
        />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search vault logins…"
          autoFocus
          className="w-full rounded-md border border-default bg-input pl-8 pr-3 py-1.5 text-xs text-fg-primary placeholder:text-fg-placeholder focus:border-focus focus:outline-none"
        />
      </div>

      {currentLinkedId && (
        <button
          type="button"
          disabled={busyId !== null}
          onClick={() => void handleSelect(null)}
          className="w-full flex items-center justify-center gap-1.5 rounded-md border border-default bg-elevated px-3 py-1.5 text-xs font-medium text-fg-secondary hover:text-danger cursor-pointer"
        >
          <LinkSimpleBreak size={13} />
          <span>Unlink current login</span>
        </button>
      )}

      <div className="max-h-72 overflow-y-auto divide-y divide-subtle rounded-lg border border-default bg-surface-lowest">
        {ordered.length === 0 ? (
          <div className="px-3 py-8 text-center text-xs text-fg-muted">
            {credentials.length === 0
              ? 'No logins saved in your Passwords vault yet.'
              : 'No matching logins found.'}
          </div>
        ) : (
          ordered.map((cred) => {
            const isLinked = cred.id === currentLinkedId;
            const domain = extractCredentialDomain(cred);
            return (
              <button
                key={cred.id}
                type="button"
                disabled={busyId !== null}
                onClick={() => void handleSelect(cred.id)}
                className="w-full flex items-center justify-between gap-2.5 px-3 py-2.5 text-left hover:bg-surface-container transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-xs font-semibold text-fg-primary truncate">
                      {cred.siteName || domain}
                    </span>
                    {domain && (
                      <span className="font-mono text-[11px] text-fg-muted truncate">
                        {domain}
                      </span>
                    )}
                  </div>
                  {cred.username && (
                    <div className="font-mono text-[11px] text-fg-secondary truncate mt-0.5">
                      {cred.username}
                    </div>
                  )}
                </div>

                <span
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold shrink-0 ${
                    isLinked
                      ? 'bg-primary/15 text-primary'
                      : 'border border-default bg-surface-low text-fg-secondary'
                  }`}
                >
                  {isLinked ? (
                    <>
                      <Check size={11} weight="bold" />
                      <span>Linked</span>
                    </>
                  ) : (
                    <>
                      <LinkSimple size={11} weight="bold" />
                      <span>{busyId === cred.id ? 'Linking…' : 'Link'}</span>
                    </>
                  )}
                </span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
};
