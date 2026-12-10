import { apiClient } from '../../../../shared/services/api-client.service';
import type { CustomDateRange, DashboardTimeRange } from '../../types/dashboard.types';
import {
  HEALTH_STATE_ORDER,
  classifyLatencyState,
  computeProbeIncidents,
  computeSummaryStats,
  type HealthStateKey,
  type LatencyThresholds,
  type ProbeCheckRow,
  type ProbeEndpointSummary,
  type ProbeIncident,
} from './api-health-status.utils';

interface ProbesApiResponse {
  from: number;
  to: number;
  endpoints: ProbeEndpointSummary[];
}

export interface DistributionSlice {
  key: HealthStateKey;
  count: number;
  pct: number;
}

export interface MemoizedEndpointView {
  summary: ProbeEndpointSummary;
  recentChecks: ProbeCheckRow[];
  distribution: DistributionSlice[];
  incidents: ProbeIncident[];
}

export interface RangeCacheEntry {
  rangeKey: string;
  from: number;
  to: number;
  fetchedAt: number;
  endpoints: Record<string, ProbeEndpointSummary>;
  error: string | null;
  isRefreshing: boolean;
  /** True only when no cached data exists and fetch exceeded 150ms */
  showLoading: boolean;
}

const SESSION_STORAGE_KEY = 'onevault-probe-history-v1';
const SESSION_TTL_MS = 5 * 60_000;
const STALE_AFTER_MS = 30_000;
const LOADING_DELAY_MS = 150;

const ENDPOINT_NAMES: Record<string, string> = {
  notes: 'Notes API',
  mail: 'Mail Routing',
  credentials: 'Credentials & 2FA',
  auth: 'Auth & Session',
  backup: 'Backup & Sync',
  domains: 'Domains & DNS',
};

export function makeRangeKey(
  range: DashboardTimeRange | '1h' | '24h' | '7d',
  customRange?: CustomDateRange
): string {
  if (range !== 'custom') return range;
  return `custom:${customRange?.start ?? ''}:${customRange?.end ?? ''}`;
}

function buildRangeQuery(
  range: DashboardTimeRange | '1h' | '24h' | '7d',
  customRange?: CustomDateRange,
  fresh = false
): string {
  const params = new URLSearchParams({ range });
  if (range === 'custom' && customRange?.start && customRange?.end) {
    const from = new Date(`${customRange.start}T00:00:00`).getTime();
    const to = new Date(`${customRange.end}T23:59:59`).getTime();
    if (Number.isFinite(from) && Number.isFinite(to) && to > from) {
      params.set('from', String(from));
      params.set('to', String(to));
    }
  }
  if (fresh) params.set('fresh', '1');
  return params.toString();
}

interface StoredPayload {
  savedAt: number;
  entries: Record<string, Omit<RangeCacheEntry, 'error' | 'isRefreshing' | 'showLoading'>>;
}

function readSessionCache(): Map<string, RangeCacheEntry> {
  const map = new Map<string, RangeCacheEntry>();
  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return map;
    const parsed = JSON.parse(raw) as StoredPayload;
    if (!parsed || Date.now() - parsed.savedAt > SESSION_TTL_MS) return map;
    for (const [k, v] of Object.entries(parsed.entries ?? {})) {
      if (Date.now() - v.fetchedAt <= SESSION_TTL_MS) {
        map.set(k, { ...v, error: null, isRefreshing: false, showLoading: false });
      }
    }
  } catch {
    // ignore storage errors
  }
  return map;
}

function writeSessionCache(cache: Map<string, RangeCacheEntry>): void {
  try {
    const entries: StoredPayload['entries'] = {};
    const now = Date.now();
    for (const [k, v] of cache) {
      if (now - v.fetchedAt <= SESSION_TTL_MS && Object.keys(v.endpoints).length > 0) {
        entries[k] = {
          rangeKey: v.rangeKey,
          from: v.from,
          to: v.to,
          fetchedAt: v.fetchedAt,
          endpoints: v.endpoints,
        };
      }
    }
    sessionStorage.setItem(
      SESSION_STORAGE_KEY,
      JSON.stringify({ savedAt: now, entries } satisfies StoredPayload)
    );
  } catch {
    // ignore storage quota errors
  }
}

type Listener = () => void;

/**
 * Shared SWR telemetry store outside React components.
 * - Single batch request per range for all 6 endpoints
 * - Stale-while-revalidate + 5-min sessionStorage cache
 * - Memoized stats/distribution/incidents keyed by (entry, thresholds)
 * - Idle & hover prefetching so opening or switching endpoints in the modal takes 0 requests
 */
class ProbeHistoryStore {
  private cache: Map<string, RangeCacheEntry> = readSessionCache();
  private inFlight = new Map<string, Promise<void>>();
  private listeners = new Set<Listener>();
  private version = 0;

  // Memoization cache for derived modal/panel views
  private memo = new WeakMap<
    ProbeEndpointSummary,
    { threshKey: string; view: MemoizedEndpointView }
  >();

  // Request counters for instrumentation
  public pageLoadRequests = 0;
  public modalOpenRequests = 0;

  subscribe = (fn: Listener): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  getVersion = (): number => this.version;

  private notify(): void {
    this.version += 1;
    for (const l of this.listeners) l();
  }

  getEntry(rangeKey: string): RangeCacheEntry | null {
    return this.cache.get(rangeKey) ?? null;
  }

  /** Precomputed memoized view (distribution, incidents, last 20 checks) — O(1) on modal open. */
  getMemoizedEndpoint(
    rangeKey: string,
    endpointKey: string,
    thresholds: LatencyThresholds
  ): MemoizedEndpointView | null {
    const entry = this.cache.get(rangeKey);
    const summary = entry?.endpoints[endpointKey];
    if (!summary) return null;

    const threshKey = `${thresholds.fastMaxMs}:${thresholds.normalMaxMs}:${thresholds.slowMaxMs}`;
    const cached = this.memo.get(summary);
    if (cached && cached.threshKey === threshKey) {
      return cached.view;
    }

    const checks = summary.checks ?? [];
    const recentChecks = (summary.recentChecks ?? checks.slice(-20).reverse()).slice(0, 20);

    const counts: Record<HealthStateKey, number> = {
      fast: 0,
      normal: 0,
      slow: 0,
      'very-slow': 0,
      down: 0,
      'no-data': 0,
    };
    for (const chk of checks) {
      counts[classifyLatencyState(chk.latencyMs, chk.ok, thresholds)] += 1;
    }
    const total = checks.length;
    const distribution: DistributionSlice[] = HEALTH_STATE_ORDER.filter((k) => k !== 'no-data')
      .map((key) => ({
        key,
        count: counts[key],
        pct: total > 0 ? (counts[key] / total) * 100 : 0,
      }))
      .filter((d) => d.count > 0);

    const incidents = computeProbeIncidents(
      checks,
      endpointKey,
      ENDPOINT_NAMES[endpointKey] ?? endpointKey,
      thresholds
    );

    const view: MemoizedEndpointView = {
      summary,
      recentChecks,
      distribution,
      incidents,
    };
    this.memo.set(summary, { threshKey, view });
    return view;
  }

  async ensureRange(
    range: DashboardTimeRange | '1h' | '24h' | '7d',
    customRange?: CustomDateRange,
    opts?: { force?: boolean; isPrefetch?: boolean; isModalOpen?: boolean }
  ): Promise<void> {
    const key = makeRangeKey(range, customRange);
    const existing = this.cache.get(key);
    const age = existing ? Date.now() - existing.fetchedAt : Infinity;

    if (!opts?.force && existing && age < STALE_AFTER_MS) {
      return;
    }

    const inflight = this.inFlight.get(key);
    if (inflight) return inflight;

    let loadingTimer: number | null = null;
    if (existing) {
      this.cache.set(key, { ...existing, isRefreshing: true, error: null });
      this.notify();
    } else if (!opts?.isPrefetch) {
      // Delay showing loading skeleton by 150ms to prevent flash on fast responses
      loadingTimer = window.setTimeout(() => {
        if (!this.cache.has(key)) {
          this.cache.set(key, {
            rangeKey: key,
            from: Date.now() - 3600_000,
            to: Date.now(),
            fetchedAt: 0,
            endpoints: {},
            error: null,
            isRefreshing: true,
            showLoading: true,
          });
          this.notify();
        }
      }, LOADING_DELAY_MS);
    }

    if (opts?.isModalOpen) this.modalOpenRequests += 1;
    else this.pageLoadRequests += 1;

    const promise = (async () => {
      try {
        const qs = buildRangeQuery(range, customRange, Boolean(opts?.force));
        const res = await apiClient.get<ProbesApiResponse>(`/infra/probes?${qs}`);
        const endpoints: Record<string, ProbeEndpointSummary> = {};
        for (const ep of res.endpoints ?? []) {
          endpoints[ep.key] = ep;
        }
        this.cache.set(key, {
          rangeKey: key,
          from: res.from,
          to: res.to,
          fetchedAt: Date.now(),
          endpoints,
          error: null,
          isRefreshing: false,
          showLoading: false,
        });
        writeSessionCache(this.cache);
      } catch (err) {
        const prev = this.cache.get(key);
        const msg = err instanceof Error ? err.message : 'Failed to load probe history.';
        if (prev && Object.keys(prev.endpoints).length > 0) {
          this.cache.set(key, {
            ...prev,
            isRefreshing: false,
            showLoading: false,
            error: msg,
          });
        } else {
          this.cache.set(key, {
            rangeKey: key,
            from: Date.now() - 3600_000,
            to: Date.now(),
            fetchedAt: 0,
            endpoints: {},
            error: msg,
            isRefreshing: false,
            showLoading: false,
          });
        }
      } finally {
        if (loadingTimer !== null) window.clearTimeout(loadingTimer);
        this.inFlight.delete(key);
        this.notify();
      }
    })();

    this.inFlight.set(key, promise);
    return promise;
  }

  /** Quietly prefetches 1h, 24h, and 7d in the background when idle or warming on row hover. */
  prefetchModalRanges(excludeKey?: string): void {
    const targets: ('1h' | '24h' | '7d')[] = ['1h', '24h', '7d'];
    const run = () => {
      for (const r of targets) {
        if (r === excludeKey) continue;
        const existing = this.cache.get(r);
        if (!existing || Date.now() - existing.fetchedAt >= STALE_AFTER_MS) {
          void this.ensureRange(r, undefined, { isPrefetch: true });
        }
      }
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    };
    if (typeof w.requestIdleCallback === 'function') {
      w.requestIdleCallback(run, { timeout: 1500 });
    } else {
      window.setTimeout(run, 300);
    }
  }

  /** Immediately appends a new live or manual probe result across cached ranges without reloading charts. */
  appendProbeResult(endpointKey: string, check: ProbeCheckRow): void {
    let changed = false;
    for (const [key, entry] of this.cache) {
      const prev = entry.endpoints[endpointKey];
      if (!prev) continue;
      const nextChecks = [...prev.checks, check].slice(-300);
      const nextRecent = [check, ...(prev.recentChecks ?? prev.checks.slice().reverse())].slice(0, 20);
      const totalCount = prev.totalCount + 1;
      const failedCount = prev.failedCount + (check.ok ? 0 : 1);
      const stats = computeSummaryStats(nextChecks.map((c) => c.latencyMs));

      const updated: ProbeEndpointSummary = {
        ...prev,
        totalCount,
        failedCount,
        uptimePct: Number(((100 * (totalCount - failedCount)) / totalCount).toFixed(2)),
        minMs: prev.minMs !== null ? Math.min(prev.minMs, Math.round(check.latencyMs)) : stats?.min ?? null,
        maxMs: prev.maxMs !== null ? Math.max(prev.maxMs, Math.round(check.latencyMs)) : stats?.max ?? null,
        avgMs: stats ? Math.round(stats.avg) : prev.avgMs,
        p50Ms: stats ? Math.round(stats.p50) : prev.p50Ms,
        p95Ms: stats ? Math.round(stats.p95) : prev.p95Ms,
        latest: check,
        checks: nextChecks,
        recentChecks: nextRecent,
      };
      this.cache.set(key, {
        ...entry,
        to: Math.max(entry.to, check.ts),
        endpoints: { ...entry.endpoints, [endpointKey]: updated },
      });
      changed = true;
    }
    if (changed) {
      writeSessionCache(this.cache);
      this.notify();
    }
  }
}

export const probeHistoryStore = new ProbeHistoryStore();
