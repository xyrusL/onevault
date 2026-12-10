import React from 'react';
import {
  Broadcast,
  Cloud,
  Cpu,
  Database,
  HardDrives,
  Monitor,
  ShieldWarning,
  Stack,
} from '@phosphor-icons/react';
import type { TopologyNode, TopologyNodeStatus } from './topology.types';

export const SCENE_BG_HEX = 0x04070d;
export const CYAN_BASE_HEX = 0x38bdf8;
export const CYAN_GRID_HEX = 0x22d3ee;

export const STATUS_HEX: Record<TopologyNodeStatus, number> = {
  ok: 0x3ddc97,
  degraded: 0xffb020,
  down: 0xff4d5e,
  threat: 0xff2bd6,
};

export const STATUS_CSS: Record<TopologyNodeStatus, string> = {
  ok: '#3ddc97',
  degraded: '#ffb020',
  down: '#ff4d5e',
  threat: '#ff2bd6',
};

export const STATUS_LABEL: Record<TopologyNodeStatus, string> = {
  ok: 'Healthy',
  degraded: 'Degraded',
  down: 'Down',
  threat: 'Threat',
};

export const DIM_NODE_HEX = 0x475569;
export const LATENCY_OK_HEX = 0x3ddc97;
export const LATENCY_WARN_HEX = 0xffb020;
export const LATENCY_BAD_HEX = 0xff4d5e;
export const EDGE_IDLE_HEX = 0x334155;
export const THREAT_HEX = 0xff2bd6;
export const PROBE_HEX = 0x7df9ff;

export function latencyHex(ms: number): number {
  if (ms <= 0) return EDGE_IDLE_HEX;
  if (ms < 100) return LATENCY_OK_HEX;
  if (ms <= 300) return LATENCY_WARN_HEX;
  return LATENCY_BAD_HEX;
}

export function particleColorHex(ms: number, failed: boolean, threat: boolean): number {
  if (threat) return THREAT_HEX;
  if (failed) return LATENCY_BAD_HEX;
  if (ms > 300) return LATENCY_BAD_HEX;
  if (ms >= 100) return LATENCY_WARN_HEX;
  return LATENCY_OK_HEX;
}

/** Particle progress speed (0..1 per sec), strictly inversely proportional to real latency. */
export function particleSpeedFromLatency(ms: number): number {
  const safe = Math.max(4, ms || 25);
  return Math.max(0.14, Math.min(1.4, 1.2 / (1 + safe / 130)));
}

export function isNodeDim(node: TopologyNode): boolean {
  if (node.probe) {
    return !node.probe.ok || (node.probe.stale && node.totals.requests === 0);
  }
  return node.totals.requests === 0;
}

export function fmtMs(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return '—';
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)}s`;
  if (ms >= 100) return `${Math.round(ms)}ms`;
  return `${ms.toFixed(ms < 10 ? 1 : 0)}ms`;
}

export function fmtPct(fraction: number | null | undefined, digits = 1): string {
  if (fraction === null || fraction === undefined || !Number.isFinite(fraction)) return '—';
  return `${(fraction * 100).toFixed(digits)}%`;
}

export function fmtRate(perMin: number): string {
  if (!Number.isFinite(perMin)) return '—';
  if (perMin >= 100) return perMin.toFixed(0);
  if (perMin >= 10) return perMin.toFixed(1);
  return perMin.toFixed(2);
}

export function fmtClock(ts: number): string {
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

export function renderNodeIcon(node: TopologyNode, size = 14): React.ReactElement {
  const props = { size, weight: 'duotone' as const, className: 'shrink-0' };
  if (node.status === 'threat') {
    return React.createElement(ShieldWarning, { ...props, color: STATUS_CSS.threat });
  }
  switch (node.type) {
    case 'user':
      return React.createElement(Monitor, props);
    case 'edge-pop':
      return React.createElement(Broadcast, props);
    case 'worker':
      return React.createElement(Cpu, props);
    case 'd1':
      return React.createElement(Database, props);
    case 'kv':
      return React.createElement(Stack, props);
    case 'external':
      return React.createElement(Cloud, props);
    case 'api':
      return React.createElement(HardDrives, props);
  }
}
