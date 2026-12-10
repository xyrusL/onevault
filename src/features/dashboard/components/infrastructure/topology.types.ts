export type TopologyRange = 'live' | '1h' | '24h' | '7d' | '30d' | 'custom';
export type TopologyLayer = 'all' | 'traffic' | 'health';
export type TopologyNodeType = 'user' | 'edge-pop' | 'worker' | 'api' | 'd1' | 'kv' | 'external';
export type TopologyNodeStatus = 'ok' | 'degraded' | 'down' | 'threat';
export type TopologyConnectionMode = 'idle' | 'sse' | 'polling' | 'offline';

export interface TopologyNodeMetrics {
  p50: number;
  p95: number;
  errRate: number;
  reqPerMin: number;
}

export interface TopologyProbeInfo {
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

export interface TopologyNode {
  id: string;
  type: TopologyNodeType;
  label: string;
  status: TopologyNodeStatus;
  metrics: TopologyNodeMetrics;
  role?: 'group' | 'route';
  group?: string;
  parentId?: string;
  totals: { requests: number; errors: number; threats: number; recentThreats: number };
  lastTs: number | null;
  probe: TopologyProbeInfo | null;
  meta?: Record<string, number | string>;
}

export interface TopologyEdge {
  id: string;
  source: string;
  target: string;
  reqPerMin: number;
  avgLatencyMs: number;
  errRate: number;
  count: number;
  kind: 'request' | 'probe';
}

export interface TopologyTimelineBucket {
  t: number;
  count: number;
  errors: number;
  threats: number;
  avgMs: number;
}

export interface TopologyGraph {
  range: TopologyRange;
  from: number;
  to: number;
  windowMs: number;
  generatedAt: number;
  empty: boolean;
  nodes: TopologyNode[];
  edges: TopologyEdge[];
  timeline: TopologyTimelineBucket[];
  lastRequestId: number;
  lastProbeId: number;
  lastProbeTs: number;
}

export interface TopologyRequestRow {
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

export interface TopologyProbeRow {
  id: number;
  ts: number;
  target: string;
  ok: boolean;
  ms: number;
}

export interface TopologyBatch {
  requests: TopologyRequestRow[];
  probes: TopologyProbeRow[];
  lastRequestId: number;
  lastProbeId: number;
}

export interface TopologyNodeDetail {
  id: string;
  from: number;
  to: number;
  history: { t: number; count: number; avgMs: number; maxMs: number; errors: number }[];
  recent: TopologyRequestRow[];
  statuses: { status: number; count: number }[];
  methods: { method: string; count: number }[];
  probes: { ts: number; ok: boolean; latencyMs: number; detail: string | null }[];
}
