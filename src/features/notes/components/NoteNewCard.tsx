import React from 'react';
import { NotePencil } from '@phosphor-icons/react';

interface NoteNewCardProps {
  onClick: () => void;
}

export const NoteNewCard: React.FC<NoteNewCardProps> = ({ onClick }) => {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex flex-col items-center justify-center rounded-lg border-2 border-dashed border-default hover:border-primary bg-surface-low hover:bg-surface-container p-6 transition-colors duration-100 cursor-pointer min-h-64 text-center"
    >
      <div className="flex h-10 w-10 items-center justify-center rounded-md bg-surface-container group-hover:bg-primary group-hover:text-on-primary border border-default text-fg-secondary transition-colors mb-2.5">
        <NotePencil size={20} weight="bold" />
      </div>
      <span className="text-xs font-semibold text-fg-secondary group-hover:text-fg-primary transition-colors">
        New Note
      </span>
      <span className="text-[11px] text-fg-muted mt-0.5">
        Click to create
      </span>
    </button>
  );
};
