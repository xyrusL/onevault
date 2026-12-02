import React from 'react';
import { ShieldCheck, Database, GearSix } from '@phosphor-icons/react';
import type { SettingsTabId } from '../types/settings.types';

interface SettingsHeaderProps {
  activeTab: SettingsTabId;
  onTabChange: (tab: SettingsTabId) => void;
}

export const SettingsHeader: React.FC<SettingsHeaderProps> = ({
  activeTab,
  onTabChange,
}) => {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-default pb-3">
      <div className="flex items-center gap-2.5">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-on-primary border border-primary/40 text-primary">
          <GearSix size={20} weight="duotone" />
        </div>
        <div>
          <h1 className="font-display text-lg sm:text-xl font-semibold tracking-tight text-fg-primary">
            Settings
          </h1>
          <p className="font-mono text-xs text-fg-secondary">
            Account credentials, security verification, and vault backup &amp; migration.
          </p>
        </div>
      </div>

      {/* Tab Switcher Pills */}
      <div className="grid grid-cols-2 sm:inline-flex sm:w-auto items-center p-1 rounded-md bg-surface-lowest border border-default shrink-0">
        <button
          type="button"
          onClick={() => onTabChange('account')}
          className={`flex items-center justify-center gap-2 px-3 sm:px-3.5 py-1.5 text-xs font-semibold rounded-sm transition-colors duration-100 cursor-pointer ${
            activeTab === 'account'
              ? 'bg-fg-primary text-canvas'
              : 'text-fg-secondary hover:text-fg-primary hover:bg-surface-high'
          }`}
        >
          <ShieldCheck size={15} weight={activeTab === 'account' ? 'fill' : 'regular'} />
          <span className="truncate">Account &amp; Security</span>
        </button>

        <button
          type="button"
          onClick={() => onTabChange('backup-import')}
          className={`flex items-center justify-center gap-2 px-3 sm:px-3.5 py-1.5 text-xs font-semibold rounded-sm transition-colors duration-100 cursor-pointer ${
            activeTab === 'backup-import'
              ? 'bg-fg-primary text-canvas'
              : 'text-fg-secondary hover:text-fg-primary hover:bg-surface-high'
          }`}
        >
          <Database size={15} weight={activeTab === 'backup-import' ? 'fill' : 'regular'} />
          <span className="truncate">Backup &amp; Import</span>
        </button>
      </div>
    </div>
  );
};
