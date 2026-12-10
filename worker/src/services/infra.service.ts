import {
  API_GROUPS,
  OTHER_GROUP,
  groupCaseSql,
  groupKeyOf,
  isThreatRequest,
  threatSql,
} from '../lib/infra-routes';
import type {
  InfraEdge,
  InfraGraphResponse,
  InfraNode,
  InfraNodeStatus,
  InfraProbeInfo,
  InfraProbeRow,
  InfraRange,
  InfraRequestRow,
  InfraTimelineBucket,
} from '../types/infra.types';

const LIVE_WINDOW_MS = 5 * 60_000;
const PROBE_FRESH_MS = 5 * 60_000;
const MAX_USER_NODES = 10;
const MAX_ROUTES_PER_GROUP = 12;
const TIMELINE_BUCKETS = 60;

const RANGE_MS: Record<Exclude<InfraRange, 'custom'>, number> = {
  live: LIVE_WINDOW_MS,
  '1h': 60 * 60_000,
  '24h': 24 * 60 * 60_000,
  '7d': 7 * 24 * 60 * 60_000,
  '30d': 30 * 24 * 60 * 60_000,
};

interface AggRow {
  k: string;
  n: number;
  avg: number | null;
  errs: number;
  threats: number;
  last: number | null;
  p50: number | null;
  p95: number | null;
}

interface Agg {
  n: number;
  avg: number;
  errs: number;
  threats: number;
  last: number | null;
  p50: number;
  p95: number;
}

export interface InfraWindow {
  range: InfraRange;
  from: number;
  to: number;
  windowMs: number;
}

export function resolveWindow(range: InfraRange, fromParam?: number, toParam?: number): InfraWindow {
  const now = Date.now();
  if (range === 'custom' && fromParam && toParam && toParam > fromParam) {
    return { range, from: fromParam, to: Math.min(toParam, now + 60_000), windowMs: toParam - fromParam };
  }
  const key = range === 'custom' ? '24h' : range;
  const windowMs = RANGE_MS[key];
  return { range: range === 'custom' ? '24h' : range, from: now - windowMs, to: now, windowMs };
}

const GROUP_SQL = groupCaseSql('route');

function toAgg(row: AggRow | undefined): Agg {
  return {
    n: row?.n ?? 0,
    avg: row?.avg ?? 0,
    errs: row?.errs ?? 0,
    threats: row?.threats ?? 0,
    last: row?.last ?? null,
    p50: row?.p50 ?? 0,
    p95: row?.p95 ?? 0,
  };
}

/**
 * Aggregates request_log by an arbitrary key expression.
 * Percentiles are computed in SQL (nearest-rank via ROW_NUMBER) so they come straight from D1 rows.
 */
async function aggregateRequests(
  db: D1Database,
  keyExpr: string,
  from: number,
  to: number,
  extraWhere = '',
  extraBinds: unknown[] = []
): Promise<Map<string, Agg>> {
  const sql = `
    WITH r AS (
      SELECT ${keyExpr} AS k, duration_ms AS d, status AS s, route AS rt, ts,
        ROW_NUMBER() OVER (PARTITION BY ${keyExpr} ORDER BY duration_ms) AS rn,
        COUNT(*) OVER (PARTITION BY ${keyExpr}) AS n
      FROM request_log
      WHERE ts >= ? AND ts <= ? ${extraWhere}
    )
    SELECT k, MAX(n) AS n, AVG(d) AS avg,
      SUM(CASE WHEN s >= 500 THEN 1 ELSE 0 END) AS errs,
      SUM(CASE WHEN ${threatSql('s', 'rt')} THEN 1 ELSE 0 END) AS threats,
      MAX(ts) AS last,
      MAX(CASE WHEN rn = (n * 50 + 99) / 100 THEN d END) AS p50,
      MAX(CASE WHEN rn = (n * 95 + 99) / 100 THEN d END) AS p95
    FROM r GROUP BY k`;
  const res = await db
    .prepare(sql)
    .bind(from, to, ...extraBinds)
    .all<AggRow>();
  const map = new Map<string, Agg>();
  for (const row of res.results ?? []) map.set(String(row.k), toAgg(row));
  return map;
}

async function aggregateProbes(db: D1Database, from: number, to: number) {
  const res = await db
    .prepare(
      `WITH r AS (
         SELECT target AS k, latency_ms AS d, ok, ts,
           ROW_NUMBER() OVER (PARTITION BY target ORDER BY latency_ms) AS rn,
           COUNT(*) OVER (PARTITION BY target) AS n
         FROM probe_log WHERE ts >= ? AND ts <= ?
       )
       SELECT k, MAX(n) AS n, AVG(d) AS avg, SUM(CASE WHEN ok = 0 THEN 1 ELSE 0 END) AS fails,
         MAX(CASE WHEN rn = (n * 95 + 99) / 100 THEN d END) AS p95,
         MAX(CASE WHEN rn = (n * 50 + 99) / 100 THEN d END) AS p50
       FROM r GROUP BY k`
    )
    .bind(from, to)
    .all<{ k: string; n: number; avg: number; fails: number; p95: number; p50: number }>();
  return res.results ?? [];
}

async function latestProbes(db: D1Database) {
  const res = await db
    .prepare(
      `SELECT id, target, ok, latency_ms, ts, detail FROM probe_log
       WHERE id IN (SELECT MAX(id) FROM probe_log GROUP BY target)`
    )
    .all<{ id: number; target: string; ok: number; latency_ms: number; ts: number; detail: string | null }>();
  return res.results ?? [];
}

function buildProbeInfo(
  target: string,
  latest: Awaited<ReturnType<typeof latestProbes>>,
  agg: Awaited<ReturnType<typeof aggregateProbes>>,
  now: number
): InfraProbeInfo | null {
  const last = latest.find((p) => p.target === target);
  if (!last) return null;
  const a = agg.find((p) => p.k === target);
  const samples = a?.n ?? 0;
  const fails = a?.fails ?? 0;
  return {
    ok: last.ok === 1,
    latencyMs: last.latency_ms,
    avgMs: a?.avg ?? last.latency_ms,
    p95Ms: a?.p95 ?? last.latency_ms,
    samples,
    uptimePct: samples > 0 ? (100 * (samples - fails)) / samples : last.ok === 1 ? 100 : 0,
    ts: last.ts,
    detail: last.detail,
    stale: now - last.ts > PROBE_FRESH_MS,
  };
}

function statusOf(
  agg: Agg,
  probe: InfraProbeInfo | null,
  recentThreats: number
): InfraNodeStatus {
  const errRate = agg.n > 0 ? agg.errs / agg.n : 0;
  const probeFresh = probe && !probe.stale;
  if (probeFresh && !probe.ok) return 'down';
  if (agg.n >= 5 && errRate >= 0.5) return 'down';
  if (recentThreats > 0) return 'threat';
  if (agg.n >= 3 && errRate >= 0.05) return 'degraded';
  if (probeFresh && probe.latencyMs > 500) return 'degraded';
  if (agg.p95 > 2000) return 'degraded';
  return 'ok';
}

function metricsOf(agg: Agg, windowMin: number) {
  return {
    p50: Math.round(agg.p50),
    p95: Math.round(agg.p95),
    errRate: agg.n > 0 ? agg.errs / agg.n : 0,
    reqPerMin: agg.n / windowMin,
  };
}

function totalsOf(agg: Agg, recentThreats = 0) {
  return { requests: agg.n, errors: agg.errs, threats: agg.threats, recentThreats };
}

async function buildTimeline(db: D1Database, from: number, to: number): Promise<InfraTimelineBucket[]> {
  const bucketMs = Math.max(1000, Math.ceil((to - from) / TIMELINE_BUCKETS));
  const res = await db
    .prepare(
      `SELECT CAST((ts - ?) / ? AS INTEGER) AS b, COUNT(*) AS n, AVG(duration_ms) AS avg,
         SUM(CASE WHEN status >= 500 THEN 1 ELSE 0 END) AS errs,
         SUM(CASE WHEN ${threatSql()} THEN 1 ELSE 0 END) AS th
       FROM request_log WHERE ts >= ? AND ts <= ? GROUP BY b`
    )
    .bind(from, bucketMs, from, to)
    .all<{ b: number; n: number; avg: number; errs: number; th: number }>();
  const byBucket = new Map<number, { n: number; avg: number; errs: number; th: number }>();
  for (const row of res.results ?? []) byBucket.set(row.b, row);
  const out: InfraTimelineBucket[] = [];
  for (let i = 0; i < TIMELINE_BUCKETS; i += 1) {
    const row = byBucket.get(i);
    out.push({
      t: from + i * bucketMs,
      count: row?.n ?? 0,
      errors: row?.errs ?? 0,
      threats: row?.th ?? 0,
      avgMs: row?.avg ?? 0,
    });
  }
  return out;
}

function edgeFrom(
  source: string,
  target: string,
  count: number,
  avgLatencyMs: number,
  errs: number,
  windowMin: number,
  kind: 'request' | 'probe' = 'request'
): InfraEdge {
  return {
    id: `${source}>${target}`,
    source,
    target,
    reqPerMin: count / windowMin,
    avgLatencyMs,
    errRate: count > 0 ? errs / count : 0,
    count,
    kind,
  };
}

export const infraService = {
  async buildGraph(db: D1Database, win: InfraWindow): Promise<InfraGraphResponse> {
    const now = Date.now();
    const { from, to, windowMs } = win;
    const windowMin = Math.max(windowMs / 60_000, 1 / 60);

    const [
      workerMap,
      popMap,
      groupMap,
      routeMap,
      userMap,
      recentThreatRows,
      probeAgg,
      probeLatest,
      timeline,
      maxIds,
    ] = await Promise.all([
      aggregateRequests(db, `'worker'`, from, to),
      aggregateRequests(db, 'pop', from, to),
      aggregateRequests(db, GROUP_SQL, from, to),
      aggregateRequests(db, 'route', from, to),
      aggregateRequests(db, 'ip_hash', from, to),
      db
        .prepare(
          `SELECT ${GROUP_SQL} AS g, route, COUNT(*) AS n FROM request_log
           WHERE ts >= ? AND ts <= ? AND ${threatSql()} GROUP BY g, route`
        )
        .bind(from, to)
        .all<{ g: string; route: string; n: number }>(),
      aggregateProbes(db, from, to),
      latestProbes(db),
      buildTimeline(db, from, to),
      db
        .prepare(
          `SELECT (SELECT COALESCE(MAX(id), 0) FROM request_log) AS rid,
                  (SELECT COALESCE(MAX(id), 0) FROM probe_log) AS pid,
                  (SELECT COALESCE(MAX(ts), 0) FROM probe_log) AS pts`
        )
        .first<{ rid: number; pid: number; pts: number }>(),
    ]);

    const recentByGroup = new Map<string, number>();
    const recentByRoute = new Map<string, number>();
    let recentTotal = 0;
    for (const row of recentThreatRows.results ?? []) {
      recentByGroup.set(row.g, (recentByGroup.get(row.g) ?? 0) + row.n);
      recentByRoute.set(row.route, (recentByRoute.get(row.route) ?? 0) + row.n);
      recentTotal += row.n;
    }

    const worker = workerMap.get('worker') ?? toAgg(undefined);
    const nodes: InfraNode[] = [];
    const edges: InfraEdge[] = [];

    // ── Users (top clients by volume + one aggregate bucket) ────────────────────────────
    const rankedUsers = [...userMap.entries()].sort((a, b) => b[1].n - a[1].n);
    const topUsers = rankedUsers.slice(0, MAX_USER_NODES);
    const topUserIds = topUsers.map(([id]) => id);
    for (const [hash, agg] of topUsers) {
      nodes.push({
        id: `user:${hash}`,
        type: 'user',
        label: `client ${hash.slice(0, 6)}`,
        status: agg.threats > 0 ? 'threat' : statusOf(agg, null, 0),
        metrics: metricsOf(agg, windowMin),
        totals: totalsOf(agg),
        lastTs: agg.last,
        probe: null,
      });
    }

    const placeholders = topUserIds.map(() => '?').join(',');
    let otherUsers: Agg | null = null;
    if (rankedUsers.length > MAX_USER_NODES) {
      const m = await aggregateRequests(
        db,
        `'others'`,
        from,
        to,
        `AND ip_hash NOT IN (${placeholders})`,
        topUserIds
      );
      otherUsers = m.get('others') ?? null;
      if (otherUsers) {
        nodes.push({
          id: 'users:other',
          type: 'user',
          label: `+${rankedUsers.length - MAX_USER_NODES} more clients`,
          status: otherUsers.threats > 0 ? 'threat' : statusOf(otherUsers, null, 0),
          metrics: metricsOf(otherUsers, windowMin),
          totals: totalsOf(otherUsers),
          lastTs: otherUsers.last,
          probe: null,
          meta: { clients: rankedUsers.length - MAX_USER_NODES },
        });
      }
    }

    // ── user → pop edges ───────────────────────────────────────────────────────────────
    if (topUserIds.length > 0) {
      const up = await db
        .prepare(
          `SELECT ip_hash AS u, pop, COUNT(*) AS n, AVG(duration_ms) AS avg,
             SUM(CASE WHEN status >= 500 THEN 1 ELSE 0 END) AS errs
           FROM request_log WHERE ts >= ? AND ts <= ? AND ip_hash IN (${placeholders})
           GROUP BY ip_hash, pop`
        )
        .bind(from, to, ...topUserIds)
        .all<{ u: string; pop: string; n: number; avg: number; errs: number }>();
      for (const row of up.results ?? []) {
        edges.push(edgeFrom(`user:${row.u}`, `pop:${row.pop}`, row.n, row.avg, row.errs, windowMin));
      }
      if (otherUsers) {
        const op = await db
          .prepare(
            `SELECT pop, COUNT(*) AS n, AVG(duration_ms) AS avg,
               SUM(CASE WHEN status >= 500 THEN 1 ELSE 0 END) AS errs
             FROM request_log WHERE ts >= ? AND ts <= ? AND ip_hash NOT IN (${placeholders})
             GROUP BY pop`
          )
          .bind(from, to, ...topUserIds)
          .all<{ pop: string; n: number; avg: number; errs: number }>();
        for (const row of op.results ?? []) {
          edges.push(edgeFrom('users:other', `pop:${row.pop}`, row.n, row.avg, row.errs, windowMin));
        }
      }
    }

    // ── Edge POPs ──────────────────────────────────────────────────────────────────────
    for (const [pop, agg] of popMap) {
      nodes.push({
        id: `pop:${pop}`,
        type: 'edge-pop',
        label: pop === 'unknown' ? 'edge (unknown POP)' : `POP ${pop}`,
        status: statusOf(agg, null, 0),
        metrics: metricsOf(agg, windowMin),
        totals: totalsOf(agg),
        lastTs: agg.last,
        probe: null,
      });
      edges.push(edgeFrom(`pop:${pop}`, 'worker', agg.n, agg.avg, agg.errs, windowMin));
    }

    // ── Worker ─────────────────────────────────────────────────────────────────────────
    nodes.push({
      id: 'worker',
      type: 'worker',
      label: 'onevault-worker',
      status: statusOf(worker, null, recentTotal),
      metrics: metricsOf(worker, windowMin),
      totals: totalsOf(worker, recentTotal),
      lastTs: worker.last,
      probe: null,
    });

    // ── API groups + route satellites ──────────────────────────────────────────────────
    const d1Probe = buildProbeInfo('d1', probeLatest, probeAgg, now);
    const extProbe = buildProbeInfo('external:cloudflare', probeLatest, probeAgg, now);

    const routesByGroup = new Map<string, [string, Agg][]>();
    for (const [route, agg] of routeMap) {
      const g = groupKeyOf(route);
      const list = routesByGroup.get(g) ?? [];
      list.push([route, agg]);
      routesByGroup.set(g, list);
    }

    const groupDefs = [...API_GROUPS, OTHER_GROUP];
    for (const def of groupDefs) {
      const agg = groupMap.get(def.key) ?? toAgg(undefined);
      if (def.key === OTHER_GROUP.key && agg.n === 0) continue;

      const probe = buildProbeInfo(`api:${def.key}`, probeLatest, probeAgg, now);
      const recent = recentByGroup.get(def.key) ?? 0;
      const sorted = (routesByGroup.get(def.key) ?? []).sort((a, b) => b[1].n - a[1].n);
      const shown = sorted.slice(0, MAX_ROUTES_PER_GROUP);
      const groupId = `api:${def.key}`;

      nodes.push({
        id: groupId,
        type: 'api',
        role: 'group',
        group: def.key,
        label: def.label,
        status: statusOf(agg, probe, recent),
        metrics: metricsOf(agg, windowMin),
        totals: totalsOf(agg, recent),
        lastTs: agg.last,
        probe,
        meta: { routes: sorted.length, hiddenRoutes: Math.max(0, sorted.length - shown.length) },
      });

      edges.push(edgeFrom('worker', groupId, agg.n, agg.avg, agg.errs, windowMin));

      for (const [route, ragg] of shown) {
        const routeId = `route:${def.key}:${route}`;
        const rRecent = recentByRoute.get(route) ?? 0;
        nodes.push({
          id: routeId,
          type: 'api',
          role: 'route',
          group: def.key,
          parentId: groupId,
          label: route,
          status: statusOf(ragg, null, rRecent),
          metrics: metricsOf(ragg, windowMin),
          totals: totalsOf(ragg, rRecent),
          lastTs: ragg.last,
          probe: null,
        });
        edges.push(edgeFrom(groupId, routeId, ragg.n, ragg.avg, ragg.errs, windowMin));
      }

      // Storage + external dependencies (latency = subsystem probe, not user requests)
      if (def.key !== OTHER_GROUP.key) {
        edges.push(
          edgeFrom(
            groupId,
            'd1',
            agg.n,
            d1Probe?.avgMs ?? 0,
            probe && !probe.ok ? agg.n : 0,
            windowMin,
            'probe'
          )
        );
        if (def.usesCloudflareApi && extProbe) {
          edges.push(
            edgeFrom(
              groupId,
              'external:cloudflare',
              agg.n,
              extProbe.avgMs,
              !extProbe.ok ? agg.n : 0,
              windowMin,
              'probe'
            )
          );
        }
      }
    }

    // ── D1 + external nodes (metrics are probe-derived) ────────────────────────────────
    const probeAggFor = (target: string): Agg => {
      const a = probeAgg.find((p) => p.k === target);
      return {
        n: a?.n ?? 0,
        avg: a?.avg ?? 0,
        errs: a?.fails ?? 0,
        threats: 0,
        last: null,
        p50: a?.p50 ?? 0,
        p95: a?.p95 ?? 0,
      };
    };

    const d1Agg = probeAggFor('d1');
    nodes.push({
      id: 'd1',
      type: 'd1',
      label: 'D1 · onevault-storage',
      status: statusOf({ ...d1Agg, n: 0, errs: 0 }, d1Probe, 0),
      metrics: {
        p50: Math.round(d1Agg.p50),
        p95: Math.round(d1Agg.p95),
        errRate: d1Agg.n > 0 ? d1Agg.errs / d1Agg.n : 0,
        reqPerMin: worker.n / windowMin,
      },
      totals: { requests: worker.n, errors: d1Agg.errs, threats: 0, recentThreats: 0 },
      lastTs: d1Probe?.ts ?? null,
      probe: d1Probe,
      meta: { source: 'probe' },
    });

    if (extProbe) {
      const extAgg = probeAggFor('external:cloudflare');
      const extRequests = API_GROUPS.filter((g) => g.usesCloudflareApi).reduce(
        (sum, g) => sum + (groupMap.get(g.key)?.n ?? 0),
        0
      );
      nodes.push({
        id: 'external:cloudflare',
        type: 'external',
        label: 'Cloudflare API (DNS + Email)',
        status: statusOf({ ...extAgg, n: 0, errs: 0 }, extProbe, 0),
        metrics: {
          p50: Math.round(extAgg.p50),
          p95: Math.round(extAgg.p95),
          errRate: extAgg.n > 0 ? extAgg.errs / extAgg.n : 0,
          reqPerMin: extRequests / windowMin,
        },
        totals: { requests: extRequests, errors: extAgg.errs, threats: 0, recentThreats: 0 },
        lastTs: extProbe.ts,
        probe: extProbe,
        meta: { source: 'probe' },
      });
    }

    // ── Totals ─────────────────────────────────────────────────────────────────────────
    const probeSamples = probeAgg.reduce((s, p) => s + p.n, 0);
    const probeFails = probeAgg.reduce((s, p) => s + p.fails, 0);

    return {
      range: win.range,
      from,
      to,
      windowMs,
      generatedAt: now,
      empty: worker.n === 0,
      nodes,
      edges,
      timeline,
      totals: {
        requests: worker.n,
        reqPerSec: worker.n / (windowMs / 1000),
        p95: Math.round(worker.p95),
        errRate: worker.n > 0 ? worker.errs / worker.n : 0,
        threats: worker.threats,
        uptimePct: probeSamples > 0 ? (100 * (probeSamples - probeFails)) / probeSamples : null,
        probeSamples,
      },
      lastRequestId: maxIds?.rid ?? 0,
      lastProbeId: maxIds?.pid ?? 0,
      lastProbeTs: maxIds?.pts ?? 0,
    };
  },

  /** Request rows newer than `sinceId` (ascending), plus probe rows newer than `sinceProbeId`. */
  async fetchSince(
    db: D1Database,
    sinceId: number,
    sinceProbeId: number,
    limit = 200
  ): Promise<{ requests: InfraRequestRow[]; probes: InfraProbeRow[] }> {
    const [rq, pr] = await Promise.all([
      db
        .prepare(
          `SELECT id, ts, route, method, status, duration_ms, pop, ip_hash FROM request_log
           WHERE id > ? ORDER BY id ASC LIMIT ?`
        )
        .bind(sinceId, limit)
        .all<{
          id: number;
          ts: number;
          route: string;
          method: string;
          status: number;
          duration_ms: number;
          pop: string;
          ip_hash: string;
        }>(),
      db
        .prepare(
          `SELECT id, ts, target, ok, latency_ms FROM probe_log WHERE id > ? ORDER BY id ASC LIMIT 100`
        )
        .bind(sinceProbeId)
        .all<{ id: number; ts: number; target: string; ok: number; latency_ms: number }>(),
    ]);
    return {
      requests: (rq.results ?? []).map(toRequestRow),
      probes: (pr.results ?? []).map((p) => ({
        id: p.id,
        ts: p.ts,
        target: p.target,
        ok: p.ok === 1,
        ms: p.latency_ms,
      })),
    };
  },

  /** Newest `limit` request rows (ascending) used to seed the live event log. */
  async fetchLatest(db: D1Database, limit: number): Promise<InfraRequestRow[]> {
    const rq = await db
      .prepare(
        `SELECT id, ts, route, method, status, duration_ms, pop, ip_hash FROM
           (SELECT * FROM request_log ORDER BY id DESC LIMIT ?) ORDER BY id ASC`
      )
      .bind(limit)
      .all<{
        id: number;
        ts: number;
        route: string;
        method: string;
        status: number;
        duration_ms: number;
        pop: string;
        ip_hash: string;
      }>();
    return (rq.results ?? []).map(toRequestRow);
  },

  /** Per-node drill-down: latency history, last 20 requests, probe history, status mix. */
  async nodeDetail(db: D1Database, nodeId: string, win: InfraWindow) {
    const filter = nodeFilter(nodeId);
    const probeTarget = nodeProbeTarget(nodeId);
    const bucketCount = 40;
    const bucketMs = Math.max(1000, Math.ceil(win.windowMs / bucketCount));

    let history: { t: number; count: number; avgMs: number; maxMs: number; errors: number }[] = [];
    let recent: InfraRequestRow[] = [];
    let statuses: { status: number; count: number }[] = [];
    let methods: { method: string; count: number }[] = [];

    if (filter) {
      const [h, r, s, m] = await Promise.all([
        db
          .prepare(
            `SELECT CAST((ts - ?) / ? AS INTEGER) AS b, COUNT(*) AS n, AVG(duration_ms) AS avg,
               MAX(duration_ms) AS mx, SUM(CASE WHEN status >= 500 THEN 1 ELSE 0 END) AS errs
             FROM request_log WHERE ts >= ? AND ts <= ? AND ${filter.sql} GROUP BY b`
          )
          .bind(win.from, bucketMs, win.from, win.to, ...filter.binds)
          .all<{ b: number; n: number; avg: number; mx: number; errs: number }>(),
        db
          .prepare(
            `SELECT id, ts, route, method, status, duration_ms, pop, ip_hash FROM request_log
             WHERE ts >= ? AND ts <= ? AND ${filter.sql} ORDER BY id DESC LIMIT 20`
          )
          .bind(win.from, win.to, ...filter.binds)
          .all<{
            id: number;
            ts: number;
            route: string;
            method: string;
            status: number;
            duration_ms: number;
            pop: string;
            ip_hash: string;
          }>(),
        db
          .prepare(
            `SELECT status, COUNT(*) AS n FROM request_log
             WHERE ts >= ? AND ts <= ? AND ${filter.sql} GROUP BY status ORDER BY n DESC LIMIT 8`
          )
          .bind(win.from, win.to, ...filter.binds)
          .all<{ status: number; n: number }>(),
        db
          .prepare(
            `SELECT method, COUNT(*) AS n FROM request_log
             WHERE ts >= ? AND ts <= ? AND ${filter.sql} GROUP BY method ORDER BY n DESC LIMIT 6`
          )
          .bind(win.from, win.to, ...filter.binds)
          .all<{ method: string; n: number }>(),
      ]);
      const byBucket = new Map(h.results?.map((row) => [row.b, row]) ?? []);
      history = Array.from({ length: bucketCount }, (_, i) => {
        const row = byBucket.get(i);
        return {
          t: win.from + i * bucketMs,
          count: row?.n ?? 0,
          avgMs: row?.avg ?? 0,
          maxMs: row?.mx ?? 0,
          errors: row?.errs ?? 0,
        };
      });
      recent = (r.results ?? []).map(toRequestRow);
      statuses = (s.results ?? []).map((row) => ({ status: row.status, count: row.n }));
      methods = (m.results ?? []).map((row) => ({ method: row.method, count: row.n }));
    }

    let probes: { ts: number; ok: boolean; latencyMs: number; detail: string | null }[] = [];
    if (probeTarget) {
      const pr = await db
        .prepare(
          `SELECT ts, ok, latency_ms, detail FROM probe_log
           WHERE target = ? AND ts >= ? AND ts <= ? ORDER BY id DESC LIMIT 60`
        )
        .bind(probeTarget, win.from, win.to)
        .all<{ ts: number; ok: number; latency_ms: number; detail: string | null }>();
      probes = (pr.results ?? [])
        .map((p) => ({ ts: p.ts, ok: p.ok === 1, latencyMs: p.latency_ms, detail: p.detail }))
        .reverse();
    }

    return { id: nodeId, from: win.from, to: win.to, history, recent, statuses, methods, probes };
  },

  /**
   * Real probe_log summary & check series for all 6 API endpoints in ONE request.
   * Uses idx_probe_log_target_ts (target, ts), computes exact min/avg/p50/p95/max and
   * uptime over ALL checks in [from, to], downsamples chart series to <= 300 buckets for
   * wide ranges (24h/7d/30d), and always returns the exact last 20 raw checks per endpoint.
   */
  async probeSummary(db: D1Database, win: InfraWindow, targetFilter?: string) {
    const targets = targetFilter
      ? [targetFilter]
      : ['api:notes', 'api:mail', 'api:credentials', 'api:auth', 'api:backup', 'api:domains'];
    const placeholders = targets.map(() => '?').join(',');
    const maxChartPoints = 300;
    const bucketMs = Math.max(1000, Math.ceil(win.windowMs / maxChartPoints));
    const useBucketing = win.windowMs > 6 * 3600_000;

    type RawProbeRow = {
      id: number;
      ts: number;
      target: string;
      ok: number;
      latency_ms: number;
      worker_ms: number | null;
      d1_ms: number | null;
      result: string | null;
      detail: string | null;
    };

    const [aggRows, recentRawRows, seriesRows] = await Promise.all([
      db
        .prepare(
          `WITH r AS (
             SELECT target, latency_ms AS d, ok, ts,
               ROW_NUMBER() OVER (PARTITION BY target ORDER BY latency_ms) AS rn,
               COUNT(*) OVER (PARTITION BY target) AS n
             FROM probe_log
             WHERE target IN (${placeholders}) AND ts >= ? AND ts <= ?
           )
           SELECT target, MAX(n) AS n, MIN(d) AS mn, AVG(d) AS avg, MAX(d) AS mx,
             SUM(CASE WHEN ok = 0 THEN 1 ELSE 0 END) AS fails,
             MAX(CASE WHEN rn = (n * 50 + 99) / 100 THEN d END) AS p50,
             MAX(CASE WHEN rn = (n * 95 + 99) / 100 THEN d END) AS p95
           FROM r GROUP BY target`
        )
        .bind(...targets, win.from, win.to)
        .all<{
          target: string;
          n: number;
          mn: number;
          avg: number;
          mx: number;
          fails: number;
          p50: number;
          p95: number;
        }>(),
      // Exact last 20 unbucketed raw checks per endpoint
      db
        .prepare(
          `WITH ranked AS (
             SELECT id, ts, target, ok, latency_ms, worker_ms, d1_ms, result, detail,
               ROW_NUMBER() OVER (PARTITION BY target ORDER BY ts DESC, id DESC) AS rn
             FROM probe_log
             WHERE target IN (${placeholders}) AND ts >= ? AND ts <= ?
           )
           SELECT id, ts, target, ok, latency_ms, worker_ms, d1_ms, result, detail
           FROM ranked WHERE rn <= 20 ORDER BY ts DESC, id DESC`
        )
        .bind(...targets, win.from, win.to)
        .all<RawProbeRow>(),
      // Series up to 300 points per endpoint (bucketed for >=6h ranges, raw <=300 for <=6h)
      useBucketing
        ? db
            .prepare(
              `SELECT
                 MIN(id) AS id,
                 CAST(AVG(ts) AS INTEGER) AS ts,
                 target,
                 MIN(ok) AS ok,
                 AVG(latency_ms) AS latency_ms,
                 AVG(worker_ms) AS worker_ms,
                 AVG(d1_ms) AS d1_ms,
                 CASE WHEN MIN(ok) = 0 THEN 'error' ELSE 'ok' END AS result,
                 NULL AS detail
               FROM probe_log
               WHERE target IN (${placeholders}) AND ts >= ? AND ts <= ?
               GROUP BY target, CAST((ts - ?) / ? AS INTEGER)
               ORDER BY ts ASC`
            )
            .bind(...targets, win.from, win.to, win.from, bucketMs)
            .all<RawProbeRow>()
        : db
            .prepare(
              `WITH ranked AS (
                 SELECT id, ts, target, ok, latency_ms, worker_ms, d1_ms, result, detail,
                   ROW_NUMBER() OVER (PARTITION BY target ORDER BY ts DESC, id DESC) AS rn
                 FROM probe_log
                 WHERE target IN (${placeholders}) AND ts >= ? AND ts <= ?
               )
               SELECT id, ts, target, ok, latency_ms, worker_ms, d1_ms, result, detail
               FROM ranked WHERE rn <= 300 ORDER BY ts ASC, id ASC`
            )
            .bind(...targets, win.from, win.to)
            .all<RawProbeRow>(),
    ]);

    const mapProbeRow = (row: RawProbeRow) => {
      const res: 'ok' | 'error' | 'timeout' =
        row.result === 'timeout' ? 'timeout' : row.result === 'error' || row.ok === 0 ? 'error' : 'ok';
      return {
        id: row.id,
        ts: row.ts,
        ok: row.ok === 1,
        latencyMs: Math.round(row.latency_ms * 100) / 100,
        workerMs: row.worker_ms !== null ? Math.round(row.worker_ms * 100) / 100 : null,
        d1Ms: row.d1_ms !== null ? Math.round(row.d1_ms * 100) / 100 : null,
        result: res,
        detail: row.detail,
      };
    };

    const aggMap = new Map((aggRows.results ?? []).map((r) => [r.target, r]));
    const recentByTarget = new Map<string, ReturnType<typeof mapProbeRow>[]>();
    for (const row of recentRawRows.results ?? []) {
      const list = recentByTarget.get(row.target) ?? [];
      list.push(mapProbeRow(row));
      recentByTarget.set(row.target, list);
    }

    const seriesByTarget = new Map<string, ReturnType<typeof mapProbeRow>[]>();
    for (const row of seriesRows.results ?? []) {
      const list = seriesByTarget.get(row.target) ?? [];
      list.push(mapProbeRow(row));
      seriesByTarget.set(row.target, list);
    }

    const endpoints = targets.map((target) => {
      const agg = aggMap.get(target);
      const recentChecks = recentByTarget.get(target) ?? [];
      const checks = seriesByTarget.get(target) ?? [];
      const total = agg?.n ?? 0;
      const fails = agg?.fails ?? 0;
      return {
        target,
        key: target.replace(/^api:/, ''),
        totalCount: total,
        failedCount: fails,
        uptimePct: total > 0 ? Number(((100 * (total - fails)) / total).toFixed(2)) : null,
        minMs: agg ? Math.round(agg.mn) : null,
        avgMs: agg ? Math.round(agg.avg) : null,
        p50Ms: agg ? Math.round(agg.p50) : null,
        p95Ms: agg ? Math.round(agg.p95) : null,
        maxMs: agg ? Math.round(agg.mx) : null,
        latest: recentChecks[0] ?? null,
        checks,
        recentChecks,
      };
    });

    return { from: win.from, to: win.to, endpoints };
  },
};

function toRequestRow(row: {
  id: number;
  ts: number;
  route: string;
  method: string;
  status: number;
  duration_ms: number;
  pop: string;
  ip_hash: string;
}): InfraRequestRow {
  return {
    id: row.id,
    ts: row.ts,
    route: row.route,
    method: row.method,
    status: row.status,
    ms: row.duration_ms,
    pop: row.pop,
    ip: row.ip_hash.slice(0, 8),
    grp: groupKeyOf(row.route),
    threat: isThreatRequest(row.status, row.route),
  };
}

/** Maps a graph node id to a bound-parameter SQL filter on request_log (null = no request rows). */
function nodeFilter(nodeId: string): { sql: string; binds: unknown[] } | null {
  if (nodeId === 'worker') return { sql: '1 = 1', binds: [] };
  if (nodeId.startsWith('pop:')) return { sql: 'pop = ?', binds: [nodeId.slice(4)] };
  if (nodeId.startsWith('user:')) return { sql: 'ip_hash = ?', binds: [nodeId.slice(5)] };
  if (nodeId.startsWith('api:')) return { sql: `${GROUP_SQL} = ?`, binds: [nodeId.slice(4)] };
  if (nodeId.startsWith('route:')) {
    const rest = nodeId.slice(6);
    const idx = rest.indexOf(':');
    return idx > 0 ? { sql: 'route = ?', binds: [rest.slice(idx + 1)] } : null;
  }
  return null;
}

function nodeProbeTarget(nodeId: string): string | null {
  if (nodeId === 'd1') return 'd1';
  if (nodeId.startsWith('external:')) return nodeId;
  if (nodeId.startsWith('api:')) return nodeId;
  return null;
}
