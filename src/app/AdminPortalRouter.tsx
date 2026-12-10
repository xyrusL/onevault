import React, { useState } from 'react';
import { DashboardView } from '../features/dashboard';
import { MailView } from '../features/mail';
import { DomainsView } from '../features/domains';
import { NotesView } from '../features/notes';
import { PasswordsView } from '../features/passwords';
import { SettingsView } from '../features/settings';
import { TwoFactorView } from '../features/two-factor';
import {
  PortalLayout,
  PortalSectionId,
} from '../shared/layouts/portal-layout';

interface AdminPortalRouterProps {
  userEmail: string;
  onSignOut: () => void;
  activeSection?: PortalSectionId;
  onSelectSection?: (section: PortalSectionId) => void;
}

export const AdminPortalRouter: React.FC<AdminPortalRouterProps> = ({
  userEmail,
  onSignOut,
  activeSection: controlledSection,
  onSelectSection: controlledOnSelect,
}) => {
  const [internalSection, setInternalSection] =
    useState<PortalSectionId>('dashboard');

  const activeSection = controlledSection ?? internalSection;
  const handleSelectSection = (section: PortalSectionId) => {
    if (controlledOnSelect) {
      controlledOnSelect(section);
    } else {
      setInternalSection(section);
    }
  };

  const renderActiveFeature = () => {
    switch (activeSection) {
      case 'dashboard':
        return <DashboardView onNavigate={handleSelectSection} />;
      case 'mail':
        return <MailView onNavigate={handleSelectSection} />;
      case 'domains':
      case 'tmail':
        return <DomainsView />;
      case 'two-factor':
        return <TwoFactorView />;
      case 'passwords':
        return <PasswordsView />;
      case 'notes':
        return <NotesView />;
      case 'settings':
        return <SettingsView onNavigate={handleSelectSection} />;
    }
  };

  return (
    <PortalLayout
      activeSection={activeSection}
      onSelectSection={handleSelectSection}
      userEmail={userEmail}
      onSignOut={onSignOut}
    >
      <div key={activeSection} className="animate-portal-view flex-1 min-h-0 h-full flex flex-col">
        {renderActiveFeature()}
      </div>
    </PortalLayout>
  );
};
