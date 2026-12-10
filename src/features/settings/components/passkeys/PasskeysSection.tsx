import React, { useEffect, useState } from 'react';
import {
  CheckCircle,
  CircleNotch,
  Fingerprint,
  Plus,
  WarningCircle,
} from '@phosphor-icons/react';
import { passkeyService } from '../../services/passkey.service';
import { AddPasskeyModal } from './AddPasskeyModal';
import { PasskeyCardItem } from './PasskeyCardItem';
import type { PasskeyItem } from '../../types/passkey.types';

interface PasskeysSectionProps {
  externalAddTrigger?: number;
  onPasskeysChange?: (items: PasskeyItem[]) => void;
  embedded?: boolean;
}

export const PasskeysSection: React.FC<PasskeysSectionProps> = ({
  externalAddTrigger = 0,
  onPasskeysChange,
  embedded = false,
}) => {
  const [passkeys, setPasskeys] = useState<PasskeyItem[]>(
    () => passkeyService.getCachedPasskeys() ?? []
  );
  const [isLoading, setIsLoading] = useState(
    () => passkeyService.getCachedPasskeys() === null
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const isSupported = passkeyService.isSupported();

  useEffect(() => {
    loadPasskeys();
  }, []);

  useEffect(() => {
    if (externalAddTrigger > 0 && isSupported) {
      setIsModalOpen(true);
    }
  }, [externalAddTrigger, isSupported]);

  const loadPasskeys = async () => {
    try {
      if (passkeyService.getCachedPasskeys() === null) {
        setIsLoading(true);
      }
      setErrorMsg(null);
      const items = await passkeyService.listPasskeys();
      setPasskeys(items);
      onPasskeysChange?.(items);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to load passkeys.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreated = (newPasskey: PasskeyItem) => {
    setPasskeys((prev) => {
      const next = [newPasskey, ...prev.filter((p) => p.id !== newPasskey.id)];
      passkeyService.setCachedPasskeys(next);
      onPasskeysChange?.(next);
      return next;
    });
    setSuccessMsg(`Added passkey "${newPasskey.name}".`);
    setTimeout(() => setSuccessMsg(null), 4000);
  };

  const handleRename = async (credentialId: string, newName: string) => {
    const updated = await passkeyService.renamePasskey(credentialId, newName);
    setPasskeys((prev) => {
      const next = prev.map((p) => (p.id === credentialId ? updated : p));
      passkeyService.setCachedPasskeys(next);
      onPasskeysChange?.(next);
      return next;
    });
    setSuccessMsg(`Renamed passkey to "${updated.name}".`);
    setTimeout(() => setSuccessMsg(null), 3500);
  };

  const handleDelete = async (credentialId: string) => {
    try {
      await passkeyService.deletePasskey(credentialId);
      setPasskeys((prev) => {
        const next = prev.filter((p) => p.id !== credentialId);
        passkeyService.setCachedPasskeys(next);
        onPasskeysChange?.(next);
        return next;
      });
      setSuccessMsg('Passkey revoked.');
      setTimeout(() => setSuccessMsg(null), 3500);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to revoke passkey.');
      throw err;
    }
  };

  return (
    <div
      className={
        embedded
          ? 'px-3 py-2 space-y-2'
          : 'rounded-lg bg-surface-low border border-default p-3 space-y-2'
      }
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-semibold text-fg-primary flex items-center gap-2">
            <span>Passkeys ({passkeys.length})</span>
          </h3>
          <p className="text-[11px] text-fg-secondary mt-0.5">
            Sign in with Windows Hello, Face ID, Touch ID, or a security key.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsModalOpen(true)}
          disabled={!isSupported}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-primary text-on-primary text-[11px] font-semibold hover:bg-primary-container transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed self-start sm:self-auto shrink-0"
        >
          <Plus size={12} weight="bold" />
          <span>Add a passkey</span>
        </button>
      </div>

      {!isSupported && (
        <div className="flex items-start gap-2 rounded-md bg-on-tertiary/40 border border-tertiary/30 p-3 text-xs text-tertiary">
          <WarningCircle size={15} weight="fill" className="shrink-0 mt-0.5" />
          <span>
            WebAuthn passkeys are unavailable in this browser context (HTTPS and a modern browser are required).
          </span>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-start gap-2 rounded-md bg-error-container/40 border border-error/30 p-3 text-xs text-error">
          <WarningCircle size={15} weight="fill" className="shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="flex items-start gap-2 rounded-md bg-on-primary/40 border border-primary/30 p-3 text-xs text-primary">
          <CheckCircle size={15} weight="fill" className="shrink-0 mt-0.5" />
          <span>{successMsg}</span>
        </div>
      )}

      {isLoading ? (
        <div className="flex items-center justify-center py-5 text-fg-muted text-xs font-mono gap-2">
          <CircleNotch size={15} className="animate-spin text-primary" />
          <span>Loading passkeys...</span>
        </div>
      ) : passkeys.length === 0 ? (
        <div className="rounded-md border border-dashed border-default p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-surface-lowest">
          <div className="flex items-center gap-2.5">
            <Fingerprint size={18} className="text-fg-muted shrink-0" />
            <span className="text-xs text-fg-secondary">
              No passkeys added yet. Add one for faster, phishing-resistant sign-in.
            </span>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {passkeys.map((passkey) => (
            <PasskeyCardItem
              key={passkey.id}
              passkey={passkey}
              onRename={handleRename}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}

      <AddPasskeyModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={handleCreated}
      />
    </div>
  );
};
