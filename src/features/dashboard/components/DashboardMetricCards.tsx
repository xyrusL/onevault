import React from 'react';
import {
  EnvelopeSimple,
  Tray,
  Key,
  NotePencil,
  ShieldCheck,
  ArrowUpRight,
  ArrowsSplit,
  FolderSimple,
} from '@phosphor-icons/react';
import type { DashboardStats } from '../types/dashboard.types';
import type { PortalSectionId } from '../../../shared/layouts/portal-layout';

interface DashboardMetricCardsProps {
  stats: DashboardStats;
  onNavigate?: (section: PortalSectionId) => void;
}

export const DashboardMetricCards: React.FC<DashboardMetricCardsProps> = ({
  stats,
  onNavigate,
}) => {
  const { mail, credentials, notes } = stats;

  return (
    <>
      {/* ===================================================================== */}
      {/* 1. DEDICATED MOBILE UI (< sm / Mobile Viewport)                       */}
      {/* Purpose-built 2x2 compact matrix to eliminate wasted vertical space    */}
      {/* ===================================================================== */}
      <div className="grid grid-cols-2 gap-2.5 sm:hidden">
        {/* Mobile Card 1: Mail Accounts */}
        <article
          onClick={() => onNavigate?.('mail')}
          className="group relative flex flex-col justify-between rounded-lg border border-default bg-surface-low p-3 transition-colors duration-100 hover:border-strong cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-surface-container border border-default text-secondary">
              <EnvelopeSimple size={15} weight="duotone" />
            </span>
            <ArrowUpRight size={13} weight="bold" className="text-secondary" />
          </div>

          <div className="mt-2.5">
            <div className="flex items-baseline gap-1">
              <span className="font-display text-2xl font-semibold text-fg-primary tabular-nums">
                {mail.totalAccounts}
              </span>
              <span className="font-mono text-[10px] text-fg-secondary">mailboxes</span>
            </div>
            <div className="text-xs font-medium text-fg-secondary truncate">
              Mail Accounts
            </div>
          </div>

          <div className="mt-2 pt-1.5 border-t border-default flex items-center justify-between gap-1 font-mono text-[10px] tabular-nums">
            <span className="text-secondary truncate">{mail.forwardedAccounts} Fwd</span>
            <span className="text-primary shrink-0">{mail.directInboxAccounts} Direct</span>
          </div>
        </article>

        {/* Mobile Card 2: Received Inbound Emails */}
        <article
          onClick={() => onNavigate?.('mail')}
          className="group relative flex flex-col justify-between rounded-lg border border-default bg-surface-low p-3 transition-colors duration-100 hover:border-strong cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-surface-container border border-default text-primary">
              <Tray size={15} weight="duotone" />
            </span>
            <ArrowUpRight size={13} weight="bold" className="text-primary" />
          </div>

          <div className="mt-2.5">
            <div className="flex items-baseline gap-1">
              <span className="font-display text-2xl font-semibold text-fg-primary tabular-nums">
                {mail.totalReceivedMessages}
              </span>
              <span className="font-mono text-[10px] text-fg-secondary">in D1</span>
            </div>
            <div className="text-xs font-medium text-fg-secondary truncate">
              Received Inbound
            </div>
          </div>

          <div className="mt-2 pt-1.5 border-t border-default flex items-center justify-between gap-1 font-mono text-[10px] tabular-nums">
            {mail.unreadMessages > 0 ? (
              <span className="text-tertiary truncate">{mail.unreadMessages} Unread</span>
            ) : (
              <span className="text-fg-primary truncate">All Read</span>
            )}
            <span className="text-fg-secondary shrink-0">D1 Inbox</span>
          </div>
        </article>

        {/* Mobile Card 3: Credentials & 2FA */}
        <article
          onClick={() => onNavigate?.('passwords')}
          className="group relative flex flex-col justify-between rounded-lg border border-default bg-surface-low p-3 transition-colors duration-100 hover:border-strong cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-surface-container border border-default text-secondary">
              <Key size={15} weight="duotone" />
            </span>
            <ArrowUpRight size={13} weight="bold" className="text-secondary" />
          </div>

          <div className="mt-2.5">
            <div className="flex items-baseline gap-1">
              <span className="font-display text-2xl font-semibold text-fg-primary tabular-nums">
                {credentials.totalItems}
              </span>
              <span className="font-mono text-[10px] text-fg-secondary">credentials</span>
            </div>
            <div className="text-xs font-medium text-fg-secondary truncate">
              Credentials &amp; 2FA
            </div>
          </div>

          <div className="mt-2 pt-1.5 border-t border-default flex items-center justify-between gap-1 font-mono text-[10px] tabular-nums">
            <span className="text-secondary truncate">{credentials.totalPasswords} Pass</span>
            <span className="text-fg-secondary shrink-0">{credentials.totalTokens} 2FA</span>
          </div>
        </article>

        {/* Mobile Card 4: Encrypted Notes */}
        <article
          onClick={() => onNavigate?.('notes')}
          className="group relative flex flex-col justify-between rounded-lg border border-default bg-surface-low p-3 transition-colors duration-100 hover:border-strong cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-surface-container border border-default text-tertiary">
              <NotePencil size={15} weight="duotone" />
            </span>
            <ArrowUpRight size={13} weight="bold" className="text-tertiary" />
          </div>

          <div className="mt-2.5">
            <div className="flex items-baseline gap-1">
              <span className="font-display text-2xl font-semibold text-fg-primary tabular-nums">
                {notes.totalNotes}
              </span>
              <span className="font-mono text-[10px] text-fg-secondary">documents</span>
            </div>
            <div className="text-xs font-medium text-fg-secondary truncate">
              Encrypted Notes
            </div>
          </div>

          <div className="mt-2 pt-1.5 border-t border-default flex items-center justify-between gap-1 font-mono text-[10px] tabular-nums">
            <span className="text-tertiary truncate">{notes.totalFolders} Folders</span>
            <span className="text-fg-secondary shrink-0">AES-256</span>
          </div>
        </article>
      </div>

      {/* ===================================================================== */}
      {/* 2. DEDICATED DESKTOP / WEB UI (>= sm: Tablet & Desktop Monitor)       */}
      {/* ===================================================================== */}
      <div className="hidden sm:grid sm:grid-cols-2 xl:grid-cols-4 gap-3 items-stretch">
        {/* Web Card 1: Mail Accounts */}
        <article
          onClick={() => onNavigate?.('mail')}
          className="group h-full bg-surface-low border border-default rounded-lg p-4 flex flex-col justify-between gap-3 hover:border-strong transition-colors duration-100 cursor-pointer"
        >
          <header className="flex items-center justify-between gap-2">
            <span className="w-8 h-8 rounded-md bg-surface-container border border-default flex items-center justify-center text-secondary">
              <EnvelopeSimple size={16} weight="duotone" />
            </span>
            <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-secondary group-hover:text-fg-primary transition-colors duration-100">
              Manage Mail
              <ArrowUpRight size={12} weight="bold" />
            </span>
          </header>

          <div className="flex flex-col gap-0.5">
            <div className="flex items-baseline gap-2">
              <span className="font-display text-3xl sm:text-[34px] leading-none font-semibold text-fg-primary tabular-nums">
                {mail.totalAccounts}
              </span>
              <span className="font-mono text-xs text-fg-secondary">mailboxes</span>
            </div>
            <h2 className="text-sm text-fg-secondary">Mail Accounts</h2>
          </div>

          <footer className="flex items-center justify-between border-t border-default pt-2.5 gap-2 font-mono text-[11px] tabular-nums">
            <span className="inline-flex items-center gap-1 text-secondary">
              <ArrowsSplit size={11} />
              {mail.forwardedAccounts} Forwarded ({mail.forwardPercentage}%)
            </span>
            <span className="text-primary">
              {mail.directInboxAccounts} Direct
            </span>
          </footer>
        </article>

        {/* Web Card 2: Received Inbound Messages */}
        <article
          onClick={() => onNavigate?.('mail')}
          className="group h-full bg-surface-low border border-default rounded-lg p-4 flex flex-col justify-between gap-3 hover:border-strong transition-colors duration-100 cursor-pointer"
        >
          <header className="flex items-center justify-between gap-2">
            <span className="w-8 h-8 rounded-md bg-surface-container border border-default flex items-center justify-center text-primary">
              <Tray size={16} weight="duotone" />
            </span>
            <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-primary group-hover:text-fg-primary transition-colors duration-100">
              Vault Inbox
              <ArrowUpRight size={12} weight="bold" />
            </span>
          </header>

          <div className="flex flex-col gap-0.5">
            <div className="flex items-baseline gap-2">
              <span className="font-display text-3xl sm:text-[34px] leading-none font-semibold text-fg-primary tabular-nums">
                {mail.totalReceivedMessages}
              </span>
              <span className="font-mono text-xs text-fg-secondary">in D1 database</span>
            </div>
            <h2 className="text-sm text-fg-secondary">Received Inbound Emails</h2>
          </div>

          <footer className="flex items-center justify-between border-t border-default pt-2.5 gap-2 font-mono text-[11px] tabular-nums">
            {mail.unreadMessages > 0 ? (
              <span className="inline-flex items-center gap-1 text-tertiary">
                <span className="h-1.5 w-1.5 rounded-full bg-tertiary animate-pulse" />
                {mail.unreadMessages} Unread
              </span>
            ) : (
              <span className="text-fg-primary">All Read</span>
            )}
            <span className="text-fg-secondary truncate">
              Direct &quot;None&quot; Inboxes
            </span>
          </footer>
        </article>

        {/* Web Card 3: Credentials & 2FA */}
        <article
          onClick={() => onNavigate?.('passwords')}
          className="group h-full bg-surface-low border border-default rounded-lg p-4 flex flex-col justify-between gap-3 hover:border-strong transition-colors duration-100 cursor-pointer"
        >
          <header className="flex items-center justify-between gap-2">
            <span className="w-8 h-8 rounded-md bg-surface-container border border-default flex items-center justify-center text-secondary">
              <Key size={16} weight="duotone" />
            </span>
            <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-secondary group-hover:text-fg-primary transition-colors duration-100">
              Open Vault
              <ArrowUpRight size={12} weight="bold" />
            </span>
          </header>

          <div className="flex flex-col gap-0.5">
            <div className="flex items-baseline gap-2">
              <span className="font-display text-3xl sm:text-[34px] leading-none font-semibold text-fg-primary tabular-nums">
                {credentials.totalItems}
              </span>
              <span className="font-mono text-xs text-fg-secondary">credentials</span>
            </div>
            <h2 className="text-sm text-fg-secondary">Credentials &amp; 2FA</h2>
          </div>

          <footer className="flex items-center justify-between border-t border-default pt-2.5 gap-2 font-mono text-[11px] tabular-nums">
            <span className="inline-flex items-center gap-1 text-secondary">
              <ShieldCheck size={11} />
              {credentials.totalPasswords} {credentials.totalPasswords === 1 ? 'Password' : 'Passwords'}
            </span>
            <span className="text-fg-secondary">
              {credentials.totalTokens} {credentials.totalTokens === 1 ? '2FA Token' : '2FA Tokens'}
            </span>
          </footer>
        </article>

        {/* Web Card 4: Encrypted Notes */}
        <article
          onClick={() => onNavigate?.('notes')}
          className="group h-full bg-surface-low border border-default rounded-lg p-4 flex flex-col justify-between gap-3 hover:border-strong transition-colors duration-100 cursor-pointer"
        >
          <header className="flex items-center justify-between gap-2">
            <span className="w-8 h-8 rounded-md bg-surface-container border border-default flex items-center justify-center text-tertiary">
              <NotePencil size={16} weight="duotone" />
            </span>
            <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-tertiary group-hover:text-fg-primary transition-colors duration-100">
              Open Notes
              <ArrowUpRight size={12} weight="bold" />
            </span>
          </header>

          <div className="flex flex-col gap-0.5">
            <div className="flex items-baseline gap-2">
              <span className="font-display text-3xl sm:text-[34px] leading-none font-semibold text-fg-primary tabular-nums">
                {notes.totalNotes}
              </span>
              <span className="font-mono text-xs text-fg-secondary">documents</span>
            </div>
            <h2 className="text-sm text-fg-secondary">Encrypted Notes</h2>
          </div>

          <footer className="flex items-center justify-between border-t border-default pt-2.5 gap-2 font-mono text-[11px] tabular-nums">
            <span className="inline-flex items-center gap-1 text-tertiary">
              <FolderSimple size={11} />
              {notes.totalFolders} Folders
            </span>
            <span className="text-fg-secondary">
              {notes.pinnedNotes > 0 ? `${notes.pinnedNotes} Pinned` : 'Client AES-256'}
            </span>
          </footer>
        </article>
      </div>
    </>
  );
};
