import React, { useCallback, useEffect, useState } from 'react';
import type { PortalSectionId } from '../../shared/layouts/portal-layout';
import { authService } from '../auth';
import { SettingsHeader } from './components/SettingsHeader';
import {
  AccountSection,
  BackupRestoreSection,
  DangerZoneSection,
  PreferencesSection,
  SecuritySection,
  SiteConnectionSection,
} from './components/sections';
import { settingsService } from './services/settings.service';
import type { AdminAccount, SettingsSectionId, VaultStats } from './types/settings.types';

interface SettingsViewProps {
  onNavigate?: (section: PortalSectionId) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({ onNavigate: _onNavigate }) => {
  const [activeSection, setActiveSection] = useState<SettingsSectionId>('account');
  const [account, setAccount] = useState<AdminAccount | null>(
    () => settingsService.getCachedAccount()
  );
  const [isLoadingAccount, setIsLoadingAccount] = useState(
    () => settingsService.getCachedAccount() === null
  );
  const [stats, setStats] = useState<VaultStats | null>(
    () => settingsService.getCachedVaultStats()
  );
  const [isLoadingStats, setIsLoadingStats] = useState(
    () => settingsService.getCachedVaultStats() === null
  );

  const loadAccount = useCallback(async () => {
    try {
      if (settingsService.getCachedAccount() === null) {
        setIsLoadingAccount(true);
      }
      const data = await settingsService.getAccount();
      setAccount(data);

      const currentSession = authService.getSession();
      if (currentSession && currentSession.email !== data.email) {
        authService.saveSession({
          ...currentSession,
          email: data.email,
        });
      }
    } catch {
      // ignore; AccountSection shows fallback message
    } finally {
      setIsLoadingAccount(false);
    }
  }, []);

  const loadStats = useCallback(async (forceShowLoading = false) => {
    try {
      if (forceShowLoading || settingsService.getCachedVaultStats() === null) {
        setIsLoadingStats(true);
      }
      const data = await settingsService.getVaultStats();
      setStats(data);
    } catch {
      // ignore stats fetch failure
    } finally {
      setIsLoadingStats(false);
    }
  }, []);

  useEffect(() => {
    void loadAccount();
    void loadStats();
  }, [loadAccount, loadStats]);

  return (
    <section className="flex-1 flex flex-col gap-3 w-full">
      <SettingsHeader
        activeSection={activeSection}
        onSelectSection={setActiveSection}
      />

      {activeSection === 'account' ? (
        <div className="flex flex-col gap-3">
          <AccountSection
            account={account}
            isLoading={isLoadingAccount}
            totalRecords={stats?.total ?? 0}
            onAccountUpdated={loadAccount}
          />

          <SecuritySection
            account={account}
            onAccountUpdated={loadAccount}
          />

          <PreferencesSection />

          <SiteConnectionSection
            totalRecords={stats?.total ?? 0}
            isLoadingStats={isLoadingStats}
          />
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <BackupRestoreSection
            stats={stats}
            isLoadingStats={isLoadingStats}
            onStatsRefresh={() => void loadStats(true)}
          />

          <DangerZoneSection
            totalRecords={stats?.total ?? 0}
            onVaultReset={loadStats}
          />
        </div>
      )}
    </section>
  );
};
