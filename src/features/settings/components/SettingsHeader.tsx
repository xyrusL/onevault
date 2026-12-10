import React from 'react';
import { CloudArrowDown, GearSix, UserCircle } from '@phosphor-icons/react';
import type { SettingsSectionId } from '../types/settings.types';

interface SettingsTabItem {
  id: SettingsSectionId;
  label: string;
  icon: React.ReactNode;
}

const SETTINGS_TABS: SettingsTabItem[] = [
  { id: 'account', label: 'Account', icon: <UserCircle size={13} weight="duotone" /> },
  { id: 'data-backup', label: 'Data & Backup', icon: <CloudArrowDown size={13} weight="duotone" /> },
];

interface SettingsHeaderProps {
  activeSection: SettingsSectionId;
  onSelectSection: (section: SettingsSectionId) => void;
}

export const SettingsHeader: React.FC<SettingsHeaderProps> = ({
  activeSection,
  onSelectSection,
}) => {
  return (
    <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-default pb-2.5">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-on-primary border border-primary/40 text-primary">
          <GearSix size={17} weight="duotone" />
        </div>
        <div className="min-w-0">
          <h1 className="font-display text-base font-semibold tracking-tight text-fg-primary leading-tight">
            Settings
          </h1>
          <p className="font-mono text-[11px] text-fg-secondary truncate">
            Account, security, preferences, and backups.
          </p>
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Settings sections"
        className="inline-flex items-center gap-1 bg-surface-lowest border border-default rounded-md p-1 self-start sm:self-auto shrink-0"
      >
        {SETTINGS_TABS.map((tab) => {
          const isActive = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onSelectSection(tab.id)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm font-sans text-xs whitespace-nowrap transition-colors duration-100 cursor-pointer shrink-0 ${
                isActive
                  ? 'bg-fg-primary text-canvas font-semibold'
                  : 'text-fg-secondary font-medium hover:text-fg-primary hover:bg-surface-high'
              }`}
            >
              <span className="shrink-0">{tab.icon}</span>
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>
    </header>
  );
};
