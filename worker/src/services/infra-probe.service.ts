import { API_GROUPS } from '../lib/infra-routes';
import type { Env } from '../types/env.types';

export type ProbeOutcome = 'ok' | 'error' | 'timeout';

export interface ProbeResult {
  target: string;
  ok: boolean;
  result: ProbeOutcome;
  latencyMs: number;
  workerMs: number | null;
  d1Ms: number | null;
  ts: number;
  detail: string | null;
}

const PROBE_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const D1_PROBE_TIMEOUT_MS = 4500;
const EXTERNAL_TIMEOUT_MS = 6000;

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Probe timeout')), ms);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

async function timedD1Probe(
  target: string,
  run: () => Promise<{ d1Ms: number | null; detail: string | null }>
): Promise<ProbeResult> {
  const startedAt = performance.now();
  const ts = Date.now();
  try {
    const out = await withTimeout(run(), D1_PROBE_TIMEOUT_MS);
    const totalMs = Math.max(0.1, Math.round((performance.now() - startedAt) * 100) / 100);
    const d1Ms =
      out.d1Ms !== null && Number.isFinite(out.d1Ms)
        ? Math.round(out.d1Ms * 100) / 100
        : null;
    const workerMs =
      d1Ms !== null ? Math.max(0, Math.round((totalMs - d1Ms) * 100) / 100) : null;
    return {
      target,
      ok: true,
      result: 'ok',
      latencyMs: totalMs,
      workerMs,
      d1Ms,
      ts,
      detail: out.detail,
    };
  } catch (err) {
    const totalMs = Math.max(0.1, Math.round((performance.now() - startedAt) * 100) / 100);
    const msg = err instanceof Error ? err.message : 'probe failed';
    const isTimeout = msg.toLowerCase().includes('timeout');
    return {
      target,
      ok: false,
      result: isTimeout ? 'timeout' : 'error',
      latencyMs: totalMs,
      workerMs: null,
      d1Ms: null,
      ts,
      detail: msg.slice(0, 160),
    };
  }
}

/**
 * Probes D1 directly using a uniquely-bound statement so responses cannot be cached.
 */
async function probeD1(env: Env): Promise<ProbeResult> {
  return timedD1Probe('d1', async () => {
    const res = await env.DB.prepare('SELECT ? AS nonce')
      .bind(`${Date.now()}-${Math.random()}`)
      .all();
    const d1Ms = typeof res.meta?.duration === 'number' ? res.meta.duration : null;
    return { d1Ms, detail: 'SELECT nonce' };
  });
}

/**
 * Probes an API endpoint's own backing table sequentially with a lightweight read-only query.
 * Records both total Worker-observed latency and D1 execution duration (`meta.duration`).
 */
async function probeGroup(env: Env, key: string, table: string): Promise<ProbeResult> {
  return timedD1Probe(`api:${key}`, async () => {
    const res = await env.DB.prepare(`SELECT 1 AS ok FROM ${table} WHERE ? > 0 LIMIT 1`)
      .bind(`${Date.now()}-${Math.random()}`)
      .all();
    const d1Ms = typeof res.meta?.duration === 'number' ? res.meta.duration : null;
    return { d1Ms, detail: `${table} (${res.results?.length ?? 0} row)` };
  });
}

async function probeCloudflare(env: Env): Promise<ProbeResult | null> {
  if (!env.CF_API_TOKEN) return null;
  const startedAt = performance.now();
  const ts = Date.now();
  try {
    const res = await fetch(
      `https://api.cloudflare.com/client/v4/user/tokens/verify?probe=${Date.now()}`,
      {
        headers: { Authorization: `Bearer ${env.CF_API_TOKEN}`, 'Cache-Control': 'no-store' },
        signal: AbortSignal.timeout(EXTERNAL_TIMEOUT_MS),
        cf: { cacheTtl: 0, cacheEverything: false },
      }
    );
    const latencyMs = Math.round((performance.now() - startedAt) * 100) / 100;
    if (!res.ok) {
      return {
        target: 'external:cloudflare',
        ok: false,
        result: 'error',
        latencyMs,
        workerMs: null,
        d1Ms: null,
        ts,
        detail: `HTTP ${res.status}`,
      };
    }
    return {
      target: 'external:cloudflare',
      ok: true,
      result: 'ok',
      latencyMs,
      workerMs: null,
      d1Ms: null,
      ts,
      detail: `HTTP ${res.status}`,
    };
  } catch (err) {
    const latencyMs = Math.round((performance.now() - startedAt) * 100) / 100;
    const msg = err instanceof Error ? err.message : 'probe failed';
    return {
      target: 'external:cloudflare',
      ok: false,
      result: msg.toLowerCase().includes('timeout') || msg.toLowerCase().includes('abort')
        ? 'timeout'
        : 'error',
      latencyMs,
      workerMs: null,
      d1Ms: null,
      ts,
      detail: msg.slice(0, 160),
    };
  }
}

async function insertResults(env: Env, results: ProbeResult[]): Promise<void> {
  if (results.length === 0) return;
  await env.DB.batch(
    results.map((r) =>
      env.DB.prepare(
        `INSERT INTO probe_log (ts, target, ok, latency_ms, worker_ms, d1_ms, result, detail)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        r.ts,
        r.target,
        r.ok ? 1 : 0,
        r.latencyMs,
        r.workerMs,
        r.d1Ms,
        r.result,
        r.detail
      )
    )
  );
}

export const infraProbeService = {
  /**
   * Runs subsystem probes SEQUENTIALLY (one after another) so endpoints do not share
   * a single concurrent D1 round-trip batch, giving each endpoint its own independent timing.
   */
  async runAll(env: Env): Promise<ProbeResult[]> {
    const results: ProbeResult[] = [];
    results.push(await probeD1(env));
    for (const g of API_GROUPS) {
      results.push(await probeGroup(env, g.key, g.probeTable));
    }
    const cf = await probeCloudflare(env);
    if (cf) results.push(cf);

    await insertResults(env, results);
    return results;
  },

  /** Runs a single endpoint probe independently and stores it in probe_log. */
  async runSingle(env: Env, target: string): Promise<ProbeResult | null> {
    if (target === 'd1') {
      const res = await probeD1(env);
      await insertResults(env, [res]);
      return res;
    }
    if (target === 'external:cloudflare') {
      const res = await probeCloudflare(env);
      if (res) await insertResults(env, [res]);
      return res;
    }
    if (target.startsWith('api:')) {
      const key = target.slice(4);
      const group = API_GROUPS.find((g) => g.key === key);
      if (!group) return null;
      const res = await probeGroup(env, group.key, group.probeTable);
      await insertResults(env, [res]);
      return res;
    }
    return null;
  },

  /** Drops telemetry older than 30 days. */
  async prune(env: Env): Promise<void> {
    const cutoff = Date.now() - PROBE_RETENTION_MS;
    await env.DB.batch([
      env.DB.prepare('DELETE FROM request_log WHERE ts < ?').bind(cutoff),
      env.DB.prepare('DELETE FROM probe_log WHERE ts < ?').bind(cutoff),
    ]);
  },

  /** Timestamp of the newest probe (or for a specific target), or 0 when none exist. */
  async lastProbeTs(env: Env, target?: string): Promise<number> {
    const row = target
      ? await env.DB.prepare('SELECT MAX(ts) AS ts FROM probe_log WHERE target = ?')
          .bind(target)
          .first<{ ts: number | null }>()
      : await env.DB.prepare('SELECT MAX(ts) AS ts FROM probe_log').first<{ ts: number | null }>();
    return row?.ts ?? 0;
  },
};
