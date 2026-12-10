import React from 'react';
import {
  Fingerprint,
  HardDrives,
  Notebook,
  PaperPlaneTilt,
  ShareNetwork,
  UserCheck,
} from '@phosphor-icons/react';
import type { ApiEndpointHealth } from '../../types/dashboard.types';

export interface LatencyThresholds {
  fastMaxMs: number;
  normalMaxMs: number;
  slowMaxMs: number;
}

export const DEFAULT_THRESHOLDS: LatencyThresholds = {
  fastMaxMs: 150,
  normalMaxMs: 400,
  slowMaxMs: 800,
};

const THRESHOLDS_STORAGE_KEY = 'onevault-api-health-thresholds';

export function loadThresholds(): LatencyThresholds {
  try {
    const raw = localStorage.getItem(THRESHOLDS_STORAGE_KEY);
    if (!raw) return DEFAULT_THRESHOLDS;
    const p = JSON.parse(raw) as Partial<LatencyThresholds>;
    const fast = Number(p.fastMaxMs);
    const normal = Number(p.normalMaxMs);
    const slow = Number(p.slowMaxMs);
    if (
      Number.isFinite(fast) &&
      Number.isFinite(normal) &&
      Number.isFinite(slow) &&
      fast >= 10 &&
      normal > fast &&
      slow > normal
    ) {
      return { fastMaxMs: Math.round(fast), normalMaxMs: Math.round(normal), slowMaxMs: Math.round(slow) };
    }
    return DEFAULT_THRESHOLDS;
  } catch {
    return DEFAULT_THRESHOLDS;
  }
}

export function saveThresholds(t: LatencyThresholds): void {
  try {
    localStorage.setItem(THRESHOLDS_STORAGE_KEY, JSON.stringify(t));
  } catch {
    // ignore storage errors
  }
}

export type HealthStateKey =
  | 'fast'
  | 'normal'
  | 'slow'
  | 'very-slow'
  | 'down'
  | 'no-data';

export interface HealthStateMeta {
  key: HealthStateKey;
  label: string;
  symbol: string;
  hex: string;
  rank: number;
}

export const HEALTH_STATES: Record<HealthStateKey, HealthStateMeta> = {
  down: {
    key: 'down',
    label: 'Down',
    symbol: '■',
    hex: '#D95353',
    rank: 0,
  },
  'very-slow': {
    key: 'very-slow',
    label: 'Very slow',
    symbol: '◆',
    hex: '#D9742B',
    rank: 1,
  },
  slow: {
    key: 'slow',
    label: 'Slow',
    symbol: '▲',
    hex: '#D9A23A',
    rank: 2,
  },
  normal: {
    key: 'normal',
    label: 'Normal',
    symbol: '●',
    hex: '#4B8FE2',
    rank: 3,
  },
  fast: {
    key: 'fast',
    label: 'Fast',
    symbol: '●',
    hex: '#3FB97A',
    rank: 4,
  },
  'no-data': {
    key: 'no-data',
    label: 'No data',
    symbol: '○',
    hex: '#6B7280',
    rank: 5,
  },
};

export const HEALTH_STATE_ORDER: HealthStateKey[] = [
  'fast',
  'normal',
  'slow',
  'very-slow',
  'down',
  'no-data',
];

export function classifyLatencyState(
  latencyMs: number | null | undefined,
  ok: boolean,
  thresholds: LatencyThresholds
): HealthStateKey {
  if (latencyMs === null || latencyMs === undefined || !Number.isFinite(latencyMs) || latencyMs <= 0) {
    return ok ? 'no-data' : 'down';
  }
  if (!ok) return 'down';
  if (latencyMs < thresholds.fastMaxMs) return 'fast';
  if (latencyMs <= thresholds.normalMaxMs) return 'normal';
  if (latencyMs <= thresholds.slowMaxMs) return 'slow';
  return 'very-slow';
}

export interface ProbeCheckRow {
  id: number;
  ts: number;
  ok: boolean;
  latencyMs: number;
  workerMs: number | null;
  d1Ms: number | null;
  result: 'ok' | 'error' | 'timeout';
  detail: string | null;
}

export interface ProbeEndpointSummary {
  target: string;
  key: string;
  totalCount: number;
  failedCount: number;
  uptimePct: number | null;
  minMs: number | null;
  avgMs: number | null;
  p50Ms: number | null;
  p95Ms: number | null;
  maxMs: number | null;
  latest: ProbeCheckRow | null;
  checks: ProbeCheckRow[];
  recentChecks?: ProbeCheckRow[];
}

export interface EndpointRowItem {
  key: string;
  endpoint: ApiEndpointHealth;
  hasData: boolean;
  state: HealthStateKey;
  latencyMs: number | null;
  uptimePct: number | null;
  lastCheckedTs: number | null;
  checks: ProbeCheckRow[];
  summary: ProbeEndpointSummary | null;
}

export interface EdgePingSample {
  ts: number;
  time: string;
  latencyMs: number;
  status: 'ok' | 'error';
}

export interface ProbeIncident {
  id: string;
  endpointKey: string;
  endpointName: string;
  fromState: HealthStateKey;
  toState: HealthStateKey;
  startedTs: number;
  recoveredTs: number | null;
  durationMs: number;
  peakMs: number;
}

export function isDegradedState(state: HealthStateKey): boolean {
  return state === 'slow' || state === 'very-slow' || state === 'down';
}

/**
 * Derives real state-change incidents (entering Slow, Very slow, or Down and recovering)
 * chronologically from stored probe_log checks.
 */
export function computeProbeIncidents(
  checks: ProbeCheckRow[],
  endpointKey: string,
  endpointName: string,
  thresholds: LatencyThresholds,
  nowMs = Date.now()
): ProbeIncident[] {
  if (checks.length === 0) return [];
  const incidents: ProbeIncident[] = [];
  let active: {
    fromState: HealthStateKey;
    toState: HealthStateKey;
    startedTs: number;
    peakMs: number;
  } | null = null;
  let prevState: HealthStateKey = 'fast';

  for (const chk of checks) {
    const st = classifyLatencyState(chk.latencyMs, chk.ok, thresholds);
    if (st === 'no-data') continue;

    if (isDegradedState(st)) {
      if (!active) {
        active = {
          fromState: isDegradedState(prevState) ? 'normal' : prevState,
          toState: st,
          startedTs: chk.ts,
          peakMs: chk.latencyMs,
        };
      } else {
        if (HEALTH_STATES[st].rank < HEALTH_STATES[active.toState].rank) {
          active.toState = st;
        }
        if (chk.latencyMs > active.peakMs) active.peakMs = chk.latencyMs;
      }
    } else if (active) {
      incidents.push({
        id: `${endpointKey}-${active.startedTs}`,
        endpointKey,
        endpointName,
        fromState: active.fromState,
        toState: active.toState,
        startedTs: active.startedTs,
        recoveredTs: chk.ts,
        durationMs: Math.max(0, chk.ts - active.startedTs),
        peakMs: active.peakMs,
      });
      active = null;
    }
    prevState = st;
  }

  if (active) {
    incidents.push({
      id: `${endpointKey}-${active.startedTs}`,
      endpointKey,
      endpointName,
      fromState: active.fromState,
      toState: active.toState,
      startedTs: active.startedTs,
      recoveredTs: null,
      durationMs: Math.max(0, nowMs - active.startedTs),
      peakMs: active.peakMs,
    });
  }

  return incidents.reverse();
}

export function fmtMsFull(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return '—';
  return `${Math.round(ms)} ms`;
}

export function fmtDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '—';
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${s % 60}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

export function fmtRelativeAgo(isoOrMs: string | number | null | undefined, nowMs: number): string {
  if (!isoOrMs) return '—';
  const t = typeof isoOrMs === 'number' ? isoOrMs : new Date(isoOrMs).getTime();
  if (Number.isNaN(t)) return '—';
  const sec = Math.max(0, Math.round((nowMs - t) / 1000));
  if (sec < 60) return `${sec}s ago`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m ago`;
  if (sec < 86400) return `${Math.floor(sec / 3600)}h ago`;
  return `${Math.floor(sec / 86400)}d ago`;
}

export function fmtClock(ts: number): string {
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

export function computeSummaryStats(values: number[]): {
  min: number;
  avg: number;
  p50: number;
  p95: number;
  max: number;
} | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  const pick = (pct: number) =>
    sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil((sorted.length * pct) / 100) - 1))];
  return {
    min: sorted[0],
    avg: sum / sorted.length,
    p50: pick(50),
    p95: pick(95),
    max: sorted[sorted.length - 1],
  };
}

export function getNeutralEndpointIcon(category: string): React.ReactElement {
  const props = { size: 14, weight: 'duotone' as const, className: 'text-fg-secondary shrink-0' };
  switch (category) {
    case 'notes':
      return React.createElement(Notebook, props);
    case 'mail':
      return React.createElement(PaperPlaneTilt, props);
    case 'credentials':
    case 'two_factor':
      return React.createElement(Fingerprint, props);
    case 'auth':
      return React.createElement(UserCheck, props);
    case 'backup':
      return React.createElement(HardDrives, props);
    default:
      return React.createElement(ShareNetwork, props);
  }
}
