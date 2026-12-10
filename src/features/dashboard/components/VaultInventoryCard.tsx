import React from 'react';
import {
  EnvelopeSimple,
  Globe,
  Key,
  NotePencil,
  Password,
} from '@phosphor-icons/react';
import type { DashboardStats } from '../types/dashboard.types';
import type { OverviewDetailTarget } from './OverviewDetailModal';

interface VaultInventoryCardProps {
  stats: DashboardStats;
  passwordCount: number;
  onInspect: (target: OverviewDetailTarget) => void;
}

export const VaultInventoryCard: React.FC<VaultInventoryCardProps> = ({
  stats,
  passwordCount,
  onInspect,
}) => {
  const effectivePasswords =
    passwordCount > 0 ? passwordCount : stats.credentials.totalPasswords;
  const domainCount =
    stats.globalEdge?.domains.length ?? stats.mail.activeSubdomains ?? 0;

  const rows: Array<{
    id: string;
    label: string;
    count: number;
    icon: React.ReactNode;
    target: OverviewDetailTarget;
  }> = [
    {
      id: 'passwords',
      label: 'Credentials',
      count: effectivePasswords,
      icon: <Password size={14} weight="duotone" className="text-primary" />,
      target: { kind: 'credentials' },
    },
    {
      id: '2fa',
      label: '2FA Tokens',
      count: stats.credentials.totalTokens,
      icon: <Key size={14} weight="duotone" className="text-secondary" />,
      target: { kind: 'credentials' },
    },
    {
      id: 'aliases',
      label: 'Mail Aliases',
      count: stats.mail.totalAccounts,
      icon: <EnvelopeSimple size={14} weight="duotone" className="text-tertiary" />,
      target: { kind: 'mail' },
    },
    {
      id: 'notes',
      label: 'Notes',
      count: stats.notes.totalNotes,
      icon: <NotePencil size={14} weight="duotone" className="text-fg-secondary" />,
      target: { kind: 'notes-domains' },
    },
    {
      id: 'domains',
      label: 'Domains',
      count: domainCount,
      icon: <Globe size={14} weight="duotone" className="text-fg-secondary" />,
      target: { kind: 'notes-domains' },
    },
  ];

  return (
    <section className="h-full rounded-lg border border-default bg-surface-low p-4 flex flex-col justify-between gap-2">
      <div className="flex items-center justify-between">
        <h2 className="font-sans text-sm font-semibold text-fg-primary">
          Vault Inventory
        </h2>
        <span className="font-mono text-xs text-fg-muted tabular-nums">
          {effectivePasswords +
            stats.credentials.totalTokens +
            stats.mail.totalAccounts +
            stats.notes.totalNotes +
            domainCount}{' '}
          items
        </span>
      </div>

      <div className="divide-y divide-subtle">
        {rows.map((row) => (
          <button
            key={row.id}
            type="button"
            onClick={() => onInspect(row.target)}
            className="w-full flex items-center justify-between py-1.5 text-left hover:bg-surface-container/50 rounded px-1 -mx-1 transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2 font-sans text-xs font-medium text-fg-secondary">
              {row.icon}
              <span>{row.label}</span>
            </span>
            <span className="font-mono text-xs font-semibold text-fg-primary tabular-nums">
              {row.count}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
};
