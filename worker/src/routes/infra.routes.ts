import { Hono } from 'hono';
import { HttpError } from '../lib/http-error';
import { infraProbeService } from '../services/infra-probe.service';
import { infraService, resolveWindow } from '../services/infra.service';
import type { InfraRange } from '../types/infra.types';
import type { AppBindings } from '../types/env.types';

const VALID_RANGES: InfraRange[] = ['live', '1h', '24h', '7d', '30d', 'custom'];
const STREAM_POLL_MS = 1500;
const STREAM_MAX_MS = 55_000;
const MIN_PROBE_INTERVAL_MS = 45_000;

function parseRange(raw: string | undefined): InfraRange {
  return VALID_RANGES.includes(raw as InfraRange) ? (raw as InfraRange) : 'live';
}

function numParam(raw: string | undefined): number | undefined {
  if (!raw) return undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? n : undefined;
}

export const infraRoutes = new Hono<AppBindings>();

/** GET /api/infra/graph?range=live|1h|24h|7d|30d|custom[&from=&to=] */
infraRoutes.get('/graph', async (c) => {
  const range = parseRange(c.req.query('range'));
  const win = resolveWindow(range, numParam(c.req.query('from')), numParam(c.req.query('to')));
  const graph = await infraService.buildGraph(c.env.DB, win);
  c.header('Cache-Control', 'no-store');
  return c.json(graph);
});

/** GET /api/infra/node?id=<nodeId>&range=... : drill-down for the detail panel */
infraRoutes.get('/node', async (c) => {
  const id = c.req.query('id');
  if (!id) throw new HttpError(400, 'Missing node id.');
  const range = parseRange(c.req.query('range'));
  const win = resolveWindow(range, numParam(c.req.query('from')), numParam(c.req.query('to')));
  const detail = await infraService.nodeDetail(c.env.DB, id, win);
  c.header('Cache-Control', 'no-store');
  return c.json(detail);
});

/**
 * GET /api/infra/recent : polling fallback for the live stream.
 * With ?since=<id> returns rows after that id; without it returns the newest ?limit rows.
 */
infraRoutes.get('/recent', async (c) => {
  const since = numParam(c.req.query('since'));
  const sinceProbe = numParam(c.req.query('sinceProbe')) ?? 0;
  const limit = Math.min(Math.max(numParam(c.req.query('limit')) ?? 40, 1), 200);
  c.header('Cache-Control', 'no-store');

  if (since === undefined) {
    const requests = await infraService.fetchLatest(c.env.DB, limit);
    const { probes } = await infraService.fetchSince(c.env.DB, sinceProbe, sinceProbe, 1);
    return c.json({
      requests,
      probes,
      lastRequestId: requests.length ? requests[requests.length - 1].id : 0,
    });
  }

  const { requests, probes } = await infraService.fetchSince(c.env.DB, since, sinceProbe, limit);
  return c.json({
    requests,
    probes,
    lastRequestId: requests.length ? requests[requests.length - 1].id : since,
  });
});

/**
 * GET /api/infra/stream : Server-Sent Events. Pushes new request/probe rows every ~1.5s.
 * The stream ends after ~55s with an `end` event; the client simply reconnects with its last ids.
 */
infraRoutes.get('/stream', async (c) => {
  const db = c.env.DB;
  let sinceId = numParam(c.req.query('since'));
  let sinceProbeId = numParam(c.req.query('sinceProbe'));

  if (sinceId === undefined || sinceProbeId === undefined) {
    const head = await db
      .prepare(
        `SELECT (SELECT COALESCE(MAX(id), 0) FROM request_log) AS rid,
                (SELECT COALESCE(MAX(id), 0) FROM probe_log) AS pid`
      )
      .first<{ rid: number; pid: number }>();
    sinceId = sinceId ?? head?.rid ?? 0;
    sinceProbeId = sinceProbeId ?? head?.pid ?? 0;
  }

  const encoder = new TextEncoder();
  const signal = c.req.raw.signal;
  let cursor = sinceId;
  let probeCursor = sinceProbeId;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: string, data: unknown) =>
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));

      controller.enqueue(encoder.encode(`retry: 3000\n\n`));
      send('hello', { since: cursor, sinceProbe: probeCursor, ts: Date.now() });

      const startedAt = Date.now();
      try {
        while (!signal.aborted && Date.now() - startedAt < STREAM_MAX_MS) {
          const { requests, probes } = await infraService.fetchSince(db, cursor, probeCursor, 200);
          if (requests.length > 0) cursor = requests[requests.length - 1].id;
          if (probes.length > 0) probeCursor = probes[probes.length - 1].id;

          if (requests.length > 0 || probes.length > 0) {
            send('batch', { requests, probes, lastRequestId: cursor, lastProbeId: probeCursor });
          } else {
            controller.enqueue(encoder.encode(`: hb ${Date.now()}\n\n`));
          }
          await new Promise((resolve) => setTimeout(resolve, STREAM_POLL_MS));
        }
        send('end', { lastRequestId: cursor, lastProbeId: probeCursor });
      } catch {
        // client went away or D1 hiccup: closing lets the client reconnect / fall back to polling
      } finally {
        try {
          controller.close();
        } catch {
          // already closed
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
});

/**
 * GET /api/infra/probes?range=live|1h|24h|7d|30d|custom[&from=&to=&target=api:notes&fresh=1]
 * Real probe_log aggregation & check history for the API Health & Edge Monitor.
 */
infraRoutes.get('/probes', async (c) => {
  const range = parseRange(c.req.query('range'));
  const target = c.req.query('target') || undefined;
  const fresh = c.req.query('fresh') === '1';
  const win = resolveWindow(range, numParam(c.req.query('from')), numParam(c.req.query('to')));
  const data = await infraService.probeSummary(c.env.DB, win, target);
  c.header('Cache-Control', fresh ? 'no-store' : 'private, max-age=30');
  return c.json(data);
});

/**
 * POST /api/infra/probe : runs the subsystem probes now (the cron does this every minute).
 * Supports ?target=api:<key> to probe one endpoint on demand (5s rate limit), or all targets (45s).
 */
infraRoutes.post('/probe', async (c) => {
  const force = c.req.query('force') === '1';
  const target = c.req.query('target');
  c.header('Cache-Control', 'no-store');

  if (target) {
    const lastTarget = await infraProbeService.lastProbeTs(c.env, target);
    if (Date.now() - lastTarget < 5_000) {
      return c.json({ ok: true, ran: false, rateLimited: true, lastProbeTs: lastTarget });
    }
    const result = await infraProbeService.runSingle(c.env, target);
    if (!result) throw new HttpError(400, `Unknown probe target: ${target}`);
    return c.json({ ok: true, ran: true, result, lastProbeTs: result.ts });
  }

  const last = await infraProbeService.lastProbeTs(c.env);
  if (!force && Date.now() - last < MIN_PROBE_INTERVAL_MS) {
    return c.json({ ok: true, ran: false, lastProbeTs: last });
  }
  const results = await infraProbeService.runAll(c.env);
  return c.json({ ok: true, ran: true, results, lastProbeTs: Date.now() });
});
