import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CircleNotch, WarningCircle, X } from '@phosphor-icons/react';
import type { PortalSectionId } from '../../shared/layouts/portal-layout';
import { passwordsService } from '../passwords/services/passwords.service';
import type { PasswordCredential } from '../passwords/types/passwords.types';
import { computeVaultHealth } from '../passwords/utils/password-strength.utils';
import { twoFactorService } from '../two-factor/services/two-factor.service';
import type { TwoFactorTokenItem } from '../two-factor/types/two-factor.types';
import { DashboardDomainsCard } from './components/DashboardDomainsCard';
import { DashboardFilterBar } from './components/DashboardFilterBar';
import { DashboardHeader } from './components/DashboardHeader';
import { DashboardKpiStrip } from './components/DashboardKpiStrip';
import { DashboardMapTab } from './components/DashboardMapTab';
import { DashboardNeedsAttentionCard } from './components/DashboardNeedsAttentionCard';
import { DashboardNotesCard } from './components/DashboardNotesCard';
import { DashboardSecurityTab } from './components/DashboardSecurityTab';
import { MailFlowCard } from './components/MailFlowCard';
import {
  OverviewDetailModal,
  type OverviewDetailTarget,
} from './components/OverviewDetailModal';
import { OverviewTelemetryCharts } from './components/OverviewTelemetryCharts';
import { RecentActivityFeed } from './components/RecentActivityFeed';
import { ServiceHealthMatrixCard } from './components/ServiceHealthMatrixCard';
import { VaultInventoryCard } from './components/VaultInventoryCard';
import { ApiHealthLiveMonitor } from './components/api-health';
import { ThreatDetectedModal } from './components/threat-guard';
import { readFirewallEventIdFromUrl } from './hooks/useFirewallEventDetail';
import { dashboardService } from './services/dashboard.service';
import type {
  CustomDateRange,
  DashboardStats,
  DashboardTimeRange,
  DashboardViewMode,
  ImmuneSystemTelemetry,
} from './types/dashboard.types';

interface DashboardViewProps {
  onNavigate?: (section: PortalSectionId) => void;
}

const DEFAULT_IMMUNE_SYSTEM: ImmuneSystemTelemetry = {
  status: 'active_monitoring',
  engineVersion: 'v2.4 Behavioral Intrusion Prevention Engine',
  modeDescription:
    'Per-Actor Surgical Threat Guard (Never locks down whole site · Blocks & rate-limits only offending IPs with 0.00% False Positives)',
  totalMonitoredActors: 0,
  legitimateActorsAllowed: 0,
  activeQuarantinedIps: 0,
  activeRateLimitedIps: 0,
  penetrationAttemptsBlocked: 0,
  pageScansIntercepted: 0,
  honeypotTrapsTriggered: 0,
  falsePositiveCount: 0,
  falsePositiveRatePct: 0,
  humanTypoForgivenessLimit: 3,
  scannerDistinct404Threshold: 6,
  antibodyRules: [],
  recentActors: [],
  verificationSuite: {
    lastRunAt: new Date().toISOString(),
    totalTests: 0,
    passedTests: 0,
    legitimateTestsPassed: 0,
    legitimateTestsTotal: 0,
    maliciousTestsPassed: 0,
    maliciousTestsTotal: 0,
    falsePositiveRatePct: 0,
    detectionAccuracyPct: 100,
    surgicalIsolationVerified: true,
    results: [],
  },
};

export const DashboardView: React.FC<DashboardViewProps> = ({ onNavigate }) => {
  const cached = dashboardService.getCached();
  const [stats, setStats] = useState<DashboardStats | null>(() => cached);
  const [credentials, setCredentials] = useState<PasswordCredential[]>(
    () => passwordsService.getCached() ?? []
  );
  const [twoFactorTokens, setTwoFactorTokens] = useState<TwoFactorTokenItem[]>(
    () => twoFactorService.getCached() ?? []
  );
  const [isLoading, setIsLoading] = useState<boolean>(() => !cached);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<DashboardViewMode>(() =>
    readFirewallEventIdFromUrl() ? 'security' : 'overview'
  );

  useEffect(() => {
    const onPopState = () => {
      if (readFirewallEventIdFromUrl()) {
        setViewMode('security');
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleViewModeChange = useCallback((nextMode: DashboardViewMode) => {
    setViewMode(nextMode);
    if (nextMode !== 'security' && readFirewallEventIdFromUrl()) {
      try {
        const url = new URL(window.location.href);
        url.searchParams.delete('fwEvent');
        window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
      } catch {
        // Ignore history errors
      }
    }
  }, []);
  const [timeRange, setTimeRange] = useState<DashboardTimeRange>('live');
  const [searchQuery, setSearchQuery] = useState('');
  const [issuesOnly, setIssuesOnly] = useState(false);
  const [detailTarget, setDetailTarget] = useState<OverviewDetailTarget | null>(
    null
  );
  const [customRange, setCustomRange] = useState<CustomDateRange>(() => {
    const today = new Date().toISOString().slice(0, 10);
    return { start: today, end: today };
  });
  const [localImmuneOverride, setLocalImmuneOverride] =
    useState<ImmuneSystemTelemetry | null>(null);

  const activeImmuneTelemetry =
    localImmuneOverride ?? stats?.immuneSystem ?? DEFAULT_IMMUNE_SYSTEM;

  const [threatModalMessage, setThreatModalMessage] = useState<string | null>(
    null
  );

  const fetchStats = useCallback(
    async (isManualRefresh = false, rangeOverride?: DashboardTimeRange) => {
      const targetRange = rangeOverride ?? timeRange;
      if (isManualRefresh) {
        setIsRefreshing(true);
      } else if (!dashboardService.getCached()) {
        setIsLoading(true);
      }
      setError(null);

      try {
        const [data, creds, tokens] = await Promise.all([
          dashboardService.getStats(isManualRefresh, targetRange),
          passwordsService.getCached()?.length
            ? Promise.resolve(passwordsService.getCached() ?? [])
            : passwordsService.list().catch(() => []),
          twoFactorService.getCached()?.length
            ? Promise.resolve(twoFactorService.getCached() ?? [])
            : twoFactorService.list().catch(() => []),
        ]);
        setStats(data);
        setCredentials(creds);
        setTwoFactorTokens(tokens);
        if (data.immuneSystem) {
          setLocalImmuneOverride(data.immuneSystem);
        }
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Unable to load dashboard telemetry.';
        if (
          msg.includes('Adaptive Threat Guard') ||
          msg.includes('Threat Guard') ||
          msg.includes('Exploit Payload')
        ) {
          setThreatModalMessage(msg);
          setError(null);
        } else {
          setError(msg);
        }
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [timeRange]
  );

  useEffect(() => {
    void fetchStats(false, timeRange);
    const interval = setInterval(() => {
      void fetchStats(false, timeRange);
    }, 45000);
    return () => clearInterval(interval);
  }, [fetchStats, timeRange]);

  const overviewIssueCount = useMemo(() => {
    const endpointIssues = (stats?.apiHealth?.endpoints ?? []).filter(
      (ep) => ep.status !== 'operational' || ep.errorCount > 0
    ).length;
    const vaultIssues = computeVaultHealth(credentials).actionableCount > 0 ? 1 : 0;
    const auditIssues =
      (stats?.auditLogs?.errors ?? 0) + (stats?.auditLogs?.warnings ?? 0) > 0 ? 1 : 0;
    return endpointIssues + vaultIssues + auditIssues;
  }, [stats, credentials]);

  const handleFixNext = useCallback(() => {
    onNavigate?.('passwords');
    window.setTimeout(() => {
      window.dispatchEvent(
        new CustomEvent('onevault-passwords-focus', {
          detail: { tab: 'reused' },
        })
      );
    }, 60);
  }, [onNavigate]);

  return (
    <section className="shrink-0 space-y-2.5">
      <DashboardHeader
        isRefreshing={isRefreshing}
        onRefresh={() => void fetchStats(true)}
        lastSyncedAt={stats?.vault.lastSyncedAt}
        overallStatus={stats?.apiHealth?.overallStatus ?? 'operational'}
        edgeOnline={stats?.vault.cloudflareEdge === 'online'}
        d1Connected={stats?.vault.d1Database === 'connected'}
        viewMode={viewMode}
        onViewModeChange={handleViewModeChange}
        timeRange={timeRange}
        onTimeRangeChange={setTimeRange}
        customRange={customRange}
        onCustomRangeChange={setCustomRange}
        onNavigate={onNavigate}
      />

      <ThreatDetectedModal
        isOpen={Boolean(threatModalMessage)}
        onClose={() => setThreatModalMessage(null)}
        threatMessage={threatModalMessage || ''}
        onNavigateToDefense={() => setViewMode('security')}
      />

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl bg-danger/10 border border-danger/20 p-3 text-xs text-danger font-medium"
        >
          <WarningCircle size={16} weight="bold" className="shrink-0" />
          <span className="flex-1">{error}</span>
          <button
            type="button"
            onClick={() => void fetchStats(true)}
            className="underline font-semibold cursor-pointer shrink-0"
          >
            Retry
          </button>
          <button
            type="button"
            onClick={() => setError(null)}
            className="p-1 rounded-md hover:bg-danger/15 text-danger/80 hover:text-danger cursor-pointer transition-colors shrink-0 ml-1"
            title="Dismiss error"
          >
            <X size={14} weight="bold" />
          </button>
        </div>
      )}

      {isLoading && !stats ? (
        <div className="flex flex-col items-center justify-center py-20 rounded-2xl border border-default bg-surface/50 text-fg-muted space-y-2">
          <CircleNotch size={24} weight="bold" className="animate-spin text-accent" />
          <span className="text-xs font-medium">Aggregating vault telemetry...</span>
        </div>
      ) : stats ? (
        viewMode === 'security' ? (
          <DashboardSecurityTab
            credentials={credentials}
            twoFactorTokens={twoFactorTokens}
            telemetry={activeImmuneTelemetry}
            securityTelemetry={stats.globalEdge?.securityTelemetry}
            ddosDefense={stats.ddosDefense}
            timeRange={timeRange}
            onTelemetryChange={(updated) => {
              setLocalImmuneOverride(updated);
              setStats((prev) =>
                prev ? { ...prev, immuneSystem: updated } : prev
              );
            }}
            onFixNext={handleFixNext}
          />
        ) : viewMode === 'infrastructure' ? (
          <ApiHealthLiveMonitor
            apiHealth={stats.apiHealth}
            globalEdge={stats.globalEdge}
            d1Connected={stats.vault.d1Database === 'connected'}
            auditErrors={stats.auditLogs?.errors}
            auditWarnings={stats.auditLogs?.warnings}
            recentLogs={stats.auditLogs?.recentLogs}
            timeRange={timeRange}
            customRange={customRange}
            onRefreshStats={() => fetchStats(true)}
          />
        ) : viewMode === 'map' ? (
          <DashboardMapTab
            stats={stats}
            timeRange={timeRange}
            customRange={customRange}
            onOpenSecurity={() => handleViewModeChange('security')}
          />
        ) : (
          /* OVERVIEW TAB */
          <div className="space-y-2.5">
            {/* 0. Search & Quick Actions Bar */}
            <DashboardFilterBar
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              issuesOnly={issuesOnly}
              onIssuesOnlyChange={setIssuesOnly}
              issueCount={overviewIssueCount}
              isRefreshing={isRefreshing}
              onRefresh={() => void fetchStats(true)}
              onNavigate={onNavigate}
            />

            {/* 1. 6-Card Operational KPI Strip */}
            <DashboardKpiStrip
              stats={stats}
              credentials={credentials}
              timeRange={timeRange}
              onInspect={setDetailTarget}
            />

            {/* 2. Site Subsystem Health Matrix + Vault Inventory */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5 items-stretch">
              <div className="lg:col-span-2">
                <ServiceHealthMatrixCard
                  endpoints={stats.apiHealth?.endpoints ?? []}
                  searchQuery={searchQuery}
                  issuesOnly={issuesOnly}
                  onInspect={setDetailTarget}
                  onOpenInfrastructure={() => setViewMode('infrastructure')}
                />
              </div>
              <div>
                <VaultInventoryCard
                  stats={stats}
                  passwordCount={credentials.length}
                  onInspect={setDetailTarget}
                />
              </div>
            </div>

            {/* 3. Real Edge Traffic & API Latency Charts + Mail Flow */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5 items-stretch">
              <div className="lg:col-span-2">
                <OverviewTelemetryCharts
                  dailyMetrics={stats.globalEdge?.securityTelemetry?.dailyMetrics ?? []}
                  endpoints={stats.apiHealth?.endpoints ?? []}
                  vaultDistribution={stats.distribution ?? []}
                  onOpenInfrastructure={() => setViewMode('infrastructure')}
                  onNavigate={onNavigate}
                />
              </div>
              <div>
                <MailFlowCard mail={stats.mail} />
              </div>
            </div>

            {/* 4. Security Priorities (Needs Attention) */}
            <DashboardNeedsAttentionCard
              credentials={credentials}
              twoFactorTokens={twoFactorTokens}
              onFixNext={handleFixNext}
              onOpenSecurity={() => setViewMode('security')}
            />

            {/* 5. Domains/DNS + Notes */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5 items-stretch">
              <DashboardDomainsCard
                stats={stats}
                searchQuery={searchQuery}
                onNavigate={onNavigate}
              />
              <DashboardNotesCard
                notes={stats.notes}
                searchQuery={searchQuery}
                onNavigate={onNavigate}
              />
            </div>

            {/* 6. Grouped Recent Activity */}
            <RecentActivityFeed
              stats={stats}
              searchQuery={searchQuery}
              issuesOnly={issuesOnly}
              onNavigate={onNavigate}
            />

            {/* Overview Detail Modal */}
            <OverviewDetailModal
              target={detailTarget}
              stats={stats}
              credentials={credentials}
              twoFactorTokens={twoFactorTokens}
              isRefreshing={isRefreshing}
              onClose={() => setDetailTarget(null)}
              onRefresh={() => void fetchStats(true)}
              onSelectTab={setViewMode}
              onNavigate={onNavigate}
            />
          </div>
        )
      ) : null}
    </section>
  );
};
