import React from 'react';
import {
  LockSimple,
  MagnifyingGlass,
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
  autoLockMinutes?: number;
  isSidebarCollapsed: boolean;
  onToggleCollapse: () => void;
  onOpenSearch: () => void;
  onOpenSettings?: () => void;
  onSignOut?: () => void;
}

export const PortalTopbar: React.FC<PortalTopbarProps> = ({
  activeSection,
  userEmail,
  autoLockMinutes = 15,
  isSidebarCollapsed,
  onToggleCollapse,
  onOpenSearch,
  onOpenSettings,
  onSignOut,
}) => {
  const activeItem = PORTAL_NAV_ITEMS.find((i) => i.id === activeSection);

  return (
    <header className="relative z-10 flex h-12 shrink-0 items-center justify-between border-b border-default bg-surface-lowest px-3.5 lg:px-5">
      <div className="flex items-center gap-2">
        {/* Mobile Brand Logo & App Header */}
        <div className="md:hidden flex items-center gap-2 mr-1">
          <OneVaultLogo size="sm" />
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

        <div className="hidden md:block h-4 w-px bg-default mx-0.5" />

        {/* Desktop Section Title */}
        <span className="hidden md:inline font-sans text-sm font-semibold tracking-tight text-fg-primary">
          {activeItem?.label ?? 'Dashboard'}
        </span>
      </div>

      <div className="flex items-center gap-1.5">
        {/* Global Search (⌘K) */}
        <button
          type="button"
          onClick={onOpenSearch}
          title="Quick Search (⌘K / Ctrl+K)"
          aria-label="Open quick search"
          className="inline-flex items-center gap-1.5 h-7 rounded-md border border-default bg-surface-container hover:bg-surface-high px-2 text-xs text-fg-secondary hover:text-fg-primary transition-colors cursor-pointer"
        >
          <MagnifyingGlass size={13} weight="bold" />
          <span className="hidden sm:inline font-sans">Search</span>
          <kbd className="hidden sm:inline-flex items-center rounded bg-surface-lowest border border-default px-1 py-0 font-mono text-[10px] text-fg-muted">
            ⌘K
          </kbd>
        </button>

        <span className="hidden lg:inline-flex items-center gap-1.5 rounded-md bg-surface-container border border-default px-2.5 py-1 font-mono text-xs text-fg-primary truncate max-w-52">
          <span className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" />
          <span className="truncate">{userEmail}</span>
        </span>

        {autoLockMinutes > 0 && onOpenSettings && (
          <button
            type="button"
            onClick={onOpenSettings}
            title={`Auto-lock after ${autoLockMinutes}m (configure in Settings)`}
            className="hidden sm:inline-flex items-center gap-1 h-7 rounded-md bg-surface-container border border-default hover:bg-surface-high px-2 font-mono text-xs text-fg-secondary hover:text-fg-primary transition-colors cursor-pointer"
          >
            <LockSimple size={12} className="text-primary" />
            <span>{autoLockMinutes === 60 ? '1h' : `${autoLockMinutes}m`}</span>
          </button>
        )}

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
