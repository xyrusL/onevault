import React from 'react';
import { NotePencil, Plus, PushPin } from '@phosphor-icons/react';
import type { PortalSectionId } from '../../../shared/layouts/portal-layout';
import { formatRelativeTime } from '../../passwords/utils/password-strength.utils';
import type { DashboardNotesStats } from '../types/dashboard.types';

interface DashboardNotesCardProps {
  notes: DashboardNotesStats;
  searchQuery?: string;
  onNavigate?: (section: PortalSectionId) => void;
}

export const DashboardNotesCard: React.FC<DashboardNotesCardProps> = ({
  notes,
  searchQuery = '',
  onNavigate,
}) => {
  const q = searchQuery.trim().toLowerCase();
  const filteredNotes = q
    ? notes.recentNotes.filter(
        (n) =>
          (n.title || '').toLowerCase().includes(q) ||
          (n.folderName || '').toLowerCase().includes(q)
      )
    : notes.recentNotes;

  if (notes.totalNotes === 0) {
    return (
      <section className="h-full rounded-lg border border-default bg-surface-low p-4 flex flex-col justify-between gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-sans text-sm font-semibold text-fg-primary">
            Notes &amp; Knowledge
          </h2>
          <span className="font-mono text-xs text-fg-muted tabular-nums">
            0 notes · 0 folders
          </span>
        </div>
        <div className="flex flex-1 flex-col items-center justify-center gap-2 py-4 text-center">
          <NotePencil size={20} weight="duotone" className="text-fg-muted" />
          <p className="text-xs text-fg-muted">No encrypted notes stored yet.</p>
          <button
            type="button"
            onClick={() => onNavigate?.('notes')}
            className="inline-flex items-center gap-1 rounded-md border border-default bg-surface-container hover:bg-surface-high px-2.5 py-1 text-xs font-semibold text-fg-primary cursor-pointer"
          >
            <Plus size={12} weight="bold" className="text-primary" />
            <span>New note</span>
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="h-full rounded-lg border border-default bg-surface-low p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-sans text-sm font-semibold text-fg-primary">
          Notes &amp; Knowledge
        </h2>
        <div className="flex items-center gap-3 font-mono text-xs text-fg-secondary tabular-nums">
          <span>{notes.totalNotes} total</span>
          <span>{notes.totalFolders} folders</span>
          <span className="inline-flex items-center gap-1 text-tertiary">
            <PushPin size={11} weight="fill" />
            {notes.pinnedNotes} pinned
          </span>
        </div>
      </div>

      {filteredNotes.length === 0 ? (
        <div className="py-4 text-center text-xs text-fg-muted">
          No notes match &ldquo;{searchQuery}&rdquo;
        </div>
      ) : (
        <div className="divide-y divide-subtle">
          {filteredNotes.slice(0, 4).map((note) => (
          <button
            key={note.id}
            type="button"
            onClick={() => onNavigate?.('notes')}
            className="w-full flex items-center justify-between gap-2 py-1.5 text-left hover:bg-surface-container/50 rounded px-1 -mx-1 transition-colors cursor-pointer"
          >
            <div className="min-w-0">
              <div className="font-sans text-xs font-medium text-fg-primary truncate">
                {note.title || 'Untitled Note'}
              </div>
              {note.folderName && (
                <div className="font-mono text-[11px] text-fg-muted truncate">
                  {note.folderName}
                </div>
              )}
            </div>
            <span className="font-mono text-[11px] text-fg-muted shrink-0">
              {formatRelativeTime(note.updatedAt)}
            </span>
          </button>
          ))}
        </div>
      )}
    </section>
  );
};
