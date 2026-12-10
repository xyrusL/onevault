import { Hono } from 'hono';
import { authService } from '../services/auth.service';
import { cloudflareTelemetryService } from '../services/cloudflare-telemetry.service';
import { dashboardService } from '../services/dashboard.service';
import { edgeDefenseService } from '../services/edge-defense.service';
import { mapGeoService } from '../services/map-geo.service';
import { threatGuardService } from '../services/threat-guard.service';
import type { AppBindings } from '../types/env.types';
import type { InfraRange } from '../types/infra.types';

export const dashboardRoutes = new Hono<AppBindings>();

/** GET /api/dashboard/stats — Aggregates real-time metrics across all vault modules */
dashboardRoutes.get('/stats', async (c) => {
  const cf = (c.req.raw as Request & { cf?: IncomingRequestCfProperties }).cf;
  const range = c.req.query('range') || 'live';
  const stats = await dashboardService.getStats(c.env, cf, range);
  c.header('Cache-Control', 'private, max-age=15');
  return c.json(stats);
});

/** GET /api/dashboard/ping — Zero-DB lightweight edge heartbeat latency check */
dashboardRoutes.get('/ping', (c) => {
  const cf = (c.req.raw as Request & { cf?: IncomingRequestCfProperties }).cf;
  return c.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    colo: (cf?.colo as string | undefined) || 'local',
    httpProtocol: (cf?.httpProtocol as string | undefined) || 'HTTP',
  });
});

/**
 * GET /api/dashboard/map/geo — Real geo-aggregated telemetry for Dashboard > Map tab.
 * Returns active countries, POPs, category flows, and protection summary (no raw IPs).
 */
dashboardRoutes.get('/map/geo', async (c) => {
  const cf = (c.req.raw as Request & { cf?: IncomingRequestCfProperties }).cf;
  const rawRange = c.req.query('range') || 'live';
  const validRanges: InfraRange[] = ['live', '1h', '24h', '7d', '30d', 'custom'];
  const range: InfraRange = validRanges.includes(rawRange as InfraRange)
    ? (rawRange as InfraRange)
    : 'live';
  const fromRaw = c.req.query('from');
  const toRaw = c.req.query('to');
  const fromNum = fromRaw && Number.isFinite(Number(fromRaw)) ? Number(fromRaw) : undefined;
  const toNum = toRaw && Number.isFinite(Number(toRaw)) ? Number(toRaw) : undefined;

  const geo = await mapGeoService.getMapGeoTelemetry(c.env, cf, range, fromNum, toNum);
  c.header('Cache-Control', 'no-store');
  return c.json(geo);
});

/**
 * GET /api/dashboard/security/firewall-events/:id — Fetch full single Cloudflare
 * firewall event record + 24h related activity by stable event ID (behind requireAuth).
 */
dashboardRoutes.get('/security/firewall-events/:id', async (c) => {
  const eventId = c.req.param('id');
  const detail = await cloudflareTelemetryService.getFirewallEventDetail(
    c.env,
    eventId
  );
  if (!detail) {
    return c.json({ error: 'Event no longer available' }, 404);
  }
  c.header('Cache-Control', 'private, max-age=15');
  return c.json(detail);
});

/**
 * POST /api/dashboard/security/threat-guard-test — Executes the 12-Scenario Automated Security &
 * Zero-False-Positive Verification Suite on the Adaptive Threat Guard (IPS) engine.
 */
dashboardRoutes.post('/security/threat-guard-test', (c) => {
  threatGuardService.runVerificationSuite();
  const immuneSystem = threatGuardService.getThreatGuardTelemetry();
  return c.json({ immuneSystem });
});

/**
 * POST /api/dashboard/security/lockdown — Rotates & pins current device session
 * (logging out all previous devices) or updates temporary Edge Self-Defense layers.
 */
dashboardRoutes.post('/security/lockdown', async (c) => {
  interface LockdownRequestBody {
    action?: 'lockdown_sessions' | 'update_config';
    active?: boolean;
    zeroD1Gate?: boolean;
    singleDeviceLock?: boolean;
    slidingRateLimit?: boolean;
    d1PayloadCircuit?: boolean;
    botSignatureScrubber?: boolean;
  }
  const body = await c.req
    .json<LockdownRequestBody>()
    .catch((): LockdownRequestBody => ({}));

  const cf = (c.req.raw as Request & { cf?: IncomingRequestCfProperties }).cf;
  const email = c.get('userEmail') || c.env.ADMIN_EMAIL || 'admin@admin.com';

  if (body.action === 'lockdown_sessions') {
    const newToken = await authService.createToken(c.env, email);
    const pinInfo = edgeDefenseService.pinNewDeviceToken(
      newToken,
      c.req.header('User-Agent')
    );

    // Record the Single-Device Session Lock in D1 audit logs
    if (c.env.DB) {
      const logId = `audit_lockdown_${crypto.randomUUID().slice(0, 8)}`;
      const now = new Date().toISOString();
      c.executionCtx.waitUntil(
        c.env.DB.prepare(
          `INSERT INTO system_audit_logs (id, level, category, title, message, details, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
          .bind(
            logId,
            'info',
            'auth',
            'Single-Device Session Lock Activated',
            'Previous device sessions revoked; authentication pinned exclusively to current device.',
            `Device: ${pinInfo.pinnedDeviceLabel} · Revoked sessions: ${pinInfo.revokedPreviousSessions}`,
            now
          )
          .run()
          .catch(() => {})
      );
    }

    const ddosDefense = edgeDefenseService.getDefenseTelemetry(c.env, cf);
    return c.json({
      token: newToken,
      email,
      ddosDefense,
    });
  }

  edgeDefenseService.updateDefenseConfig(body);
  const ddosDefense = edgeDefenseService.getDefenseTelemetry(c.env, cf);
  return c.json({ ddosDefense });
});


