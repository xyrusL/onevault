import React from 'react';
import { PaperPlaneTilt } from '@phosphor-icons/react';
import type { DashboardMailStats } from '../types/dashboard.types';

interface MailRoutingMetricsChartProps {
  mail: DashboardMailStats;
}

export const MailRoutingMetricsChart: React.FC<MailRoutingMetricsChartProps> = ({
  mail,
}) => {
  return (
    <article className="h-full bg-surface-low border border-default rounded-lg p-4 flex flex-col justify-between gap-4">
      {/* Header */}
      <header className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <PaperPlaneTilt size={17} weight="duotone" className="text-secondary shrink-0" />
          <h2 className="font-display text-[15px] font-semibold text-fg-primary truncate">
            Routing Topology
          </h2>
        </div>
        <span className="inline-flex items-center px-2 py-0.5 rounded-sm bg-surface-container border border-default font-mono text-[11px] text-secondary whitespace-nowrap shrink-0">
          Worker Relay
        </span>
      </header>

      {/* Distribution Bar + 3-Column Flow */}
      <div className="flex flex-col gap-4 my-auto">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-fg-secondary">Routing Split</span>
            <span className="font-mono text-[11px] text-secondary tabular-nums">
              {mail.forwardPercentage}% Forwarded · {mail.directPercentage}% Direct
            </span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-surface-highest overflow-hidden flex">
            <div
              className="h-full bg-secondary transition-all duration-300"
              style={{ width: `${mail.forwardPercentage}%` }}
              title={`Forwarded: ${mail.forwardedAccounts} accounts (${mail.forwardPercentage}%)`}
            />
            <div
              className="h-full bg-primary transition-all duration-300"
              style={{ width: `${mail.directPercentage}%` }}
              title={`Direct Vault Inbox: ${mail.directInboxAccounts} accounts (${mail.directPercentage}%)`}
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 items-stretch">
          <div className="bg-surface-container border border-default rounded-md p-2.5 flex flex-col justify-between gap-1">
            <span className="text-[11px] font-semibold text-secondary">Forwarded</span>
            <span className="font-display text-lg font-semibold text-fg-primary tabular-nums leading-none">
              {mail.forwardedAccounts}
            </span>
            <span className="font-mono text-[11px] text-secondary tabular-nums">
              {mail.forwardPercentage}%
            </span>
          </div>

          <div className="bg-surface-container border border-default rounded-md p-2.5 flex flex-col justify-between gap-1">
            <span className="text-[11px] font-semibold text-primary">Direct</span>
            <span className="font-display text-lg font-semibold text-fg-primary tabular-nums leading-none">
              {mail.directInboxAccounts}
            </span>
            <span className="font-mono text-[11px] text-fg-secondary tabular-nums">
              {mail.directPercentage}%
            </span>
          </div>

          <div className="bg-surface-container border border-default rounded-md p-2.5 flex flex-col justify-between gap-1">
            <span className="text-[11px] font-semibold text-fg-secondary">D1 Stored</span>
            <span className="font-display text-lg font-semibold text-fg-primary tabular-nums leading-none">
              {mail.totalReceivedMessages}
            </span>
            <span className="font-mono text-[11px] text-primary">
              {mail.unreadMessages > 0 ? `${mail.unreadMessages} New` : 'Synced'}
            </span>
          </div>
        </div>
      </div>

      <footer className="flex items-center justify-between border-t border-default pt-2.5 gap-2">
        <span className="font-mono text-[11px] text-fg-secondary">MIME -&gt; D1 · No plaintext</span>
        <span className="text-[11px] font-semibold text-secondary">CF Rules</span>
      </footer>
    </article>
  );
};
