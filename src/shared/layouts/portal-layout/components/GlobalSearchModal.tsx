import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  EnvelopeSimple,
  Key,
  MagnifyingGlass,
  Password,
  Plus,
} from '@phosphor-icons/react';
import { BaseModal } from '../../../components/modals';
import { domainsService } from '../../../../features/domains/services/domains.service';
import { mailService } from '../../../../features/mail/services/mail.service';
import { passwordsService } from '../../../../features/passwords/services/passwords.service';
import type { PasswordCredential } from '../../../../features/passwords/types/passwords.types';
import { twoFactorService } from '../../../../features/two-factor/services/two-factor.service';
import { PORTAL_NAV_ITEMS } from '../config/navigation.config';
import type { PortalSectionId } from '../types/portal-navigation.types';

interface GlobalSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectSection: (section: PortalSectionId) => void;
}

type SearchResultItem =
  | {
      key: string;
      kind: 'action';
      label: string;
      subtitle: string;
      sectionId: PortalSectionId;
      domainAction?: { action: 'add-record' | 'mail-setup'; domainName?: string };
    }
  | {
      key: string;
      kind: 'section';
      label: string;
      subtitle: string;
      sectionId: PortalSectionId;
    }
  | {
      key: string;
      kind: 'password';
      label: string;
      subtitle: string;
      credential: PasswordCredential;
    }
  | {
      key: string;
      kind: '2fa';
      label: string;
      subtitle: string;
    }
  | {
      key: string;
      kind: 'mail';
      label: string;
      subtitle: string;
    };

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  isOpen,
  onClose,
  onSelectSection,
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setActiveIndex(0);
      setCopiedId(null);
      window.setTimeout(() => {
        inputRef.current?.focus();
      }, 30);
    }
  }, [isOpen]);

  const results = useMemo<SearchResultItem[]>(() => {
    if (!isOpen) return [];
    const q = query.trim().toLowerCase();
    const items: SearchResultItem[] = [];

    const credentials = passwordsService.getCached() ?? [];
    const tokens = twoFactorService.getCached() ?? [];
    const mailAccounts = mailService.getCached()?.accounts ?? [];
    const cachedDomains = domainsService.getCachedDomains();

    // Quick Create Actions
    const quickActions: Array<{
      id: string;
      label: string;
      subtitle: string;
      sectionId: PortalSectionId;
      domainAction?: { action: 'add-record' | 'mail-setup'; domainName?: string };
    }> = [
      { id: 'new-cred', label: 'New Credential', subtitle: 'Quick action · Passwords', sectionId: 'passwords' },
      { id: 'new-alias', label: 'New Mail Alias', subtitle: 'Quick action · Mail', sectionId: 'mail' },
      { id: 'new-note', label: 'New Note', subtitle: 'Quick action · Notes', sectionId: 'notes' },
      {
        id: 'add-dns-record',
        label: 'Add DNS record',
        subtitle: 'Quick action · Domains',
        sectionId: 'domains',
        domainAction: { action: 'add-record' },
      },
      ...cachedDomains.map((d) => ({
        id: `mail-setup-${d.name}`,
        label: `Go to mail setup for ${d.name}`,
        subtitle: 'Mail setup · Domains',
        sectionId: 'domains' as PortalSectionId,
        domainAction: { action: 'mail-setup' as const, domainName: d.name },
      })),
    ];
    for (const act of quickActions) {
      if (!q || act.label.toLowerCase().includes(q) || act.subtitle.toLowerCase().includes(q)) {
        items.push({
          key: `act-${act.id}`,
          kind: 'action',
          label: act.label,
          subtitle: act.subtitle,
          sectionId: act.sectionId,
          domainAction: act.domainAction,
        });
      }
    }

    // Navigation sections
    for (const nav of PORTAL_NAV_ITEMS) {
      if (!q || nav.label.toLowerCase().includes(q) || nav.id.toLowerCase().includes(q)) {
        items.push({
          key: `nav-${nav.id}`,
          kind: 'section',
          label: nav.label,
          subtitle: 'Navigate to section',
          sectionId: nav.id,
        });
      }
    }

    // Password credentials
    const matchedCreds = q
      ? credentials.filter(
          (c) =>
            c.siteName.toLowerCase().includes(q) ||
            c.websiteUrl.toLowerCase().includes(q) ||
            c.username.toLowerCase().includes(q) ||
            c.notes.toLowerCase().includes(q)
        )
      : credentials.slice(0, 6);

    for (const cred of matchedCreds.slice(0, 12)) {
      items.push({
        key: `pwd-${cred.id}`,
        kind: 'password',
        label: cred.siteName,
        subtitle: cred.username || cred.websiteUrl || 'Credential',
        credential: cred,
      });
    }

    // 2FA tokens
    const matchedTokens = q
      ? tokens.filter(
          (t) =>
            t.issuer.toLowerCase().includes(q) ||
            t.label.toLowerCase().includes(q)
        )
      : [];

    for (const token of matchedTokens.slice(0, 6)) {
      items.push({
        key: `2fa-${token.id}`,
        kind: '2fa',
        label: token.issuer || token.label,
        subtitle: token.issuer ? `${token.label} · 2FA Token` : '2FA Token',
      });
    }

    // Mail aliases
    const matchedMail = q
      ? mailAccounts.filter((m) => m.email.toLowerCase().includes(q))
      : [];

    for (const acc of matchedMail.slice(0, 6)) {
      items.push({
        key: `mail-${acc.id}`,
        kind: 'mail',
        label: acc.email,
        subtitle: 'OneVault Mail Alias',
      });
    }

    return items;
  }, [isOpen, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const handleActivate = (item: SearchResultItem) => {
    if (item.kind === 'action' || item.kind === 'section') {
      onSelectSection(item.sectionId);
      if (item.kind === 'action' && item.domainAction) {
        const detail = item.domainAction;
        window.setTimeout(() => {
          window.dispatchEvent(
            new CustomEvent('onevault-domains-command', { detail })
          );
        }, 60);
      }
      onClose();
      return;
    }
    if (item.kind === 'password') {
      onSelectSection('passwords');
      window.setTimeout(() => {
        window.dispatchEvent(
          new CustomEvent('onevault-passwords-focus', {
            detail: { credentialId: item.credential.id },
          })
        );
      }, 50);
      onClose();
      return;
    }
    if (item.kind === '2fa') {
      onSelectSection('two-factor');
      onClose();
      return;
    }
    if (item.kind === 'mail') {
      onSelectSection('mail');
      onClose();
    }
  };

  const handleCopyPassword = async (
    e: React.MouseEvent,
    cred: PasswordCredential
  ) => {
    e.stopPropagation();
    if (!cred.password) return;
    try {
      await navigator.clipboard.writeText(cred.password);
      setCopiedId(cred.id);
      window.setTimeout(() => {
        setCopiedId((curr) => (curr === cred.id ? null : curr));
      }, 1500);
    } catch {
      // Ignore clipboard errors
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (results.length === 0 ? 0 : (prev + 1) % results.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        results.length === 0 ? 0 : (prev - 1 + results.length) % results.length
      );
    } else if (e.key === 'Enter' && results[activeIndex]) {
      e.preventDefault();
      handleActivate(results[activeIndex]);
    }
  };

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={onClose}
      title="Quick Search"
      subtitle="Jump to sections, credentials, 2FA tokens, or mail aliases"
      icon={<MagnifyingGlass size={16} weight="bold" />}
      iconTone="primary"
      maxWidthClass="max-w-xl"
    >
      <div className="space-y-3">
        <div className="relative">
          <MagnifyingGlass
            size={15}
            className="text-fg-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Type a site, username, 2FA issuer, alias, or page..."
            aria-label="Global search"
            className="w-full pl-9 pr-14 py-2 rounded-md bg-surface-lowest border border-default text-sm text-fg-primary placeholder:text-fg-placeholder focus:border-focus focus:outline-none"
          />
          <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded bg-surface-container border border-default font-mono text-[10px] text-fg-secondary absolute right-2.5 top-1/2 -translate-y-1/2">
            ESC
          </kbd>
        </div>

        <div className="max-h-80 overflow-y-auto overscroll-contain divide-y divide-subtle border border-default rounded-md bg-surface-lowest">
          {results.length === 0 ? (
            <div className="p-6 text-center text-xs text-fg-muted">
              No matching vault items found.
            </div>
          ) : (
            results.map((item, idx) => {
              const isActive = idx === activeIndex;
              return (
                <div
                  key={item.key}
                  role="button"
                  tabIndex={0}
                  onClick={() => handleActivate(item)}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleActivate(item);
                    }
                  }}
                  className={`flex items-center justify-between gap-2 px-3 py-2 cursor-pointer transition-colors ${
                    isActive ? 'bg-surface-container' : 'hover:bg-surface-container/60'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 h-6 rounded bg-surface-container border border-default flex items-center justify-center text-fg-secondary shrink-0">
                      {item.kind === 'action' ? (
                        <Plus size={13} weight="bold" className="text-primary" />
                      ) : item.kind === 'password' ? (
                        <Password size={13} weight="duotone" className="text-primary" />
                      ) : item.kind === '2fa' ? (
                        <Key size={13} weight="duotone" className="text-secondary" />
                      ) : item.kind === 'mail' ? (
                        <EnvelopeSimple size={13} weight="duotone" className="text-tertiary" />
                      ) : (
                        <MagnifyingGlass size={13} />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="font-sans text-xs font-semibold text-fg-primary truncate">
                        {item.label}
                      </div>
                      <div className="font-mono text-xs text-fg-muted truncate">
                        {item.subtitle}
                      </div>
                    </div>
                  </div>

                  {item.kind === 'password' && (
                    <button
                      type="button"
                      onClick={(e) => void handleCopyPassword(e, item.credential)}
                      title="Copy password"
                      className="inline-flex items-center gap-1 rounded border border-default bg-surface-container hover:bg-surface-high px-2 py-1 text-xs font-medium text-fg-secondary hover:text-fg-primary shrink-0 cursor-pointer"
                    >
                      {copiedId === item.credential.id ? (
                        <>
                          <Check size={12} weight="bold" className="text-primary" />
                          <span className="text-primary">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy size={12} />
                          <span className="hidden sm:inline">Copy</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </BaseModal>
  );
};
