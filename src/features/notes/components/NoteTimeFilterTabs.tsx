import React from 'react';
import { TimeFilterRange } from '../types/notes.types';

interface NoteTimeFilterTabsProps {
  value: TimeFilterRange;
  onChange: (val: TimeFilterRange) => void;
}

const TABS: { id: TimeFilterRange; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'today', label: 'Todays' },
  { id: 'week', label: 'This Week' },
  { id: 'month', label: 'This Month' },
];

export const NoteTimeFilterTabs: React.FC<NoteTimeFilterTabsProps> = ({
  value,
  onChange,
}) => {
  return (
    <div className="inline-flex items-center gap-1 rounded-md bg-surface-lowest border border-default p-1">
      {TABS.map((tab) => {
        const isActive = value === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            className={`px-3 py-1 text-xs font-semibold rounded-sm transition-colors duration-100 cursor-pointer ${
              isActive
                ? 'bg-fg-primary text-canvas'
                : 'text-fg-secondary hover:text-fg-primary hover:bg-surface-high'
            }`}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
};
