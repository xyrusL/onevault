import React, { useEffect, useState } from 'react';
import {
  CaretLeft,
  CaretRight,
  Check,
  ClockCounterClockwise,
  Copy,
  Pulse,
} from '@phosphor-icons/react';
import { BaseModal } from '../../../../shared/components/modals';
import type { DashboardTimeRange } from '../../types/dashboard.types';
import { EndpointModalChart } from './EndpointModalChart';
import {
  HEALTH_STATES,
  classifyLatencyState,
  fmtClock,
  fmtDuration,
  fmtMsFull,
  fmtRelativeAgo,
  getNeutralEndpointIcon,
  type EndpointRowItem,
  type LatencyThresholds,
  type ProbeCheckRow,
} from './api-health-status.utils';
import { HealthStatusBadge } from './HealthStatusBadge';
import type { MemoizedEndpointView, RangeCacheEntry } from './probe-history.store';

interface EndpointDetailModalProps {
  isOpen: boolean;
  item: EndpointRowItem | null;
  pageTimeRange: DashboardTimeRange;
  thresholds: LatencyThresholds;
  nowMs: number;
  prevName?: string | null;
  nextName?: string | null;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
  getRangeEntry: (range: '1h' | '24h' | '7d') => RangeCacheEntry | null;
  getMemoized: (range: '1h' | '24h' | '7d', endpointKey: string) => MemoizedEndpointView | null;
  ensureRange: (range: '1h' | '24h' | '7d', opts?: { force?: boolean; isModalOpen?: boolean }) => Promise<void>;
  onProbeNow: (key: string) => Promise<{ ran: boolean; rateLimited?: boolean; result?: ProbeCheckRow }>;
}

type ModalRange = '1h' | '24h' | '7d';

function initialModalRange(pageRange: DashboardTimeRange): ModalRange {
  if (pageRange === '24h') return '24h';
  if (pageRange === '7d' || pageRange === '30d') return '7d';
  return '1h';
}

export const EndpointDetailModal: React.FC<EndpointDetailModalProps> = ({
  isOpen,
  item,
  pageTimeRange,
  thresholds,
  nowMs,
  prevName,
  nextName,
  onPrev,
  onNext,
  onClose,
  getRangeEntry,
  getMemoized,
  ensureRange,
  onProbeNow,
}) => {
  const [modalRange, setModalRange] = useState<ModalRange>(() => initialModalRange(pageTimeRange));
  const [probing, setProbing] = useState(false);
  const [probeMsg, setProbeMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setModalRange(initialModalRange(pageTimeRange));
  }, [pageTimeRange]);

  // Stale-while-revalidate when modal is open or range changes: 0 requests if fresh cache exists!
  useEffect(() => {
    if (!isOpen || !item) return;
    setProbeMsg(null);
    void ensureRange(modalRange, { isModalOpen: true });
  }, [isOpen, item?.key, modalRange, ensureRange]);

  // Focus trap inside open dialog
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const dialog = document.querySelector('[role="dialog"][aria-modal="true"]');
      if (!dialog) return;
      const focusables = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  if (!item) return null;

  const rangeEntry = getRangeEntry(modalRange);
  const memoView = getMemoized(modalRange, item.key);
  const summary = memoView?.summary ?? null;
  const checks = summary?.checks ?? [];
  const recentChecks = memoView?.recentChecks ?? [];
  const distribution = memoView?.distribution ?? [];
  const incidents = memoView?.incidents ?? [];

  const latestMs = summary?.latest?.latencyMs ?? item.latencyMs ?? null;
  const minMs = summary?.minMs ?? null;
  const avgMs = summary?.avgMs ?? null;
  const p50Ms = summary?.p50Ms ?? null;
  const p95Ms = summary?.p95Ms ?? null;
  const maxMs = summary?.maxMs ?? null;
  const uptimePct = summary?.uptimePct ?? item.uptimePct ?? null;
  const failedCount = summary?.failedCount ?? 0;

  const stateMeta = HEALTH_STATES[item.state];
  const isRefreshing = rangeEntry?.isRefreshing ?? false;
  const showLoading = Boolean(rangeEntry?.showLoading && checks.length === 0);
  const fetchError = rangeEntry?.error ?? null;
  const updatedLabel = rangeEntry?.fetchedAt ? fmtRelativeAgo(rangeEntry.fetchedAt, nowMs) : null;

  const handleProbeNow = async () => {
    setProbing(true);
    setProbeMsg(null);
    try {
      const res = await onProbeNow(item.key);
      if (res.rateLimited) {
        setProbeMsg('Rate-limited: wait 5s between manual probes.');
      } else if (res.ran && res.result) {
        setProbeMsg(
          `Measured ${Math.round(res.result.latencyMs)} ms (${res.result.ok ? 'ok' : 'failed'})`
        );
      }
    } catch {
      setProbeMsg('Probe request failed.');
    } finally {
      setProbing(false);
    }
  };

  const handleCopySummary = async () => {
    const text = [
      `${item.endpoint.name} (${item.endpoint.path}) — ${stateMeta.label} [${modalRange}]`,
      `Latest: ${fmtMsFull(latestMs)} | Min: ${fmtMsFull(minMs)} | Avg: ${fmtMsFull(avgMs)} | p50: ${fmtMsFull(p50Ms)} | p95: ${fmtMsFull(p95Ms)} | Max: ${fmtMsFull(maxMs)}`,
      `Uptime: ${uptimePct !== null ? `${uptimePct.toFixed(2)}%` : '—'} | Failed checks: ${failedCount} | Total checks: ${summary?.totalCount ?? checks.length}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const statCells: { label: string; value: string; msForDot?: number | null; statusDot?: 'slow' | 'down' | null }[] = [
    { label: 'Latest', value: fmtMsFull(latestMs), msForDot: latestMs },
    { label: 'Min', value: fmtMsFull(minMs), msForDot: minMs },
    { label: 'Avg', value: fmtMsFull(avgMs), msForDot: avgMs },
    { label: 'p50', value: fmtMsFull(p50Ms), msForDot: p50Ms },
    { label: 'p95', value: fmtMsFull(p95Ms), msForDot: p95Ms },
    { label: 'Max', value: fmtMsFull(maxMs), msForDot: maxMs },
    {
      label: 'Uptime',
      value: uptimePct !== null ? `${uptimePct.toFixed(2)}%` : '—',
      statusDot: uptimePct !== null && uptimePct < 99 ? 'slow' : null,
    },
    {
      label: 'Failed checks',
      value: String(failedCount),
      statusDot: failedCount > 0 ? 'down' : null,
    },
  ];

  // Header controls placed right next to the close button inside sticky BaseModal header
  const headerActions = (
    <div className="flex items-center gap-2">
      {(updatedLabel || isRefreshing) && (
        <span className="hidden sm:inline-flex items-center gap-1.5 font-mono text-[10px] text-fg-muted tabular-nums mr-1">
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              isRefreshing ? 'bg-emerald-400' : 'bg-zinc-500'
            }`}
          />
          <span>{isRefreshing ? 'Refreshing...' : `Updated ${updatedLabel}`}</span>
        </span>
      )}

      <div className="inline-flex items-center gap-1">
        <button
          type="button"
          onClick={onPrev}
          disabled={!prevName}
          title={prevName ? `Previous: ${prevName}` : 'No previous endpoint'}
          aria-label={prevName ? `Previous endpoint: ${prevName}` : 'No previous endpoint'}
          className="inline-flex items-center justify-center w-7 h-7 rounded border border-default bg-surface-lowest hover:bg-surface-container text-fg-secondary hover:text-fg-primary cursor-pointer disabled:opacity-40"
        >
          <CaretLeft size={13} weight="bold" />
        </button>
        <button
          type="button"
          onClick={onNext}
          disabled={!nextName}
          title={nextName ? `Next: ${nextName}` : 'No next endpoint'}
          aria-label={nextName ? `Next endpoint: ${nextName}` : 'No next endpoint'}
          className="inline-flex items-center justify-center w-7 h-7 rounded border border-default bg-surface-lowest hover:bg-surface-container text-fg-secondary hover:text-fg-primary cursor-pointer disabled:opacity-40"
        >
          <CaretRight size={13} weight="bold" />
        </button>
      </div>
    </div>
  );

  const footer = (
    <div className="flex w-full flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => void handleProbeNow()}
          disabled={probing}
          className="inline-flex items-center gap-1.5 rounded border border-default bg-surface-lowest hover:bg-surface-container px-2.5 py-1 text-xs font-medium text-fg-primary cursor-pointer disabled:opacity-50"
        >
          <Pulse size={13} weight="bold" />
          <span>{probing ? 'Probing...' : 'Probe now'}</span>
        </button>

        <button
          type="button"
          onClick={() => void handleCopySummary()}
          className="inline-flex items-center gap-1.5 rounded border border-default bg-surface-lowest hover:bg-surface-container px-2.5 py-1 text-xs font-medium text-fg-secondary hover:text-fg-primary cursor-pointer"
        >
          {copied ? <Check size={13} weight="bold" className="text-fg-primary" /> : <Copy size={13} />}
          <span>{copied ? 'Copied' : 'Copy summary'}</span>
        </button>

        {probeMsg && (
          <span className="font-mono text-[11px] text-fg-secondary">{probeMsg}</span>
        )}
      </div>

      <button
        type="button"
        onClick={onClose}
        className="rounded border border-default bg-surface-lowest hover:bg-surface-container px-3 py-1 text-xs font-medium text-fg-primary cursor-pointer"
      >
        Close
      </button>
    </div>
  );

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={onClose}
      title={item.endpoint.name}
      subtitle={item.endpoint.path}
      icon={getNeutralEndpointIcon(item.endpoint.category)}
      headerActions={headerActions}
      maxWidthClass="max-w-[900px] max-sm:h-[100dvh] max-sm:max-h-[100dvh] sm:max-h-[85vh]"
      bodyClassName="p-4 space-y-3 overflow-y-auto"
      footer={footer}
    >
      {/* Cached error banner if refresh failed while cached data is shown */}
      {fetchError && (
        <div className="flex items-center justify-between gap-2 rounded border border-red-500/30 bg-red-500/10 px-3 py-1.5 font-mono text-[11px] text-red-400">
          <span>
            {checks.length > 0 ? 'Showing cached data — ' : ''}
            {fetchError}
          </span>
          <button
            type="button"
            onClick={() => void ensureRange(modalRange, { force: true, isModalOpen: true })}
            className="underline font-semibold text-fg-primary cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Status + stored checks + 1h/24h/7d range switch in the stats row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <HealthStatusBadge state={item.state} variant="chip" />
          <span className="font-mono text-[11px] text-fg-muted">
            {summary?.totalCount ?? checks.length} stored checks
          </span>
        </div>

        <div className="inline-flex items-center gap-0.5 rounded border border-default bg-surface-lowest p-0.5 font-mono text-[11px]">
          {(['1h', '24h', '7d'] as ModalRange[]).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setModalRange(r)}
              className={`px-2 py-0.5 rounded cursor-pointer ${
                modalRange === r
                  ? 'bg-surface-high text-fg-primary font-semibold'
                  : 'text-fg-muted hover:text-fg-primary'
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {/* 2 Rows of 4 Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {statCells.map((cell) => {
          const dotState =
            cell.statusDot ??
            (cell.msForDot !== undefined && cell.msForDot !== null
              ? classifyLatencyState(cell.msForDot, true, thresholds)
              : null);
          return (
            <div
              key={cell.label}
              className="rounded border border-default bg-surface-lowest px-3 py-1.5"
            >
              <div className="font-sans text-[10px] uppercase tracking-wider text-fg-muted">
                {cell.label}
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 font-mono text-sm font-semibold tabular-nums text-fg-primary">
                {dotState && (
                  <span
                    className="h-1.5 w-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: HEALTH_STATES[dotState].hex }}
                    aria-hidden="true"
                  />
                )}
                <span>{cell.value}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Main Chart (~260px so Recent checks & Incidents stay visible on 1080p) */}
      <EndpointModalChart checks={checks} thresholds={thresholds} loading={showLoading} />

      {/* State Distribution Stacked Bar */}
      <div className="rounded border border-default bg-surface-lowest p-2.5 space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="font-sans text-xs font-semibold text-fg-primary">
            State distribution ({modalRange})
          </span>
          <span className="font-mono text-[11px] text-fg-muted tabular-nums">
            {checks.length} points
          </span>
        </div>

        {checks.length === 0 ? (
          <div className="h-1.5 rounded-[3px] bg-surface-container" />
        ) : (
          <>
            <div className="flex h-1.5 w-full rounded-[3px] overflow-hidden bg-surface-container gap-[2px]">
              {distribution.map((d) => (
                <div
                  key={d.key}
                  style={{ width: `${d.pct}%`, backgroundColor: HEALTH_STATES[d.key].hex }}
                  title={`${HEALTH_STATES[d.key].label}: ${d.pct.toFixed(1)}%`}
                />
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] tabular-nums">
              {distribution.map((d) => (
                <HealthStatusBadge
                  key={d.key}
                  state={d.key}
                  variant="inline"
                  suffixText={`${d.pct.toFixed(1)}%`}
                />
              ))}
            </div>
          </>
        )}
      </div>

      {/* Last 20 Checks + Incidents */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <div className="lg:col-span-7 rounded border border-default bg-surface-lowest overflow-hidden">
          <div className="px-3 py-2 border-b border-default font-sans text-xs font-semibold text-fg-primary">
            Recent checks (last 20)
          </div>
          {recentChecks.length === 0 ? (
            <div className="p-3 font-mono text-xs text-fg-muted">No checks in this range.</div>
          ) : (
            <div className="max-h-52 overflow-y-auto divide-y divide-default font-mono text-[11px] tabular-nums">
              {recentChecks.map((chk) => {
                const st = classifyLatencyState(chk.latencyMs, chk.ok, thresholds);
                return (
                  <div key={chk.id} className="grid grid-cols-12 items-center gap-2 px-3 py-1.5">
                    <span className="col-span-3 text-fg-muted">{fmtClock(chk.ts)}</span>
                    <span className="col-span-2 text-right text-fg-primary">
                      {fmtMsFull(chk.latencyMs)}
                    </span>
                    <span className="col-span-3 flex justify-center">
                      <HealthStatusBadge state={st} variant="inline" />
                    </span>
                    <span className="col-span-1 text-fg-secondary uppercase text-[10px]">
                      {chk.result}
                    </span>
                    <span className="col-span-3 text-right text-[10px] text-fg-muted">
                      {chk.workerMs !== null && chk.d1Ms !== null
                        ? `W ${Math.round(chk.workerMs)} · D1 ${Math.round(chk.d1Ms)}`
                        : '—'}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded border border-default bg-surface-lowest overflow-hidden">
          <div className="px-3 py-2 border-b border-default flex items-center gap-1.5 font-sans text-xs font-semibold text-fg-primary">
            <ClockCounterClockwise size={13} />
            <span>Incidents ({incidents.length})</span>
          </div>
          {incidents.length === 0 ? (
            <div className="p-3 font-mono text-xs text-fg-muted">
              No Slow, Very slow, or Down incidents in this range.
            </div>
          ) : (
            <div className="max-h-52 overflow-y-auto divide-y divide-default font-mono text-[11px] tabular-nums">
              {incidents.map((inc) => (
                <div key={inc.id} className="px-3 py-2 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-fg-muted">
                      <HealthStatusBadge state={inc.fromState} variant="inline" />
                      <span aria-hidden="true">→</span>
                      <HealthStatusBadge state={inc.toState} variant="inline" />
                    </span>
                    <span className="text-fg-secondary">
                      {inc.recoveredTs ? fmtDuration(inc.durationMs) : 'Ongoing'}
                    </span>
                  </div>
                  <div className="text-[10px] text-fg-muted flex items-center justify-between">
                    <span>{fmtClock(inc.startedTs)}</span>
                    <span>peak {fmtMsFull(inc.peakMs)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </BaseModal>
  );
};
