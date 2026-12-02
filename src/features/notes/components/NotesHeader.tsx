import React from 'react';
import {
  CornersOut,
  FolderPlus,
  MagnifyingGlass,
  Plus,
  X,
} from '@phosphor-icons/react';

interface NotesHeaderProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onCreateNote: () => void;
  onCreateFolder: () => void;
  onOpenFullViewCanvas?: () => void;
  totalNotesCount: number;
}

export const NotesHeader: React.FC<NotesHeaderProps> = ({
  searchQuery,
  onSearchChange,
  onCreateNote,
  onCreateFolder,
  onOpenFullViewCanvas,
  totalNotesCount,
}) => {
  return (
    <header className="flex flex-col md:flex-row md:items-center md:justify-between gap-2.5 bg-surface-low border border-default rounded-lg p-3">
      {/* Title & Pill */}
      <div className="flex items-center gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-display text-lg sm:text-xl font-semibold tracking-tight text-fg-primary">
              My Notes
            </h1>
            <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded-sm bg-surface-container border border-default text-primary tabular-nums">
              {totalNotesCount} {totalNotesCount === 1 ? 'note' : 'notes'}
            </span>
          </div>
          <p className="text-xs text-fg-secondary mt-0.5">
            Encrypted vault notes, formatted checklists, and folder organization.
          </p>
        </div>
      </div>

      {/* Center/Search Bar */}
      <div className="flex-1 max-w-md w-full relative">
        <div className="relative flex items-center">
          <MagnifyingGlass
            size={15}
            weight="bold"
            className="absolute left-3 text-fg-muted pointer-events-none"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search notes, checklists, tags..."
            className="w-full rounded-md border border-default bg-surface-container hover:bg-surface-high focus:bg-surface-lowest pl-9 pr-8 py-2 text-xs text-fg-primary placeholder:text-fg-placeholder transition-colors focus:outline-none focus:border-primary"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="absolute right-2.5 text-fg-muted hover:text-fg-primary p-0.5 rounded cursor-pointer"
            >
              <X size={12} weight="bold" />
            </button>
          )}
        </div>
      </div>

      {/* Action Buttons: New Folder, Full Canvas & New Note */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onCreateFolder}
          className="inline-flex items-center gap-1.5 rounded-md border border-default bg-surface-container hover:bg-surface-high text-fg-secondary hover:text-fg-primary px-3 py-2 text-xs font-semibold transition-colors cursor-pointer"
        >
          <FolderPlus size={15} weight="duotone" className="text-secondary" />
          <span>New Folder</span>
        </button>

        {onOpenFullViewCanvas && (
          <button
            type="button"
            onClick={onOpenFullViewCanvas}
            title="Open Full Screen Note Canvas"
            className="inline-flex items-center gap-1.5 rounded-md border border-default bg-surface-container hover:bg-surface-high text-fg-secondary hover:text-fg-primary px-3 py-2 text-xs font-semibold transition-colors cursor-pointer"
          >
            <CornersOut size={15} weight="duotone" className="text-tertiary" />
            <span className="hidden sm:inline">Full Canvas</span>
          </button>
        )}

        <button
          type="button"
          onClick={onCreateNote}
          className="group inline-flex items-center gap-1.5 rounded-md bg-primary hover:bg-primary-container text-on-primary px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer"
        >
          <Plus
            size={14}
            weight="bold"
            className="transition-transform group-hover:rotate-90"
          />
          <span>New Note</span>
        </button>
      </div>
    </header>
  );
};
