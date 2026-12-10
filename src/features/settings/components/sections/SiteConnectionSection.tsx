import React, { useCallback, useEffect, useState } from 'react';
import { ArrowsClockwise, GlobeHemisphereWest, PlugsConnected } from '@phosphor-icons/react';
import { syncQueueService, type SyncStatus } from '../../../../shared/services/sync-queue.service';
import { passkeyService } from '../../services/passkey.service';
import { settingsService } from '../../services/settings.service';
import type { SiteConnectionInfo } from '../../types/settings.types';

interface SiteConnectionSectionProps {
  totalRecords: number;
  isLoadingStats: boolean;
}

const SYNC_LABELS: Record<SyncStatus, string> = {
  idle: 'Synced',
  pending: 'Queued',
  syncing: 'Syncing…',
  synced: 'Synced',
  error: 'Retry needed',
};

export const SiteConnectionSection: React.FC<SiteConnectionSectionProps> = ({
  totalRecords,
  isLoadingStats,
}) => {
  const [connection, setConnection] = useState<SiteConnectionInfo>(
    () =>
      settingsService.getCachedConnection() ?? {
        status: 'checking',
        latencyMs: null,
        colo: '—',
        httpProtocol: '—',
        checkedAt: null,
      }
  );
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() => syncQueueService.getStatus());
  const [pendingCount, setPendingCount] = useState<number>(() => syncQueueService.getPendingCount());

  const checkConnection = useCallback(async (showChecking = false) => {
    if (showChecking || !settingsService.getCachedConnection()) {
      setConnection((prev) => ({ ...prev, status: 'checking' }));
    }
    const info = await settingsService.pingSiteConnection();
    setConnection(info);
  }, []);

  useEffect(() => {
    void checkConnection(false);
    const unsubscribe = syncQueueService.subscribe((status, count) => {
      setSyncStatus(status);
      setPendingCount(count);
    });
    const onNetworkChange = () => {
      void checkConnection(false);
    };
    window.addEventListener('online', onNetworkChange);
    window.addEventListener('offline', onNetworkChange);
    return () => {
      unsubscribe();
      window.removeEventListener('online', onNetworkChange);
      window.removeEventListener('offline', onNetworkChange);
    };
  }, [checkConnection]);

  const host = typeof window !== 'undefined' ? window.location.host : 'localhost';
  const protocolLabel =
    typeof window !== 'undefined' && window.location.protocol === 'https:' ? 'HTTPS' : 'HTTP';
  const webAuthnReady = passkeyService.isSupported();

  const statusDotClass =
    connection.status === 'online'
      ? 'bg-primary'
      : connection.status === 'offline'
        ? 'bg-error'
        : 'bg-tertiary animate-pulse';

  const statusText =
    connection.status === 'online'
      ? `Online · ${connection.latencyMs ?? '—'} ms`
      : connection.status === 'offline'
        ? 'Offline'
        : 'Checking…';

  const syncLabel =
    pendingCount > 0 ? `${pendingCount} pending (${SYNC_LABELS[syncStatus]})` : SYNC_LABELS[syncStatus];

  return (
    <div className="space-y-1.5 flex flex-col">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-[11px] font-semibold uppercase tracking-wider text-fg-muted flex items-center gap-1.5">
          <PlugsConnected size={13} weight="duotone" className="text-primary shrink-0" />
          <span>System &amp; connection</span>
        </h2>
        <button
          type="button"
          onClick={() => void checkConnection(true)}
          disabled={connection.status === 'checking'}
          title="Re-test edge connection"
          aria-label="Re-test edge connection"
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-default bg-surface-low hover:bg-surface-container text-[11px] font-medium text-fg-secondary hover:text-fg-primary transition-colors cursor-pointer disabled:opacity-50"
        >
          <ArrowsClockwise
            size={11}
            className={connection.status === 'checking' ? 'animate-spin text-primary' : ''}
          />
          <span>Ping</span>
        </button>
      </div>

      <div className="rounded-lg bg-surface-low border border-default overflow-hidden grid grid-cols-1 sm:grid-cols-2 gap-px bg-subtle">
        <div className="flex items-center justify-between gap-3 px-3 py-2 text-[11px] bg-surface-low">
          <span className="text-fg-secondary flex items-center gap-1.5">
            <GlobeHemisphereWest size={12} className="text-fg-muted shrink-0" />
            <span>Connection</span>
          </span>
          <span
            aria-live="polite"
            className="inline-flex items-center gap-1.5 font-mono font-semibold text-fg-primary tabular-nums"
          >
            <span className={`h-2 w-2 rounded-full shrink-0 ${statusDotClass}`} />
            <span>{statusText}</span>
          </span>
        </div>

        <div className="flex items-center justify-between gap-3 px-3 py-2 text-[11px] bg-surface-low">
          <span className="text-fg-secondary">Storage Engine</span>
          <span className="font-mono font-semibold text-fg-primary text-right">
            Cloudflare D1
          </span>
        </div>

        <div className="flex items-center justify-between gap-3 px-3 py-2 text-[11px] bg-surface-low">
          <span className="text-fg-secondary">Site &amp; Edge</span>
          <span className="font-mono font-semibold text-fg-primary truncate text-right">
            {host} · {protocolLabel} · POP: {connection.colo}
          </span>
        </div>

        <div className="flex items-center justify-between gap-3 px-3 py-2 text-[11px] bg-surface-low">
          <span className="text-fg-secondary">Vault Records</span>
          <span className="font-mono font-semibold text-fg-primary tabular-nums text-right">
            {isLoadingStats ? '…' : totalRecords} records
          </span>
        </div>

        <div className="flex items-center justify-between gap-3 px-3 py-2 text-[11px] bg-surface-low">
          <span className="text-fg-secondary">Local-First Sync</span>
          <div className="flex items-center gap-2">
            <span className="font-mono font-semibold text-fg-primary tabular-nums">
              {syncLabel}
            </span>
            {pendingCount > 0 && (
              <button
                type="button"
                onClick={() => void syncQueueService.flush()}
                className="px-1.5 py-0.5 rounded border border-primary/40 bg-on-primary/40 text-primary text-[10px] font-semibold hover:bg-on-primary/70 transition-colors cursor-pointer"
              >
                Sync now
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 px-3 py-2 text-[11px] bg-surface-low">
          <span className="text-fg-secondary">Auth Runtime</span>
          <span className="font-mono font-semibold text-fg-primary text-right">
            7d JWT · WebAuthn {webAuthnReady ? 'ready' : 'unavailable'}
          </span>
        </div>
      </div>
    </div>
  );
};
