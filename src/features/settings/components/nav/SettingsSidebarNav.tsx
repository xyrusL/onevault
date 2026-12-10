import React from 'react';
import {
  CloudArrowDown,
  UserCircle,
} from '@phosphor-icons/react';
import type { SettingsSectionId } from '../../types/settings.types';

interface NavItem {
  id: SettingsSectionId;
  label: string;
  icon: React.ReactNode;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'account', label: 'Account', icon: <UserCircle size={16} weight="duotone" /> },
  { id: 'data-backup', label: 'Data & Backup', icon: <CloudArrowDown size={16} weight="duotone" /> },
];

interface SettingsSidebarNavProps {
  activeSection: SettingsSectionId;
  onSelectSection: (section: SettingsSectionId) => void;
}

export const SettingsSidebarNav: React.FC<SettingsSidebarNavProps> = ({
  activeSection,
  onSelectSection,
}) => {
  const renderButton = (item: NavItem) => {
    const isActive = activeSection === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => onSelectSection(item.id)}
        className={`flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap md:w-full text-left ${
          isActive
            ? 'bg-surface-container text-fg-primary font-semibold border border-primary/40'
            : 'text-fg-secondary hover:text-fg-primary hover:bg-surface-container/60 border border-transparent'
        }`}
      >
        <span className={isActive ? 'text-primary shrink-0' : 'shrink-0'}>{item.icon}</span>
        <span>{item.label}</span>
      </button>
    );
  };

  return (
    <nav
      aria-label="Settings sections"
      className="w-full md:w-44 lg:w-48 shrink-0 flex md:flex-col gap-1 overflow-x-auto pb-1 md:pb-0"
    >
      <div className="flex md:flex-col gap-1 shrink-0 md:w-full">
        {NAV_ITEMS.map(renderButton)}
      </div>
    </nav>
  );
};
