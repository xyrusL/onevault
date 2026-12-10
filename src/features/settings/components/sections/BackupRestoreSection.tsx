import React, { useEffect, useState } from 'react';
import {
  ArrowsClockwise,
  CheckCircle,
  CloudArrowDown,
  CloudArrowUp,
  EnvelopeSimple,
  Fingerprint,
  Globe,
  HardDrives,
  Key,
  Note,
  ShieldCheck,
  Tray,
  Warning,
} from '@phosphor-icons/react';
import { CustomSelect, type SelectOption } from '../../../../shared/components/forms';
import { preferencesService } from '../../services/preferences.service';
import type {
  BackupReminderDays,
  UserPreferences,
  VaultStats,
} from '../../types/settings.types';
import { BackupModal } from '../BackupModal';
import { ImportModal } from '../ImportModal';

interface BackupRestoreSectionProps {
  stats: VaultStats | null;
  isLoadingStats: boolean;
  onStatsRefresh: () => void;
}

const REMINDER_OPTIONS: SelectOption<string>[] = [
  { value: '7', label: 'every 7 days' },
  { value: '30', label: 'every 30 days' },
  { value: '90', label: 'every 90 days' },
  { value: '0', label: 'never' },
];

export const BackupRestoreSection: React.FC<BackupRestoreSectionProps> = ({
  stats,
  isLoadingStats,
  onStatsRefresh,
}) => {
  const [prefs, setPrefs] = useState<UserPreferences>(() =>
    preferencesService.getPreferences()
  );
  const [isBackupModalOpen, setIsBackupModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);

  useEffect(() => {
    const onPrefChange = () => setPrefs(preferencesService.getPreferences());
    window.addEventListener('onevault-preferences-updated', onPrefChange);
    return () => window.removeEventListener('onevault-preferences-updated', onPrefChange);
  }, []);

  const totalRecords = stats?.total ?? 0;
  const passwordsCount = stats?.passwordCredentials ?? 0;
  const mailCount = stats?.mailAccounts ?? 0;
  const domainsCount =
    stats?.domainsCount ?? (stats?.customDomains ?? 0) + (stats?.mailSubdomains ?? 0);
  const dnsCount = stats?.domainDnsRecords ?? 0;
  const twoFactorCount = stats?.twoFactorTokens ?? 0;
  const passkeysCount = stats?.passkeys ?? 0;
  const notesCount = (stats?.notes ?? 0) + (stats?.noteFolders ?? 0);
  const inboundMailCount = stats?.mailMessages ?? 0;

  const backupAgeDays = prefs.lastBackupAt
    ? Math.floor(
        (Date.now() - new Date(prefs.lastBackupAt).getTime()) / (1000 * 60 * 60 * 24)
      )
    : null;
  const isStale =
    backupAgeDays !== null &&
    prefs.backupReminderDays > 0 &&
    backupAgeDays >= prefs.backupReminderDays;

  const summaryItems: Array<{
    label: string;
    count: number;
    dotClass: string;
    iconColorClass: string;
    icon: React.ReactNode;
  }> = [
    {
      label: 'Passwords',
      count: passwordsCount,
      dotClass: 'bg-primary',
      iconColorClass: 'text-primary',
      icon: <Key size={12} weight="duotone" />,
    },
    {
      label: 'Mail aliases',
      count: mailCount,
      dotClass: 'bg-cyan-400',
      iconColorClass: 'text-cyan-400',
      icon: <EnvelopeSimple size={12} weight="duotone" />,
    },
    {
      label: 'Domains',
      count: domainsCount,
      dotClass: 'bg-violet-400',
      iconColorClass: 'text-violet-400',
      icon: <Globe size={12} weight="duotone" />,
    },
    {
      label: 'DNS records',
      count: dnsCount,
      dotClass: 'bg-fuchsia-400',
      iconColorClass: 'text-fuchsia-400',
      icon: <HardDrives size={12} weight="duotone" />,
    },
    {
      label: '2FA',
      count: twoFactorCount,
      dotClass: 'bg-amber-400',
      iconColorClass: 'text-amber-400',
      icon: <ShieldCheck size={12} weight="duotone" />,
    },
    {
      label: 'Passkeys',
      count: passkeysCount,
      dotClass: 'bg-blue-400',
      iconColorClass: 'text-blue-400',
      icon: <Fingerprint size={12} weight="duotone" />,
    },
    {
      label: 'Notes',
      count: notesCount,
      dotClass: 'bg-fg-muted',
      iconColorClass: 'text-fg-muted',
      icon: <Note size={12} weight="duotone" />,
    },
    {
      label: 'Inbound mail',
      count: inboundMailCount,
      dotClass: 'bg-teal-400',
      iconColorClass: 'text-teal-400',
      icon: <Tray size={12} weight="duotone" />,
    },
  ];

  return (
    <div className="space-y-1.5 flex flex-col">
      <div>
        <h2 className="font-display text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
          Backup &amp; restore
        </h2>
      </div>

      {/* Compact live status & history bar */}
      <div className="rounded-lg bg-surface-low border border-default px-3 py-2 flex flex-col lg:flex-row lg:items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]">
          {!prefs.lastBackupAt ? (
            <span className="inline-flex items-center gap-1.5 font-semibold text-tertiary">
              <Warning size={13} weight="fill" />
              <span>No backup yet</span>
            </span>
          ) : isStale ? (
            <span className="inline-flex items-center gap-1.5 font-semibold text-tertiary">
              <Warning size={13} weight="fill" />
              <span>
                Last backup {backupAgeDays}d ago
                {prefs.lastBackupFormat ? ` · .${prefs.lastBackupFormat}` : ''}
                {prefs.lastBackupCount !== null ? ` · ${prefs.lastBackupCount} records` : ''}
              </span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 font-semibold text-primary">
              <CheckCircle size={13} weight="fill" />
              <span>
                Last backup{' '}
                {new Date(prefs.lastBackupAt).toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                })}
                {prefs.lastBackupFormat ? ` · .${prefs.lastBackupFormat}` : ''}
                {prefs.lastBackupCount !== null ? ` · ${prefs.lastBackupCount} records` : ''}
              </span>
            </span>
          )}

          {prefs.lastImportAt && (
            <>
              <span className="text-fg-muted">·</span>
              <span className="font-mono text-fg-secondary tabular-nums">
                Imported{' '}
                {new Date(prefs.lastImportAt).toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric',
                })}{' '}
                (+{prefs.lastImportAdded ?? 0}, {prefs.lastImportUpdated ?? 0} upd,{' '}
                {prefs.lastImportSkipped ?? 0} skip
                {prefs.lastImportMode ? ` · ${prefs.lastImportMode}` : ''})
              </span>
            </>
          )}

          <span className="text-fg-muted">·</span>
          <span className="font-mono text-fg-secondary tabular-nums">
            {isLoadingStats ? '…' : totalRecords} live D1 records
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-[11px] text-fg-muted whitespace-nowrap">Remind me</span>
          <div className="w-32">
            <CustomSelect
              compact
              triggerClassName="!h-7 !px-2 text-[11px]"
              value={String(prefs.backupReminderDays)}
              options={REMINDER_OPTIONS}
              onChange={(val) =>
                setPrefs(
                  preferencesService.updatePreferences({
                    backupReminderDays: Number(val) as BackupReminderDays,
                  })
                )
              }
            />
          </div>
        </div>
      </div>

      {/* Live Vault Data Breakdown */}
      <div className="rounded-lg bg-surface-low border border-default p-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-semibold text-fg-primary">
            Vault data in Cloudflare D1{' '}
            <span className="font-mono font-normal text-[11px] text-fg-muted tabular-nums">
              ({isLoadingStats ? '…' : totalRecords} total)
            </span>
          </div>
          <button
            type="button"
            onClick={onStatsRefresh}
            disabled={isLoadingStats}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-default bg-surface-container hover:bg-surface-high text-[11px] font-medium text-fg-secondary hover:text-fg-primary transition-colors cursor-pointer disabled:opacity-50"
          >
            <ArrowsClockwise
              size={11}
              className={isLoadingStats ? 'animate-spin text-primary' : ''}
            />
            <span>Refresh</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          {summaryItems.map((item) => {
            const pct =
              totalRecords > 0 ? Math.round((item.count / totalRecords) * 100) : 0;
            return (
              <div
                key={item.label}
                className="rounded-md bg-surface-lowest border border-subtle px-2.5 py-1.5 flex items-center justify-between gap-2"
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${item.dotClass}`} />
                  <span className={`shrink-0 inline-flex items-center ${item.iconColorClass}`}>
                    {item.icon}
                  </span>
                  <span className="text-[11px] text-fg-secondary truncate">{item.label}</span>
                </span>
                <span className="flex items-center gap-1.5 shrink-0 font-mono text-[11px] tabular-nums">
                  <strong className="text-fg-primary font-semibold">
                    {isLoadingStats ? '…' : item.count}
                  </strong>
                  {!isLoadingStats && totalRecords > 0 && (
                    <span className="text-[10px] text-fg-muted">{pct}%</span>
                  )}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Compact Operation Detail Cards: Export & Import */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
        <div className="rounded-lg bg-surface-low border border-default p-3 flex flex-col justify-between gap-2">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-fg-primary">
                <CloudArrowDown size={14} weight="duotone" className="text-primary shrink-0" />
                <span>Export</span>
              </div>
              <p className="text-[11px] text-fg-secondary mt-0.5">
                Download an encrypted OneVault archive or a plain export.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsBackupModalOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-primary text-on-primary hover:bg-primary-container text-[11px] font-semibold transition-colors cursor-pointer shrink-0"
            >
              <span>Create backup</span>
            </button>
          </div>

          <div className="rounded-md bg-surface-lowest border border-subtle divide-y divide-subtle text-[11px]">
            <div className="flex items-center justify-between gap-2 px-2.5 py-1.5">
              <span className="text-fg-muted">Formats</span>
              <span className="font-mono text-fg-primary">.ovault · .json · .csv</span>
            </div>
            <div className="flex items-center justify-between gap-2 px-2.5 py-1.5">
              <span className="text-fg-muted">Scope</span>
              <span className="font-mono text-fg-primary tabular-nums">
                Selective or full ({isLoadingStats ? '…' : totalRecords} records)
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 px-2.5 py-1.5">
              <span className="text-fg-muted">Security</span>
              <span className="font-mono text-fg-primary">
                AES-256-GCM · PBKDF2 · in-browser verify
              </span>
            </div>
          </div>
        </div>

        <div className="rounded-lg bg-surface-low border border-default p-3 flex flex-col justify-between gap-2">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-fg-primary">
                <CloudArrowUp size={14} weight="duotone" className="text-fg-secondary shrink-0" />
                <span>Import &amp; Restore</span>
              </div>
              <p className="text-[11px] text-fg-secondary mt-0.5">
                Restore a backup or migrate from another password manager.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsImportModalOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-secondary hover:bg-secondary-container text-[11px] font-semibold text-on-secondary transition-colors cursor-pointer shrink-0"
            >
              <span>Import</span>
            </button>
          </div>

          <div className="rounded-md bg-surface-lowest border border-subtle divide-y divide-subtle text-[11px]">
            <div className="flex items-center justify-between gap-2 px-2.5 py-1.5">
              <span className="text-fg-muted">Sources</span>
              <span className="font-mono text-fg-primary">File · URL · Raw paste</span>
            </div>
            <div className="flex items-center justify-between gap-2 px-2.5 py-1.5">
              <span className="text-fg-muted">Presets</span>
              <span className="font-mono text-fg-primary">
                Auto · Chrome · Bitwarden · 1Password · LastPass
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 px-2.5 py-1.5">
              <span className="text-fg-muted">Conflict &amp; safety</span>
              <span className="font-mono text-fg-primary">
                Merge, skip, or replace · live diff &amp; snapshot
              </span>
            </div>
          </div>
        </div>
      </div>

      <BackupModal
        isOpen={isBackupModalOpen}
        onClose={() => setIsBackupModalOpen(false)}
        stats={stats}
      />

      <ImportModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        onImportComplete={onStatsRefresh}
      />
    </div>
  );
};
