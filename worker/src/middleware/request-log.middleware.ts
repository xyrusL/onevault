import type { MiddlewareHandler } from 'hono';
import { isUnloggedPath, normalizeRoute } from '../lib/infra-routes';
import type { AppBindings } from '../types/env.types';

async function hashIp(ip: string, secret: string): Promise<string> {
  const data = new TextEncoder().encode(`${secret}:${ip}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest).slice(0, 8))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Records every /api request into D1 `request_log` (route, method, status, duration, POP, hashed IP).
 * Runs outermost so blocked / rate-limited / errored requests are captured too.
 * The raw IP is never stored: only a salted SHA-256 prefix.
 */
export const requestLogMiddleware: MiddlewareHandler<AppBindings> = async (c, next) => {
  const method = c.req.method;
  const pathname = new URL(c.req.url).pathname;

  if (method === 'OPTIONS' || !pathname.startsWith('/api/') || isUnloggedPath(pathname)) {
    return next();
  }

  const startedAt = performance.now();
  const ts = Date.now();
  await next();
  const durationMs = Math.max(0, Math.round(performance.now() - startedAt));

  const db = c.env?.DB;
  if (!db) return;

  const status = c.res.status;
  const route = normalizeRoute(pathname);
  const ip = c.req.header('CF-Connecting-IP') ?? 'unknown';
  const cf = (c.req.raw as Request & {
    cf?: { colo?: string; country?: string; latitude?: string; longitude?: string };
  }).cf;
  const pop = (cf?.colo ?? 'unknown').slice(0, 8);
  const country =
    typeof cf?.country === 'string' && /^[A-Za-z]{2}$/.test(cf.country.trim())
      ? cf.country.trim().toUpperCase()
      : null;
  const rawLat = cf?.latitude !== undefined ? Number(cf.latitude) : NaN;
  const rawLng = cf?.longitude !== undefined ? Number(cf.longitude) : NaN;
  // Coarse 1-decimal rounding (~11km) so exact visitor location is never stored
  const coarseLat = Number.isFinite(rawLat) ? Math.round(rawLat * 10) / 10 : null;
  const coarseLng = Number.isFinite(rawLng) ? Math.round(rawLng * 10) / 10 : null;
  const secret = c.env.SESSION_SECRET ?? '';

  const write = hashIp(ip, secret).then((ipHash) =>
    db
      .prepare(
        `INSERT INTO request_log (ts, route, method, status, duration_ms, pop, ip_hash, country, lat, lng)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(ts, route, method, status, durationMs, pop, ipHash, country, coarseLat, coarseLng)
      .run()
      .catch(() =>
        // Graceful fallback if migration 0016 has not been applied yet
        db
          .prepare(
            `INSERT INTO request_log (ts, route, method, status, duration_ms, pop, ip_hash)
             VALUES (?, ?, ?, ?, ?, ?, ?)`
          )
          .bind(ts, route, method, status, durationMs, pop, ipHash)
          .run()
      )
  );

  try {
    c.executionCtx.waitUntil(write.catch(() => {}));
  } catch {
    write.catch(() => {});
  }
};
