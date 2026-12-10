import { useCallback, useEffect, useRef, useState } from 'react';
import { openApiStream } from '../../../shared/services/api-client.service';
import { dashboardService } from '../services/dashboard.service';
import type {
  CustomDateRange,
  DashboardTimeRange,
  MapGeoCountryStats,
  MapGeoFlow,
  MapGeoPopNode,
  MapGeoTelemetry,
  MapSanitizedEvent,
} from '../types/dashboard.types';

const LIVE_POLL_INTERVAL_MS = 7500;
const SSE_REFRESH_DEBOUNCE_MS = 1600;

function stabilizeCountries(
  prev: MapGeoCountryStats[],
  next: MapGeoCountryStats[]
): MapGeoCountryStats[] {
  if (prev.length === 0) return next;
  const prevByCode = new Map(prev.map((c) => [c.code, c]));
  let anyChanged = prev.length !== next.length;
  const result = next.map((c, idx) => {
    const old = prevByCode.get(c.code);
    if (
      old &&
      old.requests === c.requests &&
      old.apiCalls === c.apiCalls &&
      old.accessRequests === c.accessRequests &&
      old.threats === c.threats &&
      old.blocked === c.blocked &&
      old.challenged === c.challenged &&
      old.rateLimited === c.rateLimited &&
      old.suspicious === c.suspicious &&
      old.lastSeenAt === c.lastSeenAt
    ) {
      if (prev[idx]?.code !== c.code) anyChanged = true;
      return old;
    }
    anyChanged = true;
    return c;
  });
  return anyChanged ? result : prev;
}

function stabilizeFlows(prev: MapGeoFlow[], next: MapGeoFlow[]): MapGeoFlow[] {
  if (prev.length === 0) return next;
  const prevById = new Map(prev.map((f) => [f.id, f]));
  let anyChanged = prev.length !== next.length;
  const result = next.map((f, idx) => {
    const old = prevById.get(f.id);
    if (
      old &&
      old.count === f.count &&
      old.avgLatencyMs === f.avgLatencyMs &&
      old.lastSeenAt === f.lastSeenAt
    ) {
      if (prev[idx]?.id !== f.id) anyChanged = true;
      return old;
    }
    anyChanged = true;
    return f;
  });
  return anyChanged ? result : prev;
}

function stabilizePops(prev: MapGeoPopNode[], next: MapGeoPopNode[]): MapGeoPopNode[] {
  if (prev.length === 0) return next;
  const prevByColo = new Map(prev.map((p) => [p.colo, p]));
  let anyChanged = prev.length !== next.length;
  const result = next.map((p, idx) => {
    const old = prevByColo.get(p.colo);
    if (
      old &&
      old.requests === p.requests &&
      old.threats === p.threats &&
      old.avgLatencyMs === p.avgLatencyMs &&
      old.status === p.status
    ) {
      if (prev[idx]?.colo !== p.colo) anyChanged = true;
      return old;
    }
    anyChanged = true;
    return p;
  });
  return anyChanged ? result : prev;
}

export interface UseMapGeoTelemetryResult {
  geo: MapGeoTelemetry | null;
  loading: boolean;
  error: string | null;
  connectionMode: 'sse' | 'polling' | 'idle';
  liveBlockPulseNonce: number;
  rollingLog: MapSanitizedEvent[];
  newAttackCountryCode: string | null;
  refresh: () => void;
}

export function useMapGeoTelemetry(
  range: DashboardTimeRange,
  customRange?: CustomDateRange
): UseMapGeoTelemetryResult {
  const [geo, setGeo] = useState<MapGeoTelemetry | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [connectionMode, setConnectionMode] = useState<'sse' | 'polling' | 'idle'>('idle');
  const [liveBlockPulseNonce, setLiveBlockPulseNonce] = useState(0);
  const [rollingLog, setRollingLog] = useState<MapSanitizedEvent[]>([]);
  const [newAttackCountryCode, setNewAttackCountryCode] = useState<string | null>(null);

  const seenEventIdsRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);
  const fetchInFlightRef = useRef(false);

  const loadGeo = useCallback(
    async (silent = false) => {
      if (fetchInFlightRef.current) return;
      fetchInFlightRef.current = true;
      if (!silent) {
        setLoading(true);
      }
      try {
        const data = await dashboardService.getMapGeoTelemetry(range, customRange);
        setGeo((prev) => {
          if (!prev) return data;
          const nextCountries = stabilizeCountries(prev.activeCountries, data.activeCountries);
          const nextFlows = stabilizeFlows(prev.flows, data.flows);
          const nextPops = stabilizePops(prev.pops, data.pops);
          const sameTotals =
            prev.totals.requests === data.totals.requests &&
            prev.totals.threats === data.totals.threats &&
            prev.totals.apiCalls === data.totals.apiCalls &&
            prev.totals.accessRequests === data.totals.accessRequests;
          const sameProt =
            prev.protection.state === data.protection.state &&
            prev.protection.totalThreats === data.protection.totalThreats &&
            prev.protection.blocked === data.protection.blocked &&
            prev.protection.challenged === data.protection.challenged;

          if (
            prev.range === data.range &&
            sameTotals &&
            sameProt &&
            nextCountries === prev.activeCountries &&
            nextFlows === prev.flows &&
            nextPops === prev.pops
          ) {
            return prev;
          }

          return {
            ...data,
            activeCountries: nextCountries,
            flows: nextFlows,
            pops: nextPops,
          };
        });
        setError(null);

        const incomingEvents = data.protection.recentEvents;
        if (!initializedRef.current) {
          for (const ev of incomingEvents) {
            seenEventIdsRef.current.add(ev.id);
          }
          setRollingLog(incomingEvents.slice(0, 5));
          initializedRef.current = true;
        } else if (range === 'live') {
          const fresh = incomingEvents.filter((ev) => !seenEventIdsRef.current.has(ev.id));
          if (fresh.length > 0) {
            for (const ev of fresh) {
              seenEventIdsRef.current.add(ev.id);
            }
            const hasNewBlock = fresh.some((ev) => ev.category === 'blocked');
            if (hasNewBlock) {
              setLiveBlockPulseNonce((n) => n + 1);
            }
            const newestThreat = fresh.find(
              (ev) =>
                ev.category === 'blocked' ||
                ev.category === 'challenged' ||
                ev.category === 'suspicious'
            );
            if (newestThreat) {
              setNewAttackCountryCode(newestThreat.countryCode);
            }
            setRollingLog((prev) => {
              const merged = [...fresh, ...prev];
              const unique = new Map<string, MapSanitizedEvent>();
              for (const item of merged) {
                if (!unique.has(item.id)) unique.set(item.id, item);
              }
              return Array.from(unique.values()).slice(0, 5);
            });
          }
        } else {
          setRollingLog(incomingEvents.slice(0, 5));
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load map telemetry.');
      } finally {
        fetchInFlightRef.current = false;
        setLoading(false);
      }
    },
    [range, customRange]
  );

  useEffect(() => {
    initializedRef.current = false;
    seenEventIdsRef.current.clear();
    setNewAttackCountryCode(null);
    void loadGeo(false);
  }, [loadGeo]);

  // Live mode: SSE push via /api/infra/stream + 7.5s polling fallback
  useEffect(() => {
    if (range !== 'live') {
      setConnectionMode('idle');
      return;
    }

    let cancelled = false;
    let pollTimer: number | null = null;
    let debounceTimer: number | null = null;
    let streamController: AbortController | null = null;

    const startPolling = () => {
      if (pollTimer !== null || cancelled) return;
      setConnectionMode('polling');
      pollTimer = window.setInterval(() => {
        void loadGeo(true);
      }, LIVE_POLL_INTERVAL_MS);
    };

    const scheduleDebouncedRefresh = () => {
      if (debounceTimer !== null) return;
      debounceTimer = window.setTimeout(() => {
        debounceTimer = null;
        void loadGeo(true);
      }, SSE_REFRESH_DEBOUNCE_MS);
    };

    const connectSse = async () => {
      while (!cancelled) {
        streamController = new AbortController();
        try {
          const res = await openApiStream('/infra/stream', streamController.signal);
          if (cancelled || !res.body) break;
          setConnectionMode('sse');
          if (pollTimer !== null) {
            window.clearInterval(pollTimer);
            pollTimer = null;
          }

          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';

          while (!cancelled) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const chunks = buffer.split('\n\n');
            buffer = chunks.pop() ?? '';
            for (const chunk of chunks) {
              if (chunk.includes('event: batch')) {
                scheduleDebouncedRefresh();
              }
            }
          }
        } catch {
          if (cancelled) break;
          startPolling();
          await new Promise((r) => setTimeout(r, 8000));
        }
      }
    };

    startPolling();
    void connectSse();

    return () => {
      cancelled = true;
      streamController?.abort();
      if (pollTimer !== null) window.clearInterval(pollTimer);
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    };
  }, [range, loadGeo]);

  return {
    geo,
    loading,
    error,
    connectionMode,
    liveBlockPulseNonce,
    rollingLog,
    newAttackCountryCode,
    refresh: () => void loadGeo(true),
  };
}
