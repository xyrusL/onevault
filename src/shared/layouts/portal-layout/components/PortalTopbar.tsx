import React from 'react';
import {
  CornersIn,
  CornersOut,
  SidebarSimple,
  UserCircle,
} from '@phosphor-icons/react';
import { OneVaultLogo } from '../../../components/brand/OneVaultLogo';
import { ThemeControlPill } from '../../../components/theme-controls/ThemeControlPill';
import { PORTAL_NAV_ITEMS } from '../config/navigation.config';
import { PortalSectionId } from '../types/portal-navigation.types';

interface PortalTopbarProps {
  activeSection: PortalSectionId;
  userEmail: string;
  isSidebarCollapsed: boolean;
  isFullView: boolean;
  onToggleCollapse: () => void;
  onToggleFullView: () => void;
  onSignOut?: () => void;
}

export const PortalTopbar: React.FC<PortalTopbarProps> = ({
  activeSection,
  userEmail,
  isSidebarCollapsed,
  isFullView,
  onToggleCollapse,
  onToggleFullView,
  onSignOut,
}) => {
  const activeItem = PORTAL_NAV_ITEMS.find((i) => i.id === activeSection);

  return (
    <header className="relative z-10 flex h-12 shrink-0 items-center justify-between border-b border-default bg-surface-lowest px-3.5 lg:px-5">
      <div className="flex items-center gap-2">
        {/* Mobile Brand Logo & App Header */}
        <div className="md:hidden flex items-center gap-2 mr-1">
          <span className="w-6.5 h-6.5 rounded-md bg-on-primary border border-primary flex items-center justify-center text-primary shrink-0">
            <OneVaultLogo size="sm" />
          </span>
          <span className="font-display text-sm font-semibold tracking-tight text-fg-primary">
            {activeItem?.label ?? 'OneVault'}
          </span>
        </div>

        {/* Desktop Sidebar Rail Toggle (Hidden on mobile) */}
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden md:inline-flex items-center justify-center w-7 h-7 rounded-md border border-default bg-surface-container text-fg-secondary hover:text-fg-primary hover:bg-surface-high transition-colors duration-100 cursor-pointer"
        >
          <SidebarSimple size={14} weight="duotone" />
        </button>

        {/* Desktop Full View Icon Toggle (Hidden on mobile) */}
        <button
          type="button"
          onClick={onToggleFullView}
          aria-label={isFullView ? 'Exit full view' : 'Enter full view'}
          title={isFullView ? 'Exit full view' : 'Enter full view'}
          className={`hidden md:inline-flex items-center justify-center w-7 h-7 rounded-md border transition-colors duration-100 cursor-pointer ${
            isFullView
              ? 'border-primary bg-on-primary text-primary'
              : 'border-default bg-surface-container text-fg-secondary hover:text-fg-primary hover:bg-surface-high'
          }`}
        >
          {isFullView ? (
            <CornersIn size={14} weight="bold" />
          ) : (
            <CornersOut size={14} weight="bold" />
          )}
        </button>

        <div className="hidden md:block h-4 w-px bg-default mx-0.5" />

        {/* Desktop Section Title */}
        <span className="hidden md:inline font-sans text-sm font-semibold tracking-tight text-fg-primary">
          {activeItem?.label ?? 'Dashboard'}
        </span>
      </div>

      <div className="flex items-center gap-1.5">
        <span className="hidden lg:inline-flex items-center gap-1.5 rounded-md bg-surface-container border border-default px-2.5 py-1 font-mono text-xs text-fg-primary truncate max-w-52">
          <span className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" />
          <span className="truncate">{userEmail}</span>
        </span>

        <ThemeControlPill />

        {/* Mobile Quick Sign-Out Button */}
        {onSignOut && (
          <button
            type="button"
            onClick={onSignOut}
            title="Sign out of OneVault"
            aria-label="Sign out"
            className="md:hidden inline-flex items-center justify-center w-7 h-7 rounded-md border border-default bg-surface-container text-fg-secondary hover:text-error hover:border-error/40 transition-colors cursor-pointer"
          >
            <UserCircle size={15} weight="duotone" />
          </button>
        )}
      </div>
    </header>
  );
};
