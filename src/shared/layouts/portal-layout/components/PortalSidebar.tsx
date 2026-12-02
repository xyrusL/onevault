import React from 'react';
import {
  CaretDoubleLeft,
  CaretDoubleRight,
  UserCircle,
} from '@phosphor-icons/react';
import { OneVaultLogo } from '../../../components/brand/OneVaultLogo';
import { PORTAL_NAV_ITEMS } from '../config/navigation.config';
import { PortalSectionId } from '../types/portal-navigation.types';
import { PortalSidebarItem } from './PortalSidebarItem';

interface PortalSidebarProps {
  activeSection: PortalSectionId;
  onSelectSection: (section: PortalSectionId) => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  onSignOut: () => void;
}

export const PortalSidebar: React.FC<PortalSidebarProps> = ({
  activeSection,
  onSelectSection,
  isCollapsed,
  onToggleCollapse,
  onSignOut,
}) => {
  return (
    <aside
      aria-label="Portal Navigation"
      className={`relative z-30 flex flex-col justify-between bg-surface-lowest border-r border-default transition-all duration-200 select-none shrink-0 ${
        isCollapsed ? 'w-12' : 'w-50'
      }`}
    >
      {/* Top: Custom OneVault Brand Logo + Collapse Button */}
      <div>
        <div
          className={`flex h-12 items-center border-b border-default px-2.5 ${
            isCollapsed ? 'justify-center' : 'justify-between'
          }`}
        >
          <div className="flex items-center gap-2 overflow-hidden">
            <span className="w-6.5 h-6.5 rounded-md bg-on-primary border border-primary flex items-center justify-center text-primary shrink-0">
              <OneVaultLogo size="sm" />
            </span>
            {!isCollapsed && (
              <span className="font-display text-md font-semibold tracking-tight text-fg-primary truncate">
                OneVault
              </span>
            )}
          </div>

          {!isCollapsed && (
            <button
              type="button"
              onClick={onToggleCollapse}
              title="Collapse sidebar"
              aria-label="Collapse sidebar"
              className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-surface-container border border-default text-fg-secondary hover:text-fg-primary hover:bg-surface-high transition-colors duration-100 cursor-pointer"
            >
              <CaretDoubleLeft size={13} weight="bold" />
            </button>
          )}
        </div>

        {/* Navigation Links */}
        <nav aria-label="Main navigation" className="p-2 space-y-0.5">
          {PORTAL_NAV_ITEMS.map((item) => (
            <PortalSidebarItem
              key={item.id}
              item={item}
              isActive={activeSection === item.id}
              isCollapsed={isCollapsed}
              onSelect={() => onSelectSection(item.id)}
            />
          ))}
        </nav>
      </div>

      {/* Bottom: Expand Toggle & Sign Out with Hover Effects + Tooltips */}
      <div className="p-2 border-t border-default space-y-0.5">
        {isCollapsed && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Expand sidebar"
            className="group relative flex w-full items-center justify-center rounded-md border border-transparent p-1.5 text-fg-secondary hover:bg-surface-container hover:text-fg-primary hover:border-default transition-colors duration-100 cursor-pointer"
          >
            <CaretDoubleRight size={14} weight="bold" />
            <span className="pointer-events-none absolute left-[calc(100%+10px)] top-1/2 -translate-y-1/2 z-50 whitespace-nowrap rounded-md bg-surface-low border border-default px-2.5 py-1 text-xs font-medium text-fg-primary shadow-card opacity-0 -translate-x-1.5 transition-all duration-150 group-hover:opacity-100 group-hover:translate-x-0">
              Expand
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={onSignOut}
          className={`group relative flex w-full items-center rounded-md border border-transparent text-fg-secondary hover:bg-surface-container hover:text-error transition-colors duration-100 cursor-pointer ${
            isCollapsed ? 'justify-center p-1.5' : 'gap-2 px-2.5 py-1.5'
          }`}
        >
          <UserCircle size={16} weight="duotone" className="shrink-0" />
          {!isCollapsed && (
            <span className="truncate text-sm font-semibold">
              Sign Out
            </span>
          )}
          {isCollapsed && (
            <span className="pointer-events-none absolute left-[calc(100%+10px)] top-1/2 -translate-y-1/2 z-50 whitespace-nowrap rounded-md bg-surface-low border border-default px-2.5 py-1 text-xs font-medium text-error shadow-card opacity-0 -translate-x-1.5 transition-all duration-150 group-hover:opacity-100 group-hover:translate-x-0">
              Sign Out
            </span>
          )}
        </button>
      </div>
    </aside>
  );
};
