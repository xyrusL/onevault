import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Pulse } from '@phosphor-icons/react';
import { ClipboardToast } from '../../../../shared/components/feedback/ClipboardToast';
import { dashboardService } from '../../services/dashboard.service';
import type {
  ApiEndpointHealth,
  CustomDateRange,
  DashboardApiHealthStats,
  DashboardAuditLogItem,
  DashboardGlobalEdgeStats,
  DashboardTimeRange,
} from '../../types/dashboard.types';
import { InfrastructureTopology3D } from '../infrastructure';
import { CheckHistoryGridCard } from './CheckHistoryGridCard';
import { EndpointDetailModal } from './EndpointDetailModal';
import { EndpointStatusTable } from './EndpointStatusTable';
import { HealthStatusBadge } from './HealthStatusBadge';
import { RecentIncidentsCard } from './RecentIncidentsCard';
import { StatusOverviewCard } from './StatusOverviewCard';
import { ThresholdsPopover } from './ThresholdsPopover';
import { YourConnectionPanel } from './YourConnectionPanel';
import {
  DEFAULT_THRESHOLDS,
  HEALTH_STATE_ORDER,
  classifyLatencyState,
  loadThresholds,
  saveThresholds,
  type EdgePingSample,
  type EndpointRowItem,
  type HealthStateKey,
  type LatencyThresholds,
} from './api-health-status.utils';
import { probeHistoryStore } from './probe-history.store';
import { useProbeTelemetry } from './useProbeTelemetry';

interface ApiHealthLiveMonitorProps {
  apiHealth?: DashboardApiHealthStats;
  globalEdge?: DashboardGlobalEdgeStats;
  d1Connected?: boolean;
  auditErrors?: number;
  auditWarnings?: number;
  recentLogs?: DashboardAuditLogItem[];
  timeRange?: DashboardTimeRange;
  customRange?: CustomDateRange;
  compact?: boolean;
  onOpenInfrastructure?: () => void;
  onRefreshStats?: () => Promise<void> | void;
}

const EDGE_PING_STORAGE_KEY = 'onevault-edge-pings';
const MAX_PING_SAMPLES = 20;

const ENDPOINTS_META: {
  key: 'notes' | 'mail' | 'credentials' | 'auth' | 'backup' | 'domains';
  name: string;
  category: 'notes' | 'mail' | 'credentials' | 'auth' | 'backup' | 'system';
  path: string;
}[] = [
  { key: 'notes', name: 'Notes API', category: 'notes', path: '/api/notes' },
  { key: 'mail', name: 'Mail Routing', category: 'mail', path: '/api/mail' },
  { key: 'credentials', name: 'Credentials & 2FA', category: 'credentials', path: '/api/credentials' },
  { key: 'auth', name: 'Auth & Session', category: 'auth', path: '/api/auth' },
  { key: 'backup', name: 'Backup & Sync', category: 'backup', path: '/api/backup' },
  { key: 'domains', name: 'Domains & DNS', category: 'system', path: '/api/domains' },
];

function readSavedPings(): EdgePingSample[] {
  try {
    const raw = localStorage.getItem(EDGE_PING_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as EdgePingSample[];
    return Array.isArray(parsed) ? parsed.slice(-MAX_PING_SAMPLES) : [];
  } catch {
    return [];
  }
}

function savePings(samples: EdgePingSample[]): void {
  try {
    localStorage.setItem(EDGE_PING_STORAGE_KEY, JSON.stringify(samples.slice(-MAX_PING_SAMPLES)));
  } catch {
    // ignore storage quota errors
  }
}

export const ApiHealthLiveMonitor: React.FC<ApiHealthLiveMonitorProps> = ({
  apiHealth,
  globalEdge,
  d1Connected = true,
  timeRange = 'live',
  customRange,
  compact = false,
  onOpenInfrastructure,
}) => {
  const [thresholds, setThresholds] = useState<LatencyThresholds>(() => loadThresholds());
  const [modalKey, setModalKey] = useState<string | null>(null);
  const [isPinging, setIsPinging] = useState(false);
  const [autoPing, setAutoPing] = useState(false);
  const [pingToast, setPingToast] = useState<string | null>(null);
  const [pingSamples, setPingSamples] = useState<EdgePingSample[]>(() => readSavedPings());
  const [nowMs, setNowMs] = useState(() => Date.now());

  const rowRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const lastFocusedKeyRef = useRef<string | null>(null);
  const didInitialPingRef = useRef(false);

  const registerRowRef = useCallback((key: string, el: HTMLDivElement | null) => {
    if (el) rowRefs.current.set(key, el);
    else rowRefs.current.delete(key);
  }, []);

  const {
    entry,
    summaries,
    showLoading,
    error,
    warmRanges,
    ensureRange,
    retryCurrent,
    getMemoized,
    probeEndpointNow,
  } = useProbeTelemetry(timeRange, customRange, thresholds);

  useEffect(() => {
    const id = window.setInterval(() => {
      if (!document.hidden) setNowMs(Date.now());
    }, 10_000);
    return () => window.clearInterval(id);
  }, []);

  const rowItems: EndpointRowItem[] = useMemo(() => {
    const provided = apiHealth?.endpoints ?? [];
    return ENDPOINTS_META.map((meta) => {
      const match = provided.find((e) => e.key === meta.key || e.path === meta.path);
      const summary = summaries[meta.key] ?? null;
      const latestProbe = summary?.latest ?? null;

      const rawLatency = latestProbe
        ? latestProbe.latencyMs
        : match && Number.isFinite(match.latencyMs) && match.latencyMs > 0
          ? match.latencyMs
          : null;
      const probeOk = latestProbe ? latestProbe.ok : match?.status !== 'down';
      const hasData = rawLatency !== null && rawLatency > 0;
      const state = classifyLatencyState(rawLatency, probeOk, thresholds);
      const uptimePct =
        summary?.uptimePct ??
        (match && hasData ? match.uptimePct : null);
      const lastCheckedTs =
        latestProbe?.ts ??
        (match?.lastChecked ? new Date(match.lastChecked).getTime() : null);

      const endpoint: ApiEndpointHealth = {
        key: meta.key,
        name: match?.name || meta.name,
        category: meta.category,
        path: meta.path,
        status: match?.status || 'operational',
        latencyMs: rawLatency ?? 0,
        uptimePct: uptimePct ?? 0,
        errorCount: summary?.failedCount ?? match?.errorCount ?? 0,
        lastChecked: match?.lastChecked || '',
      };

      return {
        key: meta.key,
        endpoint,
        hasData,
        state,
        latencyMs: rawLatency,
        uptimePct,
        lastCheckedTs: Number.isFinite(lastCheckedTs) ? lastCheckedTs : null,
        checks: summary?.checks ?? [],
        summary,
      };
    });
  }, [apiHealth?.endpoints, summaries, thresholds]);

  const headerSummary = useMemo(() => {
    const counts: Record<HealthStateKey, number> = {
      fast: 0,
      normal: 0,
      slow: 0,
      'very-slow': 0,
      down: 0,
      'no-data': 0,
    };
    let withData = 0;
    let totalChecks = 0;
    let totalFails = 0;
    let uptimeSum = 0;

    for (const item of rowItems) {
      counts[item.state] += 1;
      if (item.hasData) {
        withData += 1;
        uptimeSum += item.uptimePct ?? 100;
      }
      totalChecks += item.summary?.totalCount ?? (item.hasData ? 1 : 0);
      totalFails += item.summary?.failedCount ?? item.endpoint.errorCount ?? 0;
    }

    const healthyCount = counts.fast + counts.normal;
    const avgUp = withData > 0 ? uptimeSum / withData : 0;
    const errRatePct =
      totalChecks > 0 ? (totalFails / totalChecks) * 100 : Math.max(0, 100 - avgUp);

    const nonZeroStates = HEALTH_STATE_ORDER.filter((k) => counts[k] > 0);
    return { counts, nonZeroStates, healthyCount, withData, avgUp, errRatePct };
  }, [rowItems]);

  const handlePingEdge = useCallback(async (silent = false) => {
    setIsPinging(true);
    try {
      const res = await dashboardService.pingEdge();
      const ts = Date.now();
      const timeLabel = new Date(ts).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      setPingSamples((prev) => {
        const next = [
          ...prev,
          { ts, time: timeLabel, latencyMs: res.latencyMs, status: res.status },
        ].slice(-MAX_PING_SAMPLES);
        savePings(next);
        return next;
      });
      if (!silent) {
        setPingToast(
          res.status === 'ok'
            ? `Edge ping: ${res.latencyMs} ms (200 OK)`
            : `Edge ping failed (${res.latencyMs} ms)`
        );
        window.setTimeout(() => setPingToast(null), 3500);
      }
    } finally {
      setIsPinging(false);
    }
  }, []);

  // Run one automatic ping when the card first appears so a real sample exists immediately
  useEffect(() => {
    if (didInitialPingRef.current) return;
    didInitialPingRef.current = true;
    void handlePingEdge(true);
  }, [handlePingEdge]);

  useEffect(() => {
    if (!autoPing) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible' && !isPinging) {
        void handlePingEdge(true);
      }
    }, 30_000);
    return () => window.clearInterval(id);
  }, [autoPing, isPinging, handlePingEdge]);

  const openModalFor = (key: string) => {
    lastFocusedKeyRef.current = key;
    setModalKey(key);
  };

  const closeModal = () => {
    const returnKey = lastFocusedKeyRef.current;
    setModalKey(null);
    if (returnKey) {
      window.requestAnimationFrame(() => {
        rowRefs.current.get(returnKey)?.focus();
      });
    }
  };

  const modalIndex = modalKey ? rowItems.findIndex((i) => i.key === modalKey) : -1;
  const modalItem = modalIndex >= 0 ? rowItems[modalIndex] : null;
  const prevItem = modalIndex > 0 ? rowItems[modalIndex - 1] : null;
  const nextItem =
    modalIndex >= 0 && modalIndex < rowItems.length - 1 ? rowItems[modalIndex + 1] : null;

  return (
    <div className="space-y-2.5">
      {!compact && (
        <InfrastructureTopology3D
          endpoints={rowItems.map((r) => r.endpoint)}
          overallStatus={apiHealth?.overallStatus ?? 'operational'}
          globalEdge={globalEdge}
          d1Connected={d1Connected}
          timeRange={timeRange}
          customRange={customRange}
        />
      )}

      <section className="rounded-md border border-default bg-surface-low p-4 space-y-4">
        {/* Card Header */}
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <h2 className="font-sans text-sm font-semibold text-fg-primary">
                {compact ? 'API Latency' : 'API Health & Edge Monitor'}
              </h2>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono text-xs tabular-nums">
                {headerSummary.nonZeroStates.map((k) => (
                  <HealthStatusBadge
                    key={k}
                    state={k}
                    variant="inline"
                    prefixCount={headerSummary.counts[k]}
                  />
                ))}
                <span className="text-fg-muted">·</span>
                <span className="font-sans text-fg-secondary">
                  {headerSummary.healthyCount} of {rowItems.length} healthy
                </span>
                {headerSummary.withData > 0 && (
                  <>
                    <span className="text-fg-muted">·</span>
                    <span className="text-fg-secondary">
                      {headerSummary.avgUp.toFixed(2)}% up
                    </span>
                    <span className="text-fg-muted">·</span>
                    <span className="text-fg-secondary">
                      {headerSummary.errRatePct.toFixed(2)}% err
                    </span>
                  </>
                )}
              </div>
            </div>

            <p className="font-sans text-[11px] text-fg-muted">
              Checked every minute from the Worker. Lower is better.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ThresholdsPopover
              thresholds={thresholds}
              onChange={(next) => {
                setThresholds(next);
                saveThresholds(next);
              }}
              onReset={() => {
                setThresholds(DEFAULT_THRESHOLDS);
                saveThresholds(DEFAULT_THRESHOLDS);
              }}
            />

            <button
              type="button"
              onClick={() => void handlePingEdge(false)}
              disabled={isPinging}
              className="inline-flex items-center gap-1.5 rounded border border-default bg-surface-lowest hover:bg-surface-container px-2.5 py-1 text-xs font-medium text-fg-primary cursor-pointer transition-colors duration-100 disabled:opacity-50"
            >
              <Pulse size={13} weight="bold" className="text-fg-secondary" />
              <span>{isPinging ? 'Pinging...' : 'Ping Edge'}</span>
            </button>

            {compact && onOpenInfrastructure && (
              <button
                type="button"
                onClick={onOpenInfrastructure}
                className="inline-flex items-center gap-1 font-sans text-xs font-medium text-fg-secondary hover:text-fg-primary cursor-pointer"
              >
                <span>Infrastructure</span>
                <ArrowRight size={12} />
              </button>
            )}
          </div>
        </div>

        {/* Stale-while-revalidate error banner if cached data exists or initial fetch failed */}
        {error && (
          <div className="flex items-center justify-between gap-2 rounded border border-red-500/30 bg-red-500/10 px-3 py-1.5 font-mono text-[11px] text-red-400">
            <span>
              {Object.keys(summaries).length > 0 ? 'Showing cached data — ' : ''}
              {error}
            </span>
            <button
              type="button"
              onClick={() => void retryCurrent()}
              className="underline font-semibold text-fg-primary cursor-pointer shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        {showLoading && Object.keys(summaries).length === 0 && (
          <div className="rounded border border-default bg-surface-lowest px-3 py-2 font-mono text-[11px] text-fg-muted">
            Loading probe history...
          </div>
        )}

        {/* Clean 2x2 CSS Grid (constant gap-4 = 16px horizontally and vertically);
            below 1024px stacks in 1 column: Table -> Your connection -> Status overview -> Check history -> Recent incidents */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* Row 1 Left: Status Table (with threshold legend footer inside card) */}
          <div className="lg:col-span-8 flex flex-col">
            <EndpointStatusTable
              items={rowItems}
              thresholds={thresholds}
              selectedKey={modalKey}
              nowMs={nowMs}
              registerRowRef={registerRowRef}
              onWarmRow={warmRanges}
              onSelectEndpoint={openModalFor}
            />
          </div>

          {/* Row 1 Right: Your connection + Status overview (balanced to match table card height) */}
          <div className="lg:col-span-4 flex flex-col gap-3">
            <div className="flex flex-col">
              <YourConnectionPanel
                samples={pingSamples}
                thresholds={thresholds}
                isPinging={isPinging}
                autoPing={autoPing}
                onPingEdge={() => void handlePingEdge(false)}
                onToggleAutoPing={() => setAutoPing((prev) => !prev)}
              />
            </div>

            <div className="flex-1 flex flex-col">
              <StatusOverviewCard items={rowItems} />
            </div>
          </div>

          {/* Row 2 Left: Check history */}
          <div className="lg:col-span-8 flex flex-col">
            <CheckHistoryGridCard
              items={rowItems}
              timeRange={timeRange}
              fromTs={entry?.from ?? 0}
              toTs={entry?.to ?? 0}
              thresholds={thresholds}
              onSelectEndpoint={openModalFor}
            />
          </div>

          {/* Row 2 Right: Recent incidents */}
          <div className="lg:col-span-4 flex flex-col">
            <RecentIncidentsCard
              items={rowItems}
              thresholds={thresholds}
              nowMs={nowMs}
              onSelectEndpoint={openModalFor}
            />
          </div>
        </div>
      </section>

      <EndpointDetailModal
        isOpen={Boolean(modalItem)}
        item={modalItem}
        pageTimeRange={timeRange}
        thresholds={thresholds}
        nowMs={nowMs}
        prevName={prevItem?.endpoint.name ?? null}
        nextName={nextItem?.endpoint.name ?? null}
        onPrev={() => {
          if (prevItem) setModalKey(prevItem.key);
        }}
        onNext={() => {
          if (nextItem) setModalKey(nextItem.key);
        }}
        onClose={closeModal}
        getRangeEntry={(r) => probeHistoryStore.getEntry(r)}
        getMemoized={getMemoized}
        ensureRange={ensureRange}
        onProbeNow={probeEndpointNow}
      />

      {pingToast && (
        <ClipboardToast
          message={pingToast}
          remainingSeconds={null}
          onDismiss={() => setPingToast(null)}
        />
      )}
    </div>
  );
};
