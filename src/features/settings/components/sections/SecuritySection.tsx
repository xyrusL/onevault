import React, { useEffect, useState } from 'react';
import {
  CircleNotch,
  Desktop,
  Key,
  ShieldCheck,
  SignOut,
} from '@phosphor-icons/react';
import { settingsService } from '../../services/settings.service';
import type { ActiveSession, AdminAccount } from '../../types/settings.types';
import { RecoveryKeyModal } from '../modals/RecoveryKeyModal';
import { PasskeysSection } from '../passkeys';

interface SecuritySectionProps {
  account: AdminAccount | null;
  onAccountUpdated: () => void;
}

export const SecuritySection: React.FC<SecuritySectionProps> = ({
  account,
  onAccountUpdated,
}) => {
  const [sessions, setSessions] = useState<ActiveSession[]>(
    () => settingsService.getCachedSessions() ?? []
  );
  const [isLoadingSessions, setIsLoadingSessions] = useState(
    () => settingsService.getCachedSessions() === null
  );
  const [isRevokingOthers, setIsRevokingOthers] = useState(false);
  const [sessionMsg, setSessionMsg] = useState<string | null>(null);

  const [isRecoveryModalOpen, setIsRecoveryModalOpen] = useState(false);

  useEffect(() => {
    void loadSessions();
  }, []);

  const loadSessions = async () => {
    try {
      if (settingsService.getCachedSessions() === null) {
        setIsLoadingSessions(true);
      }
      const list = await settingsService.listSessions();
      setSessions(list);
    } catch {
      if (settingsService.getCachedSessions() === null) {
        setSessions([]);
      }
    } finally {
      setIsLoadingSessions(false);
    }
  };

  const handleRevokeOtherSessions = async () => {
    try {
      setIsRevokingOthers(true);
      const res = await settingsService.revokeOtherSessions();
      setSessions(res.sessions);
      setSessionMsg(
        res.revokedCount > 0
          ? `Signed out ${res.revokedCount} other session${res.revokedCount === 1 ? '' : 's'}.`
          : 'No other active sessions found.'
      );
      setTimeout(() => setSessionMsg(null), 4000);
    } finally {
      setIsRevokingOthers(false);
    }
  };

  const handleRevokeSingleSession = async (sessionId: string) => {
    await settingsService.revokeSession(sessionId);
    setSessions((prev) => prev.filter((s) => s.id !== sessionId));
  };

  const hasRecovery = Boolean(account?.hasRecoveryKey);

  return (
    <div className="space-y-1.5 flex flex-col">
      <div>
        <h2 className="font-display text-[11px] font-semibold uppercase tracking-wider text-fg-muted flex items-center gap-1.5">
          <ShieldCheck size={13} weight="duotone" className="text-primary shrink-0" />
          <span>Security &amp; access</span>
        </h2>
      </div>

      <div className="rounded-lg bg-surface-low border border-default divide-y divide-subtle">
        {/* Passkeys */}
        <PasskeysSection embedded />

        {/* Recovery Key Row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-surface-container border border-default text-primary">
              <Key size={14} weight="duotone" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-fg-primary">Recovery key</div>
              <div className="font-mono text-[11px] text-fg-muted mt-0.5 truncate">
                {hasRecovery
                  ? `Active (${account?.recoveryKeyHint || 'saved'})`
                  : 'Not configured · used to recover vault access'}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsRecoveryModalOpen(true)}
            className="px-2.5 py-1 rounded-md border border-default bg-surface-container hover:bg-surface-high text-[11px] font-semibold text-fg-primary transition-colors cursor-pointer self-start sm:self-center shrink-0"
          >
            {hasRecovery ? 'Rotate' : 'Create key'}
          </button>
        </div>

        {/* Active Sessions */}
        <div className="px-3 py-2 space-y-1.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-fg-primary">
                Sessions ({sessions.length || 1})
              </div>
              <div className="text-[11px] text-fg-muted mt-0.5">
                Signed-in devices · sessions expire after 7 days of inactivity
              </div>
            </div>

            <button
              type="button"
              onClick={handleRevokeOtherSessions}
              disabled={isRevokingOthers || isLoadingSessions}
              className="px-2.5 py-1 rounded-md border border-default bg-surface-container hover:bg-surface-high text-[11px] font-semibold text-fg-primary transition-colors cursor-pointer disabled:opacity-50 self-start sm:self-center shrink-0"
            >
              {isRevokingOthers ? 'Signing out...' : 'Sign out other sessions'}
            </button>
          </div>

          {sessionMsg && (
            <div className="text-[11px] text-primary font-mono">{sessionMsg}</div>
          )}

          {isLoadingSessions ? (
            <div className="flex items-center gap-2 text-[11px] text-fg-muted font-mono py-1">
              <CircleNotch size={12} className="animate-spin text-primary" />
              <span>Checking active sessions...</span>
            </div>
          ) : (
            <div className="space-y-1">
              {sessions.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between gap-3 py-1.5 px-2.5 rounded-md bg-surface-lowest border border-subtle"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Desktop size={14} className="text-fg-secondary shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-fg-primary truncate">
                        {s.isCurrent ? `This device · ${s.deviceLabel}` : s.deviceLabel}
                      </div>
                      <div className="font-mono text-[11px] text-fg-muted truncate">
                        {s.isCurrent
                          ? 'Active now'
                          : `Last active ${new Date(s.lastSeenAt).toLocaleDateString(undefined, {
                              month: 'short',
                              day: 'numeric',
                            })}`}
                        {s.ipAddress ? ` · ${s.ipAddress}` : ''}
                      </div>
                    </div>
                  </div>
                  {!s.isCurrent && (
                    <button
                      type="button"
                      onClick={() => void handleRevokeSingleSession(s.id)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-default bg-surface-container hover:text-error hover:border-error/40 text-[11px] text-fg-secondary cursor-pointer shrink-0"
                    >
                      <SignOut size={11} />
                      <span>Sign out</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <RecoveryKeyModal
        isOpen={isRecoveryModalOpen}
        hasExistingKey={hasRecovery}
        onClose={() => setIsRecoveryModalOpen(false)}
        onCreated={() => {
          onAccountUpdated();
        }}
      />
    </div>
  );
};
