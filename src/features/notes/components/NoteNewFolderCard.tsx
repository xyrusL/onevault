import React from 'react';
import { FolderPlus } from '@phosphor-icons/react';

interface NoteNewFolderCardProps {
  onClick: () => void;
}

export const NoteNewFolderCard: React.FC<NoteNewFolderCardProps> = ({ onClick }) => {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex flex-col items-center justify-center rounded-lg border-2 border-dashed border-default hover:border-primary bg-surface-low hover:bg-surface-container p-4 transition-colors duration-100 cursor-pointer min-w-36 sm:min-w-44 h-36 text-center"
    >
      <div className="flex h-9 w-9 items-center justify-center rounded-md bg-surface-container group-hover:bg-primary group-hover:text-on-primary border border-default text-fg-secondary transition-colors mb-2">
        <FolderPlus size={18} weight="bold" />
      </div>
      <span className="text-xs font-semibold text-fg-secondary group-hover:text-fg-primary transition-colors">
        New folder
      </span>
    </button>
  );
};
