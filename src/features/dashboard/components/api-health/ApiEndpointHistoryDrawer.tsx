import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Clock, Pulse, WarningCircle, X } from '@phosphor-icons/react';
import { apiRequest } from '../../../../shared/services/api-client.service';
import { formatRelativeTime } from '../../../passwords/utils/password-strength.utils';
import type {
  ApiEndpointHealth,
  ApiLiveTelemetryPoint,
  DashboardAuditLogItem,
} from '../../types/dashboard.types';
import type { TopologyNodeDetail } from '../infrastructure/topology.types';

interface ApiEndpointHistoryDrawerProps {
  endpoint: ApiEndpointHealth | null;
  history: ApiLiveTelemetryPoint[];
  recentLogs?: DashboardAuditLogItem[];
  onClose: () => void;
}

export const ApiEndpointHistoryDrawer: React.FC<
  ApiEndpointHistoryDrawerProps
> = ({ endpoint, recentLogs = [], onClose }) => {
  const [nodeDetail, setNodeDetail] = useState<TopologyNodeDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const fetchRealTelemetry = useCallback(async (key: string) => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await apiRequest<TopologyNodeDetail>(
        `/infra/node?id=${encodeURIComponent(`api:${key}`)}&range=24h`
      );
      setNodeDetail(data);
    } catch (err) {
      setNodeDetail(null);
      setLoadError(
        err instanceof Error ? err.message : 'Unable to load endpoint telemetry.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!endpoint) {
      setNodeDetail(null);
      setLoadError(null);
      setLoading(false);
      return;
    }
    void fetchRealTelemetry(endpoint.key || endpoint.category);
  }, [endpoint, reloadNonce, fetchRealTelemetry]);

  useEffect(() => {
    if (!endpoint) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleEsc);
    };
  }, [endpoint, onClose]);

  const { p50, p95, p99, uptimeDisplay, probes, recentRequests, matchingLogs } =
    useMemo(() => {
      if (!endpoint) {
        return {
          p50: null as number | null,
          p95: null as number | null,
          p99: null as number | null,
          uptimeDisplay: null as number | null,
          probes: [] as TopologyNodeDetail['probes'],
          recentRequests: [] as TopologyNodeDetail['recent'],
          matchingLogs: [] as DashboardAuditLogItem[],
        };
      }

      const probeRows = nodeDetail?.probes ?? [];
      const reqRows = nodeDetail?.recent ?? [];

      const rawVals =
        probeRows.length > 0
          ? probeRows.map((p) => p.latencyMs)
          : reqRows.map((r) => r.ms);

      const sorted = rawVals
        .filter((v) => typeof v === 'number' && Number.isFinite(v))
        .sort((a, b) => a - b);

      const pct = (p: number): number | null => {
        if (sorted.length === 0) return null;
        const idx = Math.min(sorted.length - 1, Math.floor(sorted.length * p));
        return Math.round(sorted[idx]);
      };

      const okCount = probeRows.filter((p) => p.ok).length;
      const computedUptime =
        probeRows.length > 0
          ? Number(((okCount / probeRows.length) * 100).toFixed(1))
          : reqRows.length > 0
            ? Number(
                (
                  (reqRows.filter((r) => r.status < 500).length / reqRows.length) *
                  100
                ).toFixed(1)
              )
            : null;

      const logs = recentLogs
        .filter((l) => l.category === endpoint.category)
        .slice(0, 12);

      return {
        p50: pct(0.5),
        p95: pct(0.95),
        p99: pct(0.99),
        uptimeDisplay: computedUptime,
        probes: [...probeRows].reverse().slice(0, 20),
        recentRequests: reqRows.slice(0, 15),
        matchingLogs: logs,
      };
    }, [endpoint, nodeDetail, recentLogs]);

  if (!endpoint) return null;

  const statusTone =
    endpoint.status === 'down'
      ? 'text-error bg-error-container/50 border-error/30'
      : endpoint.status === 'degraded'
        ? 'text-tertiary bg-on-tertiary/50 border-tertiary/30'
        : 'text-primary bg-on-primary/50 border-primary/30';

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${endpoint.name} history`}
      className="fixed inset-0 z-[9999] flex items-end md:items-stretch md:justify-end"
    >
      <div
        className="ov-fw-backdrop fixed inset-0 bg-black/55 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        style={{
          backgroundColor: 'var(--glass-panel-bg)',
          borderColor: 'var(--glass-panel-border)',
        }}
        className="ov-fw-drawer relative z-10 w-full max-h-[88dvh] md:max-h-none md:my-3 md:mr-3 md:w-[460px] md:max-w-[calc(100vw-2rem)] rounded-t-2xl md:rounded-xl border backdrop-blur-xl shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="md:hidden flex justify-center pt-2 pb-0.5 shrink-0">
          <span className="h-1 w-9 rounded-full bg-fg-muted/35" />
        </div>
        <header
          style={{ borderColor: 'var(--glass-panel-border)' }}
          className="flex items-start justify-between gap-3 px-4 py-3 border-b shrink-0"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="font-sans text-base font-semibold text-fg-primary truncate">
                {endpoint.name}
              </h3>
              <span
                className={`rounded-sm border px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase ${statusTone}`}
              >
                {endpoint.status}
              </span>
            </div>
            <p className="font-mono text-xs text-fg-muted mt-0.5">
              {endpoint.path}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close endpoint drawer"
            className="p-1.5 rounded-md text-fg-muted hover:text-fg-primary hover:bg-surface-high cursor-pointer"
          >
            <X size={16} weight="bold" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto overscroll-contain p-4 space-y-4">
          {loading ? (
            <div className="space-y-3 animate-pulse">
              <div className="grid grid-cols-4 gap-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="rounded-md border border-default bg-surface-lowest p-2.5 space-y-1.5">
                    <div className="h-3 w-8 rounded bg-surface-high" />
                    <div className="h-4 w-12 rounded bg-surface-high" />
                  </div>
                ))}
              </div>
              <div className="rounded-md border border-default bg-surface-lowest p-3 space-y-2">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="h-4 w-full rounded bg-surface-high" />
                ))}
              </div>
            </div>
          ) : loadError ? (
            <div className="rounded-md border border-default bg-surface-lowest p-4 flex items-center justify-between gap-3">
              <span className="text-xs text-error truncate">{loadError}</span>
              <button
                type="button"
                onClick={() => setReloadNonce((n) => n + 1)}
                className="px-2.5 py-1 rounded-md border border-default bg-surface-container hover:bg-surface-high text-xs font-semibold text-fg-primary cursor-pointer shrink-0"
              >
                Retry
              </button>
            </div>
          ) : (
            <>
              {/* Percentile & Reliability Strip */}
              <div className="grid grid-cols-4 gap-2">
                <div className="rounded-md border border-default bg-surface-lowest p-2.5">
                  <div className="font-sans text-[11px] text-fg-muted">p50</div>
                  <div className="font-mono text-sm font-semibold text-fg-primary tabular-nums">
                    {p50 !== null ? `${p50}ms` : '—'}
                  </div>
                </div>
                <div className="rounded-md border border-default bg-surface-lowest p-2.5">
                  <div className="font-sans text-[11px] text-fg-muted">p95</div>
                  <div className="font-mono text-sm font-semibold text-fg-primary tabular-nums">
                    {p95 !== null ? `${p95}ms` : '—'}
                  </div>
                </div>
                <div className="rounded-md border border-default bg-surface-lowest p-2.5">
                  <div className="font-sans text-[11px] text-fg-muted">p99</div>
                  <div className="font-mono text-sm font-semibold text-fg-primary tabular-nums">
                    {p99 !== null ? `${p99}ms` : '—'}
                  </div>
                </div>
                <div className="rounded-md border border-default bg-surface-lowest p-2.5">
                  <div className="font-sans text-[11px] text-fg-muted">Uptime</div>
                  <div className="font-mono text-sm font-semibold text-primary tabular-nums">
                    {uptimeDisplay !== null
                      ? `${uptimeDisplay.toFixed(1)}%`
                      : `${endpoint.uptimePct.toFixed(1)}%`}
                  </div>
                </div>
              </div>

              {/* Real D1 Probe Latency Samples */}
              <div className="rounded-md border border-default bg-surface-lowest overflow-hidden">
                <div className="px-3 py-2 border-b border-default bg-surface-container flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 font-sans text-xs font-semibold text-fg-primary">
                    <Pulse size={13} className="text-primary" />
                    <span>D1 Probe Samples (24h)</span>
                  </span>
                  <span className="font-mono text-[11px] text-fg-muted">
                    {probes.length} samples
                  </span>
                </div>
                {probes.length === 0 ? (
                  <div className="p-5 text-center text-xs text-fg-muted">
                    No probe samples recorded in D1 yet.
                  </div>
                ) : (
                  <div className="divide-y divide-subtle max-h-60 overflow-y-auto">
                    {probes.map((p, idx) => {
                      const isSlow = p.latencyMs >= 150;
                      const timeStr = new Date(p.ts).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      });
                      return (
                        <div
                          key={`${p.ts}-${idx}`}
                          className="flex items-center justify-between gap-2 px-3 py-1.5 font-mono text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <Clock size={11} className="text-fg-muted shrink-0" />
                            <span className="text-fg-secondary shrink-0">{timeStr}</span>
                            {p.detail && (
                              <span className="text-[11px] text-fg-muted truncate">
                                {p.detail}
                              </span>
                            )}
                          </div>
                          <span
                            className={`font-semibold tabular-nums shrink-0 ${
                              !p.ok
                                ? 'text-error'
                                : isSlow
                                  ? 'text-tertiary'
                                  : 'text-primary'
                            }`}
                          >
                            {Math.round(p.latencyMs)}ms
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Real HTTP Request Log */}
              <div className="rounded-md border border-default bg-surface-lowest overflow-hidden">
                <div className="px-3 py-2 border-b border-default bg-surface-container flex items-center justify-between">
                  <span className="font-sans text-xs font-semibold text-fg-primary">
                    Recent API Requests
                  </span>
                  <span className="font-mono text-[11px] text-fg-muted">
                    {recentRequests.length} latest
                  </span>
                </div>
                {recentRequests.length === 0 ? (
                  <div className="p-5 text-center text-xs text-fg-muted">
                    No logged HTTP requests for {endpoint.path} in the last 24h.
                  </div>
                ) : (
                  <div className="divide-y divide-subtle max-h-52 overflow-y-auto">
                    {recentRequests.map((req) => (
                      <div
                        key={req.id}
                        className="flex items-center justify-between gap-2 px-3 py-1.5 font-mono text-[11px]"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className={`px-1 py-0.5 rounded-sm text-[9px] font-semibold border shrink-0 ${
                              req.status >= 500
                                ? 'bg-error-container/60 border-error/40 text-error'
                                : req.status >= 400
                                  ? 'bg-on-tertiary/50 border-tertiary/40 text-tertiary'
                                  : 'bg-on-primary/50 border-primary/40 text-primary'
                            }`}
                          >
                            {req.status}
                          </span>
                          <span className="text-fg-secondary shrink-0">{req.method}</span>
                          <span className="text-fg-primary truncate">{req.route}</span>
                        </div>
                        <div className="flex items-center gap-2 text-fg-muted shrink-0 tabular-nums">
                          <span>{req.pop}</span>
                          <span className="text-fg-primary font-semibold">
                            {Math.round(req.ms)}ms
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {/* Matching Audit Events */}
          <div className="rounded-md border border-default bg-surface-lowest overflow-hidden">
            <div className="px-3 py-2 border-b border-default bg-surface-container">
              <span className="font-sans text-xs font-semibold text-fg-primary">
                Recent Incidents &amp; Logs
              </span>
            </div>
            {matchingLogs.length === 0 ? (
              <div className="p-6 text-center text-xs text-fg-muted">
                No recent incidents for this endpoint
              </div>
            ) : (
              <div className="divide-y divide-subtle">
                {matchingLogs.map((log) => (
                  <div key={log.id} className="p-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-sans text-xs font-semibold text-fg-primary">
                        <WarningCircle
                          size={13}
                          weight="fill"
                          className={
                            log.level === 'error'
                              ? 'text-error'
                              : log.level === 'warning'
                                ? 'text-tertiary'
                                : 'text-primary'
                          }
                        />
                        {log.title}
                      </span>
                      <span className="font-mono text-[11px] text-fg-muted">
                        {formatRelativeTime(log.createdAt)}
                      </span>
                    </div>
                    <p className="font-mono text-[11px] text-fg-secondary">
                      {log.message}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </aside>
    </div>,
    document.body
  );
};
