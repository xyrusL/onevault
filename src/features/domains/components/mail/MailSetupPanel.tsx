import React from 'react';
import {
  ArrowSquareOut,
  EnvelopeSimple,
  Eye,
  FileText,
  HardDrives,
  Key,
  MagicWand,
  Plus,
  Shield,
  ShieldCheck,
} from '@phosphor-icons/react';
import { getStatusColor } from '../../config/domains-theme.tokens';
import type {
  DomainItem,
  DomainRecordItem,
  MailCheckItem,
  MailCheckStatus,
  MailHealthSummary,
} from '../../types/domains.types';
import { computeMailHealth } from '../../utils/mail-health.utils';
import { FlatStatusChip, STATUS_LABEL } from '../shared/HudPrimitives';

interface MailSetupPanelProps {
  selectedDomain: DomainItem | null;
  allDomains: DomainItem[];
  recordsByDomain: Record<string, DomainRecordItem[]>;
  mailHealth: MailHealthSummary | null;
  onSelectDomain: (domain: DomainItem) => void;
  onCheckAction: (check: MailCheckItem) => void;
  onSetupMail: () => void;
  onManageAliases: (domainName: string) => void;
  onFilterByHost?: (hostname: string) => void;
}

const LEGEND_STATUSES: MailCheckStatus[] = [
  'good',
  'info',
  'needs_attention',
  'missing',
  'managed',
];

function renderCheckIcon(check: MailCheckItem) {
  const color = getStatusColor(check.status);
  switch (check.key) {
    case 'receiving':
      return <HardDrives size={15} weight="duotone" style={{ color }} className="shrink-0" />;
    case 'spf':
      return <FileText size={15} weight="duotone" style={{ color }} className="shrink-0" />;
    case 'dkim':
      return <Key size={15} weight="duotone" style={{ color }} className="shrink-0" />;
    case 'dmarc':
      return <Shield size={15} weight="duotone" style={{ color }} className="shrink-0" />;
  }
}

export const MailSetupPanel: React.FC<MailSetupPanelProps> = ({
  selectedDomain,
  allDomains,
  recordsByDomain,
  mailHealth,
  onSelectDomain,
  onCheckAction,
  onSetupMail,
  onManageAliases,
  onFilterByHost,
}) => {
  if (!selectedDomain) {
    return (
      <section className="rounded-sm border border-[var(--dom-border)] bg-[var(--dom-panel)] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <EnvelopeSimple size={16} weight="duotone" style={{ color: 'var(--dom-accent)' }} />
            <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-[var(--dom-text-primary)]">
              Mail setup, All domains
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-[var(--dom-text-secondary)]">
            {LEGEND_STATUSES.map((st) => (
              <span key={st} className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: getStatusColor(st) }}
                />
                <span>{STATUS_LABEL[st]}</span>
              </span>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {allDomains.map((d) => {
            const recs = recordsByDomain[d.name.toLowerCase()] || [];
            const health = computeMailHealth(d.name, recs);
            const items = [
              health.checks.receiving,
              health.checks.spf,
              health.checks.dkim,
              health.checks.dmarc,
            ];
            return (
              <button
                key={d.id || d.name}
                type="button"
                onClick={() => onSelectDomain(d)}
                className="flex items-center justify-between gap-2 rounded-sm border border-[var(--dom-border)] bg-[var(--dom-surface)] px-3 py-2.5 text-left hover:bg-[var(--dom-hover)] hover:border-[var(--dom-accent)] transition-colors duration-120 cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="font-mono text-xs font-semibold text-[var(--dom-text-primary)] truncate">
                    {d.name}
                  </div>
                  <div className="font-mono text-[11px] text-[var(--dom-text-secondary)] truncate mt-0.5">
                    {health.hostCount} mail host{health.hostCount === 1 ? '' : 's'},{' '}
                    {health.recordCount} record{health.recordCount === 1 ? '' : 's'}
                  </div>
                </div>
                <div
                  className="flex items-center gap-1.5 shrink-0"
                  aria-label="MX, SPF, DKIM, DMARC status"
                >
                  {items.map((item) => (
                    <span
                      key={item.key}
                      title={`${item.label}: ${STATUS_LABEL[item.status]}`}
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: getStatusColor(item.status) }}
                    />
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </section>
    );
  }

  if (!mailHealth) return null;

  const domainRecords = recordsByDomain[selectedDomain.name.toLowerCase()] || [];
  const hasAnyMailRecord = domainRecords.some((r) => r.category === 'mail');
  const checksList = [
    mailHealth.checks.receiving,
    mailHealth.checks.spf,
    mailHealth.checks.dkim,
    mailHealth.checks.dmarc,
  ];
  const cfDashUrl = `https://dash.cloudflare.com/?to=/:account/${encodeURIComponent(
    selectedDomain.name
  )}/dns/records`;

  return (
    <section className="rounded-sm border border-[var(--dom-border)] bg-[var(--dom-panel)] p-4 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex items-center gap-2.5 flex-wrap">
          <ShieldCheck size={16} weight="duotone" style={{ color: 'var(--dom-accent)' }} />
          <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-[var(--dom-text-primary)]">
            Mail setup, {selectedDomain.name}
          </h2>
          <span className="font-mono text-xs text-[var(--dom-text-secondary)]">
            {mailHealth.hostCount} mail host{mailHealth.hostCount === 1 ? '' : 's'},{' '}
            {mailHealth.recordCount} record{mailHealth.recordCount === 1 ? '' : 's'}
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => onManageAliases(selectedDomain.name)}
            className="inline-flex items-center gap-1.5 rounded-sm border border-[var(--dom-border)] bg-[var(--dom-control)] px-2.5 py-1 text-xs font-medium text-[var(--dom-text-secondary)] hover:bg-[var(--dom-control-hover)] hover:text-[var(--dom-text-primary)] transition-colors duration-120 cursor-pointer"
          >
            <EnvelopeSimple size={13} />
            <span>Manage aliases</span>
          </button>
          <a
            href={cfDashUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-sm border border-[var(--dom-border)] bg-[var(--dom-control)] px-2.5 py-1 text-xs font-medium text-[var(--dom-text-secondary)] hover:bg-[var(--dom-control-hover)] hover:text-[var(--dom-text-primary)] transition-colors duration-120"
          >
            <span>Open in Cloudflare</span>
            <ArrowSquareOut size={12} />
          </a>
        </div>
      </div>

      {!hasAnyMailRecord ? (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-sm border border-[var(--dom-border)] bg-[var(--dom-surface)] px-3.5 py-3">
          <p className="text-xs text-[var(--dom-text-secondary)]">
            No mail records yet. Set up mail to receive email on this domain.
          </p>
          <button
            type="button"
            onClick={onSetupMail}
            className="inline-flex items-center justify-center gap-1.5 rounded-sm bg-[var(--dom-text-primary)] px-3 py-1.5 text-xs font-semibold text-[var(--dom-canvas)] hover:opacity-90 transition-opacity cursor-pointer shrink-0"
          >
            <Plus size={13} weight="bold" />
            <span>Set up mail</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
          {checksList.map((check) => {
            const barColor = getStatusColor(check.status);
            return (
              <div
                key={check.key}
                className="rounded-sm border border-[var(--dom-border)] bg-[var(--dom-surface)] p-3 flex flex-col justify-between gap-2.5"
                style={{ borderLeftWidth: '3px', borderLeftColor: barColor }}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {renderCheckIcon(check)}
                      <span className="font-mono text-xs font-semibold text-[var(--dom-text-primary)] truncate">
                        {check.label}
                      </span>
                    </div>
                    <FlatStatusChip status={check.status} size="xs" />
                  </div>
                  <p className="text-xs text-[var(--dom-text-secondary)] leading-snug">
                    {check.summary}
                  </p>
                  {check.affectedHostnames && check.affectedHostnames.length > 0 && onFilterByHost && (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {check.affectedHostnames.map((host) => (
                        <button
                          key={host}
                          type="button"
                          onClick={() => onFilterByHost(host)}
                          className="font-mono text-[11px] underline cursor-pointer"
                          style={{ color: 'var(--dom-accent)' }}
                        >
                          {host}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {check.action && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => onCheckAction(check)}
                      className="inline-flex items-center gap-1 rounded-sm border border-[var(--dom-border)] bg-[var(--dom-control)] px-2.5 py-1 text-xs font-medium text-[var(--dom-text-primary)] hover:bg-[var(--dom-control-hover)] transition-colors duration-120 cursor-pointer"
                    >
                      {check.action === 'View' && <Eye size={12} />}
                      {check.action === 'Fix' && <MagicWand size={12} />}
                      {check.action === 'Add' && <Plus size={12} />}
                      <span>{check.action}</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
