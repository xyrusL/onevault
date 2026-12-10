import React, { useMemo, useState } from 'react';
import { CheckCircle, WarningCircle } from '@phosphor-icons/react';
import { CustomSelect, type SelectOption } from '../../../shared/components/forms';
import type { CreateSubdomainPayload, MailDomain } from '../types/mail.types';
import { getDomainAccent } from '../utils/mail-intelligence.utils';

interface CreateSubdomainModalContentProps {
  domains: MailDomain[];
  initialRootDomain?: string;
  onCancel: () => void;
  onCreate: (
    payload: CreateSubdomainPayload,
    addFirstEmailAfter?: boolean
  ) => Promise<void>;
}

export const CreateSubdomainModalContent: React.FC<CreateSubdomainModalContentProps> = ({
  domains,
  initialRootDomain = '',
  onCancel,
  onCreate,
}) => {
  const rootDomains = useMemo(
    () =>
      domains.filter(
        (d) =>
          !domains.some(
            (other) =>
              other.name.toLowerCase() !== d.name.toLowerCase() &&
              d.name.toLowerCase().endsWith(`.${other.name.toLowerCase()}`)
          )
      ),
    [domains]
  );

  const matchedRoot = useMemo(() => {
    if (!initialRootDomain) return rootDomains[0]?.name ?? '';
    const normalized = initialRootDomain.trim().toLowerCase();
    const match = rootDomains.find(
      (d) =>
        d.name.toLowerCase() === normalized ||
        normalized.endsWith(`.${d.name.toLowerCase()}`)
    );
    return match?.name ?? rootDomains[0]?.name ?? '';
  }, [initialRootDomain, rootDomains]);

  const [rootDomain, setRootDomain] = useState(() => matchedRoot);
  const [subdomainPrefix, setSubdomainPrefix] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const rootDomainOptions = useMemo<SelectOption[]>(
    () =>
      rootDomains.map((d) => {
        const accent = getDomainAccent(d.name);
        return {
          value: d.name,
          label: d.name,
          icon: <span className={`w-2 h-2 rounded-full ${accent.dot}`} />,
          badge: 'Root',
        };
      }),
    [rootDomains]
  );

  const cleanPrefix = subdomainPrefix
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '');

  const fullSubdomain = cleanPrefix && rootDomain ? `${cleanPrefix}.${rootDomain}` : '';
  const subAccent = fullSubdomain ? getDomainAccent(fullSubdomain) : null;

  const handleSubmit = async (addFirstEmailAfter: boolean) => {
    if (!cleanPrefix || !rootDomain) return;
    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      await onCreate({ rootDomain, subdomain: cleanPrefix }, addFirstEmailAfter);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to create subdomain.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void handleSubmit(false);
      }}
      className="space-y-3.5"
    >
      <div className="space-y-1.5">
        <label className="block font-sans text-xs font-semibold text-fg-primary">
          Parent domain
        </label>
        <CustomSelect
          value={rootDomain}
          onChange={setRootDomain}
          options={rootDomainOptions}
        />
      </div>

      <div className="space-y-1.5">
        <label className="block font-sans text-xs font-semibold text-fg-primary">
          Subdomain name
        </label>
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={subdomainPrefix}
            onChange={(e) => setSubdomainPrefix(e.target.value)}
            placeholder="spotify"
            autoFocus
            className="flex-1 min-w-0 rounded-md border border-default bg-surface-lowest px-3 py-2 font-mono text-xs text-fg-primary placeholder:text-fg-placeholder focus:border-focus focus:outline-none"
          />
          <span className="font-mono text-xs text-fg-muted shrink-0">
            .{rootDomain}
          </span>
        </div>
      </div>

      {fullSubdomain && subAccent && (
        <div className="rounded-md border border-default bg-surface-lowest p-3 space-y-1.5 font-mono text-[11px]">
          <div className="flex items-center justify-between gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 font-medium ${subAccent.pill}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${subAccent.dot}`} />
              <span>{fullSubdomain}</span>
            </span>
            <span className="inline-flex items-center gap-1 text-primary font-semibold">
              <CheckCircle size={13} weight="fill" />
              <span>Subdomain</span>
            </span>
          </div>
          <div className="text-fg-muted">
            Cloudflare DNS MX &amp; SPF TXT records will be provisioned automatically for *@{fullSubdomain}.
          </div>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="flex items-center gap-1.5 rounded-md border border-error/40 bg-error-container/50 px-3 py-2 text-xs text-error"
        >
          <WarningCircle size={14} weight="fill" />
          <span>{errorMessage}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-subtle">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-md border border-default bg-surface-lowest hover:bg-surface-high px-3 py-1.5 text-xs font-semibold text-fg-secondary cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={!cleanPrefix || !rootDomain || isSubmitting}
          className="rounded-md border border-default bg-surface-container hover:bg-surface-high px-3 py-1.5 text-xs font-semibold text-fg-primary cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {isSubmitting ? 'Creating...' : 'Create'}
        </button>
        <button
          type="button"
          disabled={!cleanPrefix || !rootDomain || isSubmitting}
          onClick={() => void handleSubmit(true)}
          className="rounded-md bg-primary hover:bg-primary-container text-on-primary px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
        >
          Create &amp; add first email
        </button>
      </div>
    </form>
  );
};
