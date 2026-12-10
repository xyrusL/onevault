import React, { useState } from 'react';
import {
  CircleNotch,
  EnvelopeSimple,
  Globe,
  Trash,
  Warning,
  WarningCircle,
} from '@phosphor-icons/react';
import type { MailAccountItem, MailFolderInfo } from '../types/mail.types';
import { getDomainAccent } from '../utils/mail-intelligence.utils';
import { SubdomainIcon } from './SubdomainIcon';

interface DeleteSubdomainModalContentProps {
  folder: MailFolderInfo;
  affectedAccounts: MailAccountItem[];
  onCancel: () => void;
  onConfirmDelete: (fullDomain: string) => Promise<void>;
}

export const DeleteSubdomainModalContent: React.FC<DeleteSubdomainModalContentProps> = ({
  folder,
  affectedAccounts,
  onCancel,
  onConfirmDelete,
}) => {
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const accent = getDomainAccent(folder.fullDomain);

  const handleConfirm = async () => {
    setIsDeleting(true);
    setErrorMessage(null);
    try {
      await onConfirmDelete(folder.fullDomain);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to delete subdomain.'
      );
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-3.5">
      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg bg-error-container/40 border border-error/40 p-3 text-xs font-medium text-error"
        >
          <WarningCircle size={15} weight="fill" className="mt-px shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Target Subdomain Banner */}
      <div className="flex items-center gap-3 rounded-lg bg-surface-lowest border border-default p-3">
        <SubdomainIcon
          name={folder.subdomainPart || folder.rootDomain}
          size={20}
          className="h-9 w-9 shrink-0"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={`inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 font-mono text-xs font-semibold ${accent.pill}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${accent.dot}`} />
              <span>@{folder.fullDomain}</span>
            </span>
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-error-container/50 text-error border border-error/30 font-medium">
              Permanent Deletion
            </span>
          </div>
          <p className="mt-1 text-xs text-fg-muted truncate">
            Under root zone <span className="font-mono text-fg-secondary">@{folder.rootDomain}</span>
          </p>
        </div>
      </div>

      {/* Warning Alert */}
      <div className="flex items-start gap-2.5 rounded-lg bg-error-container/20 border border-error/30 p-3 text-xs text-error leading-relaxed">
        <Warning size={16} weight="fill" className="shrink-0 mt-0.5" />
        <span>
          Deleting this subdomain will immediately stop all incoming email routing for this address and cannot be undone.
        </span>
      </div>

      {/* Breakdown of What Will Be Affected */}
      <div className="rounded-lg bg-surface-lowest border border-default p-3 space-y-2.5 text-xs">
        <span className="font-mono font-semibold text-fg-muted block text-[10px] uppercase tracking-wider">
          Resources Affected by Deletion
        </span>

        <div className="space-y-2.5 text-fg-secondary">
          {/* Cloudflare DNS */}
          <div className="flex items-start gap-2">
            <Globe size={15} weight="duotone" className="shrink-0 text-primary mt-0.5" />
            <div>
              <strong className="text-fg-primary font-medium">Cloudflare DNS Records:</strong>
              <p className="text-xs text-fg-muted mt-0.5">
                All MX records (<span className="font-mono text-fg-secondary">route1.mx.cloudflare.net</span>) and SPF TXT records created for <span className="font-mono text-fg-secondary">@{folder.fullDomain}</span> will be deleted from Cloudflare DNS.
              </p>
            </div>
          </div>

          {/* Email Addresses */}
          <div className="flex items-start gap-2">
            <EnvelopeSimple size={15} weight="duotone" className="shrink-0 text-primary mt-0.5" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <strong className="text-fg-primary font-medium">
                  Associated Email Addresses ({affectedAccounts.length}):
                </strong>
                {affectedAccounts.length > 0 && (
                  <span className="text-xs text-error font-medium">Will be deleted</span>
                )}
              </div>

              {affectedAccounts.length === 0 ? (
                <p className="text-xs text-fg-muted mt-0.5">
                  No active email addresses under this subdomain.
                </p>
              ) : (
                <div className="mt-1.5 max-h-32 overflow-y-auto overscroll-contain space-y-1 rounded-md bg-surface-low border border-subtle p-2">
                  {affectedAccounts.map((acc) => (
                    <div
                      key={acc.id}
                      className="flex items-center justify-between gap-2 text-xs font-mono text-fg-secondary"
                    >
                      <span className="truncate">{acc.email}</span>
                      <span className="text-xs text-fg-muted shrink-0">
                        ↳ {acc.forwardTo}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex items-center justify-end gap-2 pt-2 border-t border-subtle">
        <button
          type="button"
          onClick={onCancel}
          disabled={isDeleting}
          className="inline-flex items-center justify-center rounded-md border border-default bg-surface-lowest hover:bg-surface-high px-3 py-1.5 text-xs font-semibold text-fg-secondary hover:text-fg-primary disabled:opacity-60 cursor-pointer"
        >
          Cancel
        </button>

        <button
          type="button"
          onClick={() => void handleConfirm()}
          disabled={isDeleting}
          className="inline-flex items-center justify-center gap-1.5 rounded-md bg-error hover:bg-error/90 text-on-error px-3.5 py-1.5 text-xs font-semibold disabled:opacity-60 cursor-pointer transition-colors"
        >
          {isDeleting ? (
            <>
              <CircleNotch size={14} weight="bold" className="animate-spin" />
              <span>Deleting Subdomain &amp; Records...</span>
            </>
          ) : (
            <>
              <Trash size={14} weight="bold" />
              <span>Delete Subdomain &amp; Records</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};
