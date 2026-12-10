import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { apiClient } from '../../../../shared/services/api-client.service';
import type { CustomDateRange, DashboardTimeRange } from '../../types/dashboard.types';
import type { LatencyThresholds, ProbeCheckRow } from './api-health-status.utils';
import {
  makeRangeKey,
  probeHistoryStore,
} from './probe-history.store';

export function useProbeTelemetry(
  timeRange: DashboardTimeRange,
  customRange: CustomDateRange | undefined,
  thresholds: LatencyThresholds
) {
  useSyncExternalStore(
    probeHistoryStore.subscribe,
    probeHistoryStore.getVersion,
    probeHistoryStore.getVersion
  );

  const rangeKey = makeRangeKey(timeRange, customRange);
  const entry = probeHistoryStore.getEntry(rangeKey);

  useEffect(() => {
    let active = true;
    void probeHistoryStore.ensureRange(timeRange, customRange).then(() => {
      if (active) {
        probeHistoryStore.prefetchModalRanges(rangeKey);
      }
    });

    if (timeRange !== 'live') {
      return () => {
        active = false;
      };
    }

    const id = window.setInterval(() => {
      if (!document.hidden) {
        void probeHistoryStore.ensureRange(timeRange, customRange, { force: true });
      }
    }, 30_000);

    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [timeRange, customRange, rangeKey]);

  const warmRanges = useCallback(() => {
    probeHistoryStore.prefetchModalRanges();
  }, []);

  const ensureRange = useCallback(
    (range: '1h' | '24h' | '7d', opts?: { force?: boolean; isModalOpen?: boolean }) =>
      probeHistoryStore.ensureRange(range, undefined, opts),
    []
  );

  const retryCurrent = useCallback(
    () => probeHistoryStore.ensureRange(timeRange, customRange, { force: true }),
    [timeRange, customRange]
  );

  const getMemoized = useCallback(
    (rKey: string, endpointKey: string) =>
      probeHistoryStore.getMemoizedEndpoint(rKey, endpointKey, thresholds),
    [thresholds]
  );

  const probeEndpointNow = useCallback(
    async (
      key: string
    ): Promise<{ ran: boolean; rateLimited?: boolean; result?: ProbeCheckRow }> => {
      const res = await apiClient.post<{
        ok: boolean;
        ran: boolean;
        rateLimited?: boolean;
        result?: {
          ok: boolean;
          result: 'ok' | 'error' | 'timeout';
          latencyMs: number;
          workerMs: number | null;
          d1Ms: number | null;
          ts: number;
          detail: string | null;
        };
      }>(`/infra/probe?target=${encodeURIComponent(`api:${key}`)}`, {});

      if (res.ran && res.result) {
        const check: ProbeCheckRow = {
          id: res.result.ts,
          ...res.result,
        };
        probeHistoryStore.appendProbeResult(key, check);
        return { ran: true, result: check };
      }
      return { ran: res.ran, rateLimited: res.rateLimited };
    },
    []
  );

  return {
    rangeKey,
    entry,
    summaries: entry?.endpoints ?? {},
    isRefreshing: entry?.isRefreshing ?? false,
    showLoading: entry?.showLoading ?? false,
    error: entry?.error ?? null,
    warmRanges,
    ensureRange,
    retryCurrent,
    getMemoized,
    probeEndpointNow,
  };
}
