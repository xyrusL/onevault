import React, { useEffect, useRef, useState } from 'react';
import { Power, Warning } from '@phosphor-icons/react';
import {
  BaseModal,
  ModalAlert,
  ModalButton,
  ModalSection,
} from '../../components/modals';
import { PortalMobileNav } from './components/PortalMobileNav';
import { PortalSidebar } from './components/PortalSidebar';
import { PortalTopbar } from './components/PortalTopbar';
import { PortalSectionId } from './types/portal-navigation.types';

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
  const [isFullView, setIsFullView] = useState(false);
  const [isConfirmSignOutOpen, setIsConfirmSignOutOpen] = useState(false);
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
  }, [activeSection]);

  const handleToggleCollapse = () => {
    if (isFullView) {
      setIsFullView(false);
      setIsSidebarCollapsed(false);
      return;
    }
    setIsSidebarCollapsed((prev) => !prev);
  };

  const handleToggleFullView = () => {
    setIsFullView((prev) => !prev);
  };

  const handleOpenSignOutModal = () => {
    setIsConfirmSignOutOpen(true);
  };

  const handleConfirmSignOut = () => {
    setIsConfirmSignOutOpen(false);
    onSignOut();
  };

  return (
    <div className="relative flex h-screen w-full overflow-hidden bg-canvas text-fg-primary">
      {/* Desktop Collapsible Sidebar (Hidden on Mobile) */}
      {!isFullView && (
        <div className="hidden md:flex shrink-0">
          <PortalSidebar
            activeSection={activeSection}
            onSelectSection={onSelectSection}
            isCollapsed={isSidebarCollapsed}
            onToggleCollapse={handleToggleCollapse}
            onSignOut={handleOpenSignOutModal}
          />
        </div>
      )}

      {/* Main Content Area — optimized for desktop and mobile */}
      <div className="relative z-10 flex flex-1 flex-col min-w-0 transition-all duration-200">
        <PortalTopbar
          activeSection={activeSection}
          userEmail={userEmail}
          isSidebarCollapsed={isSidebarCollapsed}
          isFullView={isFullView}
          onToggleCollapse={handleToggleCollapse}
          onToggleFullView={handleToggleFullView}
          onSignOut={handleOpenSignOutModal}
        />

        {/* Content area: uniform minimal 1-gap padding; pb-16 on mobile clears the bottom dock */}
        <main ref={mainRef} className="flex-1 flex flex-col overflow-y-auto p-2.5 sm:p-3 pb-16 md:pb-3">
          <div className="max-w-[1440px] w-full mx-auto flex-1 flex flex-col">{children}</div>
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (Visible only on mobile devices) */}
      <PortalMobileNav
        activeSection={activeSection}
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

