import React from 'react';
import {
  FolderSimple,
  Key,
  NotePencil,
  ShieldCheck,
} from '@phosphor-icons/react';
import type {
  DashboardCredentialsStats,
  DashboardNotesStats,
} from '../types/dashboard.types';
import type { PortalSectionId } from '../../../shared/layouts/portal-layout';

interface NotesAndSecurityCardsProps {
  notes: DashboardNotesStats;
  credentials: DashboardCredentialsStats;
  onNavigate?: (section: PortalSectionId) => void;
}

const COLOR_MAP: Record<string, { label: string; bg: string }> = {
  default: { label: 'Slate', bg: '#71717a' },
  coral: { label: 'Coral', bg: '#f87171' },
  peach: { label: 'Peach', bg: '#fb923c' },
  sand: { label: 'Sand', bg: '#facc15' },
  mint: { label: 'Mint', bg: '#4ade80' },
  sage: { label: 'Sage', bg: '#2dd4bf' },
  sky: { label: 'Sky', bg: '#38bdf8' },
  lavender: { label: 'Lavender', bg: '#a78bfa' },
  blush: { label: 'Blush', bg: '#f472b6' },
  yellow: { label: 'Yellow', bg: '#eab308' },
  purple: { label: 'Purple', bg: '#9333ea' },
  blue: { label: 'Blue', bg: '#2563eb' },
};

export const NotesAndSecurityCards: React.FC<NotesAndSecurityCardsProps> = ({
  notes,
  credentials,
  onNavigate,
}) => {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 items-stretch">
      {/* 1. Notes & Knowledge Categorization */}
      <article className="h-full bg-surface-low border border-default rounded-lg p-4 flex flex-col justify-between gap-4">
        <div>
          <header className="flex items-center justify-between gap-2 pb-3 border-b border-default">
            <div className="flex items-center gap-2">
              <NotePencil size={17} weight="duotone" className="text-tertiary shrink-0" />
              <h2 className="font-display text-[15px] font-semibold text-fg-primary">
                Notes &amp; Knowledge Categorization
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate?.('notes')}
              className="text-[11px] font-semibold text-tertiary hover:text-fg-primary transition-colors duration-100 cursor-pointer"
            >
              Open Notes ↗
            </button>
          </header>

          <div className="grid grid-cols-3 gap-2 mt-3">
            <div className="bg-surface-container border border-default rounded-md p-2.5 text-center flex flex-col gap-0.5">
              <span className="text-[10px] text-fg-secondary uppercase tracking-wider font-semibold">
                TOTAL NOTES
              </span>
              <span className="font-display text-lg font-semibold text-fg-primary tabular-nums">
                {notes.totalNotes}
              </span>
            </div>
            <div className="bg-surface-container border border-default rounded-md p-2.5 text-center flex flex-col gap-0.5">
              <span className="text-[10px] text-fg-secondary uppercase tracking-wider font-semibold">
                FOLDERS
              </span>
              <span className="font-display text-lg font-semibold text-secondary tabular-nums">
                {notes.totalFolders}
              </span>
            </div>
            <div className="bg-surface-container border border-default rounded-md p-2.5 text-center flex flex-col gap-0.5">
              <span className="text-[10px] text-fg-secondary uppercase tracking-wider font-semibold">
                PINNED
              </span>
              <span className="font-display text-lg font-semibold text-tertiary tabular-nums">
                {notes.pinnedNotes}
              </span>
            </div>
          </div>

          {notes.colorBreakdown.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              {notes.colorBreakdown.map((item) => {
                const conf = COLOR_MAP[item.color] ?? {
                  label: item.color,
                  bg: '#85948B',
                };
                return (
                  <span
                    key={item.color}
                    className="inline-flex items-center gap-1.5 rounded-sm border border-default bg-surface-container px-2 py-0.5 text-[11px] text-fg-primary"
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: conf.bg }}
                    />
                    <span className="capitalize">{conf.label}</span>
                    <span className="font-mono text-[10px] text-fg-muted tabular-nums">
                      ({item.count})
                    </span>
                  </span>
                );
              })}
            </div>
          )}
        </div>

        <footer className="border-t border-default pt-2.5 space-y-1.5">
          {notes.recentNotes.length === 0 ? (
            <div className="flex items-center justify-between">
              <span className="text-xs text-fg-secondary">Recently Updated Notes</span>
              <span className="font-mono text-[11px] text-fg-muted">No notes created yet</span>
            </div>
          ) : (
            notes.recentNotes.slice(0, 3).map((note) => (
              <div
                key={note.id}
                onClick={() => onNavigate?.('notes')}
                className="flex items-center justify-between text-xs p-1.5 rounded-md hover:bg-surface-container transition-colors duration-100 cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{
                      backgroundColor: COLOR_MAP[note.color]?.bg ?? '#85948B',
                    }}
                  />
                  <span className="font-medium text-fg-primary truncate">
                    {note.title}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 font-mono text-[11px] text-fg-muted shrink-0">
                  {note.folderName && (
                    <span className="inline-flex items-center gap-1 rounded-sm bg-surface-container border border-default px-1.5 py-0.5 text-[10px]">
                      <FolderSimple size={10} />
                      {note.folderName}
                    </span>
                  )}
                  <span className="tabular-nums">
                    {new Date(note.updatedAt).toLocaleDateString([], {
                      month: 'short',
                      day: 'numeric',
                    })}
                  </span>
                </div>
              </div>
            ))
          )}
        </footer>
      </article>

      {/* 2. Credentials & 2FA Security */}
      <article className="h-full bg-surface-low border border-default rounded-lg p-4 flex flex-col justify-between gap-4">
        <div>
          <header className="flex items-center justify-between gap-2 pb-3 border-b border-default">
            <div className="flex items-center gap-2">
              <ShieldCheck size={17} weight="duotone" className="text-secondary shrink-0" />
              <h2 className="font-display text-[15px] font-semibold text-fg-primary">
                Credentials &amp; 2FA Security
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate?.('passwords')}
              className="text-[11px] font-semibold text-secondary hover:text-fg-primary transition-colors duration-100 cursor-pointer"
            >
              Open Vault ↗
            </button>
          </header>

          <div className="grid grid-cols-3 gap-2 mt-3">
            <div className="bg-surface-container border border-default rounded-md p-2.5 text-center flex flex-col gap-0.5">
              <span className="text-[10px] text-fg-secondary uppercase tracking-wider font-semibold">
                PASSWORDS
              </span>
              <span className="font-display text-lg font-semibold text-fg-primary tabular-nums">
                {credentials.totalPasswords}
              </span>
            </div>
            <div className="bg-surface-container border border-default rounded-md p-2.5 text-center flex flex-col gap-0.5">
              <span className="text-[10px] text-fg-secondary uppercase tracking-wider font-semibold">
                2FA TOKENS
              </span>
              <span className="font-display text-lg font-semibold text-secondary tabular-nums">
                {credentials.totalTokens}
              </span>
            </div>
            <div className="bg-surface-container border border-default rounded-md p-2.5 text-center flex flex-col gap-0.5">
              <span className="text-[10px] text-fg-secondary uppercase tracking-wider font-semibold">
                2FA LINKED
              </span>
              <span className="font-display text-lg font-semibold text-primary tabular-nums">
                {credentials.linkedTwoFactor}
              </span>
            </div>
          </div>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-default pt-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {credentials.topServices.length === 0 ? (
              <span className="font-mono text-[11px] text-fg-muted">
                No credentials or 2FA enrolled
              </span>
            ) : (
              credentials.topServices.map((item) => (
                <span
                  key={`${item.type}-${item.name}`}
                  className="inline-flex items-center gap-1 rounded-sm bg-surface-container border border-default px-2 py-0.5 font-mono text-[11px] text-fg-primary"
                >
                  <Key size={11} className="text-fg-secondary" />
                  <span>{item.name}</span>
                  <span className="text-fg-muted tabular-nums">({item.count})</span>
                </span>
              ))
            )}
          </div>
          <div className="flex items-center gap-3 font-mono text-[11px]">
            <span className="text-primary">AES-256 &amp; TOTP</span>
            <span className="text-secondary">Edge Guarded</span>
          </div>
        </footer>
      </article>
    </div>
  );
};
