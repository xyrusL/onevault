import React, { useEffect, useRef, useState } from 'react';
import { Power, Warning } from '@phosphor-icons/react';
import {
  BaseModal,
  ModalAlert,
  ModalButton,
  ModalSection,
} from '../../components/modals';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { PortalMobileNav } from './components/PortalMobileNav';
import { PortalSidebar } from './components/PortalSidebar';
import { PortalTopbar } from './components/PortalTopbar';
import { PortalSectionId } from './types/portal-navigation.types';
import { preferencesService } from '../../../features/settings/services/preferences.service';

interface PortalLayoutProps {
  activeSection: PortalSectionId;
  onSelectSection: (section: PortalSectionId) => void;
  userEmail: string;
  onSignOut: () => void;
  children: React.ReactNode;
}

export const PortalLayout: React.FC<PortalLayoutProps> = ({
  activeSection,
  onSelectSection,
  userEmail,
  onSignOut,
  children,
}) => {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isConfirmSignOutOpen, setIsConfirmSignOutOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [autoLockMinutes, setAutoLockMinutes] = useState<number>(
    () => preferencesService.getPreferences().autoLockMinutes
  );

  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const onPrefChange = () => {
      setAutoLockMinutes(preferencesService.getPreferences().autoLockMinutes);
    };
    window.addEventListener('onevault-preferences-updated', onPrefChange);
    return () => window.removeEventListener('onevault-preferences-updated', onPrefChange);
  }, []);

  // Inactivity auto-lock enforcement
  useEffect(() => {
    if (!autoLockMinutes || autoLockMinutes <= 0) return;

    const timeoutMs = autoLockMinutes * 60 * 1000;
    let timerId: number | null = null;

    const resetTimer = () => {
      if (timerId !== null) window.clearTimeout(timerId);
      timerId = window.setTimeout(() => {
        onSignOut();
      }, timeoutMs);
    };

    resetTimer();
    const events: Array<keyof WindowEventMap> = [
      'mousemove',
      'mousedown',
      'keydown',
      'touchstart',
      'scroll',
    ];
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));

    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [autoLockMinutes, onSignOut]);

  useEffect(() => {
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
  }, [activeSection]);

  // Global ⌘K / Ctrl+K shortcut for quick search
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleToggleCollapse = () => {
    setIsSidebarCollapsed((prev) => !prev);
  };

  const handleOpenSignOutModal = () => {
    setIsConfirmSignOutOpen(true);
  };

  const handleConfirmSignOut = () => {
    setIsConfirmSignOutOpen(false);
    onSignOut();
  };

  const isViewportLocked = activeSection === 'passwords' || activeSection === 'mail';

  return (
    <div className="relative flex h-screen w-full overflow-hidden bg-canvas text-fg-primary">
      {/* Desktop Collapsible Sidebar (Hidden on Mobile) */}
      <div className="hidden md:flex shrink-0">
        <PortalSidebar
          activeSection={activeSection}
          onSelectSection={onSelectSection}
          isCollapsed={isSidebarCollapsed}
          onToggleCollapse={handleToggleCollapse}
          onSignOut={handleOpenSignOutModal}
        />
      </div>

      {/* Main Content Area — optimized for desktop and mobile */}
      <div className="relative z-10 flex flex-1 flex-col min-w-0 min-h-0 transition-all duration-200">
        <PortalTopbar
          activeSection={activeSection}
          userEmail={userEmail}
          autoLockMinutes={autoLockMinutes}
          isSidebarCollapsed={isSidebarCollapsed}
          onToggleCollapse={handleToggleCollapse}
          onOpenSearch={() => setIsSearchOpen(true)}
          onOpenSettings={() => onSelectSection('settings')}
          onSignOut={handleOpenSignOutModal}
        />

        {/* Content area: Passwords & Mail lock to viewport so only their internal panels scroll */}
        <main
          ref={mainRef}
          className={`flex-1 min-h-0 flex flex-col ${
            isViewportLocked ? 'overflow-hidden' : 'overflow-y-auto'
          }`}
        >
          <div
            className={`portal-content-shell w-full flex flex-col ${
              isViewportLocked ? 'flex-1 min-h-0' : 'min-h-full shrink-0'
            }`}
          >
            {children}
          </div>
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (Visible only on mobile devices) */}
      <PortalMobileNav
        activeSection={activeSection}
        onSelectSection={onSelectSection}
      />

      {/* Global Quick Search Modal (⌘K) */}
      <GlobalSearchModal
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        onSelectSection={onSelectSection}
      />

      {/* Sign Out Confirmation Modal */}
      <BaseModal
        isOpen={isConfirmSignOutOpen}
        onClose={() => setIsConfirmSignOutOpen(false)}
        title="Sign Out"
        subtitle="End your current session"
        iconTone="error"
        icon={<Power size={17} weight="bold" />}
        footer={
          <>
            <ModalButton variant="secondary" onClick={() => setIsConfirmSignOutOpen(false)}>
              Cancel
            </ModalButton>
            <ModalButton variant="danger" onClick={handleConfirmSignOut}>
              <Power size={14} weight="bold" />
              Sign Out
            </ModalButton>
          </>
        }
      >
        <div className="space-y-3">
          <ModalAlert tone="warning" icon={<Warning size={17} weight="fill" />}>
            You will need to sign in again to access your vault.
          </ModalAlert>
          <ModalSection className="text-xs text-fg-secondary">
            Account: <span className="font-mono text-fg-primary font-medium">{userEmail}</span>
          </ModalSection>
        </div>
      </BaseModal>
    </div>
  );
};
