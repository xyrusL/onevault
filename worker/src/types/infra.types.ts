export type InfraRange = 'live' | '1h' | '24h' | '7d' | '30d' | 'custom';
export type InfraNodeType = 'user' | 'edge-pop' | 'worker' | 'api' | 'd1' | 'kv' | 'external';
export type InfraNodeStatus = 'ok' | 'degraded' | 'down' | 'threat';

export interface InfraNodeMetrics {
  p50: number;
  p95: number;
  /** Fraction (0..1) of requests that returned HTTP 5xx */
  errRate: number;
  reqPerMin: number;
}

export interface InfraProbeInfo {
  ok: boolean;
  latencyMs: number;
  avgMs: number;
  p95Ms: number;
  samples: number;
  uptimePct: number;
  ts: number;
  detail: string | null;
  stale: boolean;
}

export interface InfraNode {
  id: string;
  type: InfraNodeType;
  label: string;
  status: InfraNodeStatus;
  metrics: InfraNodeMetrics;
  role?: 'group' | 'route';
  group?: string;
  parentId?: string;
  totals: { requests: number; errors: number; threats: number; recentThreats: number };
  lastTs: number | null;
  probe: InfraProbeInfo | null;
  meta?: Record<string, number | string>;
}

export interface InfraEdge {
  id: string;
  source: string;
  target: string;
  reqPerMin: number;
  avgLatencyMs: number;
  errRate: number;
  count: number;
  /** 'request' = measured on user requests, 'probe' = measured by subsystem probes */
  kind: 'request' | 'probe';
}

export interface InfraTimelineBucket {
  t: number;
  count: number;
  errors: number;
  threats: number;
  avgMs: number;
}

export interface InfraTotals {
  requests: number;
  reqPerSec: number;
  p95: number;
  errRate: number;
  threats: number;
  uptimePct: number | null;
  probeSamples: number;
}

export interface InfraGraphResponse {
  range: InfraRange;
  from: number;
  to: number;
  windowMs: number;
  generatedAt: number;
  empty: boolean;
  nodes: InfraNode[];
  edges: InfraEdge[];
  timeline: InfraTimelineBucket[];
  totals: InfraTotals;
  lastRequestId: number;
  lastProbeId: number;
  lastProbeTs: number;
}

export interface InfraRequestRow {
  id: number;
  ts: number;
  route: string;
  method: string;
  status: number;
  ms: number;
  pop: string;
  ip: string;
  grp: string;
  threat: boolean;
}

export interface InfraProbeRow {
  id: number;
  ts: number;
  target: string;
  ok: boolean;
  ms: number;
}
