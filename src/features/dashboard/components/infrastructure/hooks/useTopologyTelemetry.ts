import { useCallback, useEffect, useRef, useState } from 'react';
import { apiClient, openApiStream } from '../../../../../shared/services/api-client.service';
import type { CustomDateRange, DashboardTimeRange } from '../../../types/dashboard.types';
import type {
  TopologyBatch,
  TopologyConnectionMode,
  TopologyGraph,
  TopologyNodeDetail,
  TopologyProbeRow,
  TopologyRange,
  TopologyRequestRow,
} from '../topology.types';

const POLL_FALLBACK_MS = 5000;
const SILENT_REFRESH_MS = 15_000;

function buildRangeQuery(range: DashboardTimeRange, custom?: CustomDateRange): string {
  const params = new URLSearchParams({ range });
  if (range === 'custom' && custom?.start && custom?.end) {
    const from = new Date(`${custom.start}T00:00:00`).getTime();
    const to = new Date(`${custom.end}T23:59:59`).getTime();
    if (Number.isFinite(from) && Number.isFinite(to) && to > from) {
      params.set('from', String(from));
      params.set('to', String(to));
    }
  }
  return params.toString();
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const id = window.setTimeout(resolve, ms);
    signal.addEventListener(
      'abort',
      () => {
        window.clearTimeout(id);
        resolve();
      },
      { once: true }
    );
  });
}

export interface TopologyTelemetryHook {
  graph: TopologyGraph | null;
  loading: boolean;
  error: string | null;
  connection: TopologyConnectionMode;
  subscribeBatches: (fn: (batch: TopologyBatch) => void) => () => void;
  fetchNodeDetail: (nodeId: string) => Promise<TopologyNodeDetail | null>;
}

/**
 * Feeds real D1 topology snapshots (/api/infra/graph) + Live SSE stream
 * (/api/infra/stream with 5s /api/infra/recent polling fallback) into the 3D scene.
 * Live request batches are emitted via `subscribeBatches` so React never re-renders on every packet.
 */
export function useTopologyTelemetry(
  timeRange: DashboardTimeRange = 'live',
  customRange?: CustomDateRange
): TopologyTelemetryHook {
  const [graph, setGraph] = useState<TopologyGraph | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [connection, setConnection] = useState<TopologyConnectionMode>('idle');

  const batchListenersRef = useRef<Set<(batch: TopologyBatch) => void>>(new Set());
  const rangeQs = buildRangeQuery(timeRange as TopologyRange, customRange);

  const subscribeBatches = useCallback((fn: (batch: TopologyBatch) => void) => {
    batchListenersRef.current.add(fn);
    return () => {
      batchListenersRef.current.delete(fn);
    };
  }, []);

  const fetchNodeDetail = useCallback(
    async (nodeId: string): Promise<TopologyNodeDetail | null> => {
      try {
        return await apiClient.get<TopologyNodeDetail>(
          `/infra/node?id=${encodeURIComponent(nodeId)}&${rangeQs}`
        );
      } catch {
        return null;
      }
    },
    [rangeQs]
  );

  useEffect(() => {
    let active = true;
    const abort = new AbortController();
    let refreshTimer: number | null = null;

    const emitBatch = (batch: TopologyBatch) => {
      for (const listener of batchListenersRef.current) {
        listener(batch);
      }
    };

    const load = async () => {
      setLoading((prev) => prev || graph === null);
      setError(null);

      // Trigger a throttled probe so D1 / API / Cloudflare probe edges have fresh data
      void apiClient.post('/infra/probe', {}).catch(() => {});

      try {
        const snap = await apiClient.get<TopologyGraph>(`/infra/graph?${rangeQs}`);
        if (!active) return;
        setGraph(snap);
        setLoading(false);

        if (timeRange !== 'live') {
          setConnection('idle');
          return;
        }

        // Start SSE stream (with automatic 5s polling fallback)
        void runStream(snap.lastRequestId, snap.lastProbeId);

        // Silently refresh aggregated node metrics/percentiles every 15s without resetting 3D scene
        refreshTimer = window.setInterval(async () => {
          if (!active || document.hidden) return;
          try {
            const next = await apiClient.get<TopologyGraph>(`/infra/graph?${rangeQs}`);
            if (active) setGraph(next);
          } catch {
            // keep existing graph on transient background error
          }
        }, SILENT_REFRESH_MS);
      } catch (err) {
        if (!active) return;
        setLoading(false);
        setError(err instanceof Error ? err.message : 'Failed to load topology.');
      }
    };

    const runStream = async (initialReqId: number, initialProbeId: number) => {
      let cursor = initialReqId;
      let probeCursor = initialProbeId;
      let sseFailures = 0;

      while (active && !abort.signal.aborted) {
        if (sseFailures < 2) {
          try {
            const res = await openApiStream(
              `/infra/stream?since=${cursor}&sinceProbe=${probeCursor}`,
              abort.signal
            );
            if (!active) return;
            setConnection('sse');
            sseFailures = 0;

            const reader = res.body!.getReader();
            const decoder = new TextDecoder();
            let buffer = '';
            let eventName = 'message';
            let dataLines: string[] = [];

            const dispatch = () => {
              if (dataLines.length === 0) return;
              const raw = dataLines.join('\n');
              dataLines = [];
              try {
                const payload = JSON.parse(raw) as Partial<TopologyBatch>;
                if (eventName === 'batch') {
                  if (typeof payload.lastRequestId === 'number') cursor = payload.lastRequestId;
                  if (typeof payload.lastProbeId === 'number') probeCursor = payload.lastProbeId;
                  emitBatch({
                    requests: payload.requests ?? [],
                    probes: payload.probes ?? [],
                    lastRequestId: cursor,
                    lastProbeId: probeCursor,
                  });
                } else if (eventName === 'end') {
                  if (typeof payload.lastRequestId === 'number') cursor = payload.lastRequestId;
                  if (typeof payload.lastProbeId === 'number') probeCursor = payload.lastProbeId;
                }
              } catch {
                // ignore malformed SSE frame
              }
              eventName = 'message';
            };

            while (active && !abort.signal.aborted) {
              const { value, done } = await reader.read();
              if (done) break;
              buffer += decoder.decode(value, { stream: true });
              const lines = buffer.split(/\r?\n/);
              buffer = lines.pop() ?? '';
              for (const line of lines) {
                if (line === '') dispatch();
                else if (line.startsWith('event:')) eventName = line.slice(6).trim();
                else if (line.startsWith('data:')) dataLines.push(line.slice(5).trimStart());
              }
            }
            continue;
          } catch {
            if (!active || abort.signal.aborted) return;
            sseFailures += 1;
          }
        }

        if (active) setConnection('polling');
        let polls = 0;
        while (active && !abort.signal.aborted && polls < 6) {
          await sleep(POLL_FALLBACK_MS, abort.signal);
          if (!active || abort.signal.aborted) return;
          try {
            const data = await apiClient.get<{
              requests: TopologyRequestRow[];
              probes: TopologyProbeRow[];
            }>(`/infra/recent?since=${cursor}&sinceProbe=${probeCursor}&limit=200`);
            if (data.requests.length > 0) cursor = data.requests[data.requests.length - 1].id;
            if (data.probes.length > 0) probeCursor = data.probes[data.probes.length - 1].id;
            if (data.requests.length > 0 || data.probes.length > 0) {
              emitBatch({
                requests: data.requests,
                probes: data.probes,
                lastRequestId: cursor,
                lastProbeId: probeCursor,
              });
            }
          } catch {
            if (active) setConnection('offline');
          }
          polls += 1;
        }
        sseFailures = 0;
      }
    };

    void load();

    return () => {
      active = false;
      abort.abort();
      if (refreshTimer !== null) window.clearInterval(refreshTimer);
    };
  }, [rangeQs, timeRange]);

  return { graph, loading, error, connection, subscribeBatches, fetchNodeDetail };
}
