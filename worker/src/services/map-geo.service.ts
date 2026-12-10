import { isThreatRequest } from '../lib/infra-routes';
import type { Env } from '../types/env.types';
import type { InfraRange } from '../types/infra.types';
import {
  KNOWN_COLOS,
  cloudflareTelemetryService,
  type CloudflareFirewallEventDto,
} from './cloudflare-telemetry.service';
import { resolveWindow } from './infra.service';
import {
  resolveColoAndCountryGeo,
  resolveCountryGeo,
} from '../../../src/features/dashboard/utils/flat-map-geo.utils';

export type MapFlowCategory =
  | 'access'
  | 'api'
  | 'blocked'
  | 'challenged'
  | 'suspicious';

export type MapProtectionState =
  | 'active'
  | 'under_attack'
  | 'check_protection';

export interface MapSanitizedEventDto {
  id: string;
  action: string;
  category: MapFlowCategory;
  source: string;
  countryCode: string;
  countryName: string;
  host: string;
  path?: string;
  datetime: string;
  ruleId: string;
  popCode: string;
}

export interface MapGeoCountryStatsDto {
  code: string;
  name: string;
  lat: number;
  lng: number;
  requests: number;
  apiCalls: number;
  accessRequests: number;
  threats: number;
  blocked: number;
  challenged: number;
  rateLimited: number;
  suspicious: number;
  otherActions: number;
  avgLatencyMs: number | null;
  lastSeenAt: string;
  recentEvents: MapSanitizedEventDto[];
}

export interface MapGeoFlowDto {
  id: string;
  originCode: string;
  originName: string;
  originLat: number;
  originLng: number;
  popCode: string;
  popCity: string;
  popLat: number;
  popLng: number;
  category: MapFlowCategory;
  count: number;
  avgLatencyMs: number | null;
  lastSeenAt: string;
}

export interface MapGeoPopNodeDto {
  colo: string;
  city: string;
  countryCode: string;
  lat: number;
  lng: number;
  requests: number;
  threats: number;
  avgLatencyMs: number | null;
  status: 'normal' | 'busy';
  isViewerPop: boolean;
}

export interface MapGeoProtectionSummaryDto {
  state: MapProtectionState;
  reason: string;
  totalThreats: number;
  blocked: number;
  challenged: number;
  rateLimited: number;
  suspicious: number;
  reachedOriginCount: number | null;
  lastFirewallEventAt: string | null;
  topAttackingCountries: Array<{
    code: string;
    name: string;
    threats: number;
  }>;
  topTargetedHost: { host: string; count: number } | null;
  recentEvents: MapSanitizedEventDto[];
}

export interface MapGeoTelemetryDto {
  range: InfraRange;
  from: number;
  to: number;
  generatedAt: number;
  viewerPop: {
    colo: string;
    city: string;
    countryCode: string;
    lat: number;
    lng: number;
    rttMs: number | null;
  };
  totals: {
    requests: number;
    apiCalls: number;
    accessRequests: number;
    threats: number;
    activeCountries: number;
    activePops: number;
  };
  activeCountries: MapGeoCountryStatsDto[];
  flows: MapGeoFlowDto[];
  pops: MapGeoPopNodeDto[];
  protection: MapGeoProtectionSummaryDto;
}

interface RequestLogGeoRow {
  ts: number;
  route: string;
  status: number;
  duration_ms: number;
  pop: string;
  country?: string | null;
  lat?: number | null;
  lng?: number | null;
}

interface StoredFwRow {
  id: string;
  action: string;
  source: string | null;
  rule_id: string | null;
  client_country_code: string | null;
  host: string | null;
  path: string | null;
  colo_code: string | null;
  edge_response_status: number | null;
  occurred_at: string;
}

function classifyFirewallCategory(
  action: string,
  source: string
): { flowCategory: MapFlowCategory; isRateLimit: boolean; isReachedOrigin: boolean } {
  const act = (action || '').trim().toLowerCase();
  const src = (source || '').trim().toLowerCase();

  if (act.includes('maze') || src.includes('maze') || src === 'bic' || src === 'uablock') {
    return { flowCategory: 'suspicious', isRateLimit: false, isReachedOrigin: false };
  }
  if (act.includes('rate') || src.includes('rate')) {
    return { flowCategory: 'challenged', isRateLimit: true, isReachedOrigin: false };
  }
  if (act === 'block' || act === 'drop' || act === 'connection_close') {
    return { flowCategory: 'blocked', isRateLimit: false, isReachedOrigin: false };
  }
  if (act.includes('challenge') || act === 'jschallenge' || act === 'managedchallenge') {
    return { flowCategory: 'challenged', isRateLimit: false, isReachedOrigin: false };
  }
  if (act === 'allow' || act === 'log' || act === 'skip' || act === 'bypass') {
    return { flowCategory: 'suspicious', isRateLimit: false, isReachedOrigin: true };
  }
  return { flowCategory: 'challenged', isRateLimit: false, isReachedOrigin: false };
}

function resolvePopCoords(
  coloRaw: string | null | undefined,
  fallbackViewer: { colo: string; city: string; countryCode: string; lat: number; lng: number }
): { colo: string; city: string; countryCode: string; lat: number; lng: number } {
  const code = (coloRaw || '').trim().toUpperCase();
  if (!code || code === 'UNKNOWN' || code === 'EDGE') {
    return fallbackViewer;
  }
  const known = KNOWN_COLOS[code];
  if (known) {
    const resolved = resolveColoAndCountryGeo({
      coloCode: code,
      country: known.country,
      city: known.city,
      lat: known.lat,
      lng: known.lng,
    });
    return {
      colo: resolved.coloCode,
      city: resolved.city,
      countryCode: resolved.countryCode,
      lat: resolved.lat,
      lng: resolved.lng,
    };
  }
  const resolved = resolveColoAndCountryGeo({ coloCode: code });
  return {
    colo: resolved.coloCode,
    city: resolved.city,
    countryCode: resolved.countryCode,
    lat: resolved.lat,
    lng: resolved.lng,
  };
}

export const mapGeoService = {
  async getMapGeoTelemetry(
    env: Env,
    cf: IncomingRequestCfProperties | undefined,
    range: InfraRange,
    fromParam?: number,
    toParam?: number
  ): Promise<MapGeoTelemetryDto> {
    const win = resolveWindow(range, fromParam, toParam);
    const now = Date.now();

    const viewerColo = ((cf?.colo as string) || 'MNL').toUpperCase();
    const viewerCountry = ((cf?.country as string) || 'PH').toUpperCase();
    const viewerCity = (cf?.city as string) || KNOWN_COLOS[viewerColo]?.city || 'Local POP';
    const viewerLat = cf?.latitude
      ? Number(cf.latitude)
      : KNOWN_COLOS[viewerColo]?.lat ?? 14.5995;
    const viewerLng = cf?.longitude
      ? Number(cf.longitude)
      : KNOWN_COLOS[viewerColo]?.lng ?? 120.9842;
    const viewerRtt =
      cf?.clientTcpRtt !== undefined && Number.isFinite(Number(cf.clientTcpRtt))
        ? Math.max(1, Math.round(Number(cf.clientTcpRtt)))
        : null;

    const viewerPopInfo = {
      colo: viewerColo,
      city: viewerCity,
      countryCode: viewerCountry,
      lat: viewerLat,
      lng: viewerLng,
    };

    const cfRange = range === '30d' ? '30d' : '7d';
    const fromIso = new Date(win.from).toISOString();
    const toIso = new Date(win.to).toISOString();

    const [reqRows, fwD1Rows, secTelemetry] = await Promise.all([
      env.DB
        ? env.DB.prepare(
            `SELECT ts, route, status, duration_ms, pop, country, lat, lng
             FROM request_log
             WHERE ts >= ? AND ts <= ?
             ORDER BY ts DESC
             LIMIT 4000`
          )
            .bind(win.from, win.to)
            .all<RequestLogGeoRow>()
            .then((r) => r.results ?? [])
            .catch(() =>
              env.DB!.prepare(
                `SELECT ts, route, status, duration_ms, pop
                 FROM request_log
                 WHERE ts >= ? AND ts <= ?
                 ORDER BY ts DESC
                 LIMIT 4000`
              )
                .bind(win.from, win.to)
                .all<RequestLogGeoRow>()
                .then((r) => r.results ?? [])
                .catch(() => [] as RequestLogGeoRow[])
            )
        : Promise.resolve([] as RequestLogGeoRow[]),
      env.DB
        ? env.DB.prepare(
            `SELECT id, action, source, rule_id, client_country_code, host, path, colo_code, edge_response_status, occurred_at
             FROM cloudflare_firewall_events
             WHERE occurred_at >= ? AND occurred_at <= ?
             ORDER BY occurred_at DESC
             LIMIT 1000`
          )
            .bind(fromIso, toIso)
            .all<StoredFwRow>()
            .then((r) => r.results ?? [])
            .catch(() => [] as StoredFwRow[])
        : Promise.resolve([] as StoredFwRow[]),
      cloudflareTelemetryService.getSecurityTelemetry(env, cfRange),
    ]);

    // Merge D1 + live Cloudflare firewall events inside [win.from, win.to] without raw IPs
    const fwEventMap = new Map<
      string,
      {
        id: string;
        action: string;
        source: string;
        ruleId: string;
        countryCode: string;
        host: string;
        path?: string;
        coloCode?: string;
        edgeStatus?: number;
        datetime: string;
        tsMs: number;
      }
    >();

    for (const r of fwD1Rows) {
      const tsMs = new Date(r.occurred_at).getTime();
      if (Number.isNaN(tsMs) || tsMs < win.from || tsMs > win.to) continue;
      fwEventMap.set(r.id, {
        id: r.id,
        action: r.action,
        source: r.source || '',
        ruleId: r.rule_id || '',
        countryCode: (r.client_country_code || 'XX').toUpperCase(),
        host: r.host || '',
        path: r.path || undefined,
        coloCode: r.colo_code || undefined,
        edgeStatus: typeof r.edge_response_status === 'number' ? r.edge_response_status : undefined,
        datetime: r.occurred_at,
        tsMs,
      });
    }

    let latestAnyFirewallMs = 0;
    for (const evt of secTelemetry.recentFirewallEvents as CloudflareFirewallEventDto[]) {
      const tsMs = new Date(evt.datetime).getTime();
      if (!Number.isNaN(tsMs) && tsMs > latestAnyFirewallMs) {
        latestAnyFirewallMs = tsMs;
      }
      if (Number.isNaN(tsMs) || tsMs < win.from || tsMs > win.to) continue;
      if (!fwEventMap.has(evt.id)) {
        fwEventMap.set(evt.id, {
          id: evt.id,
          action: evt.action,
          source: evt.source || '',
          ruleId: evt.ruleId || '',
          countryCode: (evt.clientCountryName || 'XX').toUpperCase(),
          host: evt.host || '',
          path: evt.path,
          coloCode: evt.coloCode,
          edgeStatus: evt.edgeResponseStatus,
          datetime: evt.datetime,
          tsMs,
        });
      }
    }

    const countryAccum = new Map<
      string,
      {
        code: string;
        name: string;
        lat: number;
        lng: number;
        requests: number;
        apiCalls: number;
        accessRequests: number;
        threats: number;
        blocked: number;
        challenged: number;
        rateLimited: number;
        suspicious: number;
        otherActions: number;
        latSum: number;
        latCount: number;
        lastSeenMs: number;
        events: MapSanitizedEventDto[];
      }
    >();

    const ensureCountry = (
      rawCode: string | null | undefined,
      coarseLat?: number | null,
      coarseLng?: number | null
    ) => {
      const clean = (rawCode || '').trim().toUpperCase();
      if (!clean || clean === 'XX' || !/^[A-Z]{2}$/.test(clean)) return null;
      const existing = countryAccum.get(clean);
      if (existing) return existing;
      const meta = resolveCountryGeo(
        clean,
        undefined,
        typeof coarseLat === 'number' && Number.isFinite(coarseLat) ? coarseLat : undefined,
        typeof coarseLng === 'number' && Number.isFinite(coarseLng) ? coarseLng : undefined
      );
      const entry = {
        code: meta.code,
        name: meta.name,
        lat: meta.lat,
        lng: meta.lng,
        requests: 0,
        apiCalls: 0,
        accessRequests: 0,
        threats: 0,
        blocked: 0,
        challenged: 0,
        rateLimited: 0,
        suspicious: 0,
        otherActions: 0,
        latSum: 0,
        latCount: 0,
        lastSeenMs: 0,
        events: [] as MapSanitizedEventDto[],
      };
      countryAccum.set(meta.code, entry);
      return entry;
    };

    const flowAccum = new Map<
      string,
      {
        originCode: string;
        originName: string;
        originLat: number;
        originLng: number;
        popCode: string;
        popCity: string;
        popLat: number;
        popLng: number;
        category: MapFlowCategory;
        count: number;
        latSum: number;
        latCount: number;
        lastSeenMs: number;
      }
    >();

    const popAccum = new Map<
      string,
      {
        colo: string;
        city: string;
        countryCode: string;
        lat: number;
        lng: number;
        requests: number;
        threats: number;
        latSum: number;
        latCount: number;
        isViewerPop: boolean;
      }
    >();

    const ensurePop = (coloCode: string | null | undefined) => {
      const resolved = resolvePopCoords(coloCode, viewerPopInfo);
      const existing = popAccum.get(resolved.colo);
      if (existing) return existing;
      const entry = {
        colo: resolved.colo,
        city: resolved.city,
        countryCode: resolved.countryCode,
        lat: resolved.lat,
        lng: resolved.lng,
        requests: 0,
        threats: 0,
        latSum: 0,
        latCount: 0,
        isViewerPop: resolved.colo === viewerColo,
      };
      popAccum.set(resolved.colo, entry);
      return entry;
    };

    const addFlow = (
      origin: { code: string; name: string; lat: number; lng: number },
      pop: { colo: string; city: string; lat: number; lng: number },
      category: MapFlowCategory,
      tsMs: number,
      durationMs?: number
    ) => {
      const key = `${origin.code}|${pop.colo}|${category}`;
      let flow = flowAccum.get(key);
      if (!flow) {
        flow = {
          originCode: origin.code,
          originName: origin.name,
          originLat: origin.lat,
          originLng: origin.lng,
          popCode: pop.colo,
          popCity: pop.city,
          popLat: pop.lat,
          popLng: pop.lng,
          category,
          count: 0,
          latSum: 0,
          latCount: 0,
          lastSeenMs: tsMs,
        };
        flowAccum.set(key, flow);
      }
      flow.count += 1;
      if (typeof durationMs === 'number' && Number.isFinite(durationMs) && durationMs > 0) {
        flow.latSum += durationMs;
        flow.latCount += 1;
      }
      if (tsMs > flow.lastSeenMs) flow.lastSeenMs = tsMs;
    };

    let totalRequests = 0;
    let totalApiCalls = 0;
    let totalAccessRequests = 0;
    let totalThreats = 0;

    // 1. Aggregate real Worker request_log rows
    for (const row of reqRows) {
      totalRequests += 1;
      const popNode = ensurePop(row.pop);
      popNode.requests += 1;
      if (row.duration_ms > 0) {
        popNode.latSum += row.duration_ms;
        popNode.latCount += 1;
      }

      const isAccess = row.route.startsWith('/api/auth');
      const isThreat = isThreatRequest(row.status, row.route);
      let cat: MapFlowCategory = 'api';
      if (isThreat) {
        cat = row.status === 429 ? 'challenged' : row.status === 403 ? 'blocked' : 'challenged';
        totalThreats += 1;
        popNode.threats += 1;
      } else if (isAccess) {
        cat = 'access';
        totalAccessRequests += 1;
      } else {
        cat = 'api';
        totalApiCalls += 1;
      }

      const rawCountry =
        row.country || (popNode.isViewerPop ? viewerCountry : popNode.countryCode);
      const cEntry = ensureCountry(rawCountry, row.lat, row.lng);
      if (cEntry) {
        cEntry.requests += 1;
        if (isThreat) {
          cEntry.threats += 1;
          if (cat === 'blocked') cEntry.blocked += 1;
          else cEntry.challenged += 1;
        } else if (isAccess) {
          cEntry.accessRequests += 1;
        } else {
          cEntry.apiCalls += 1;
        }
        if (row.duration_ms > 0) {
          cEntry.latSum += row.duration_ms;
          cEntry.latCount += 1;
        }
        if (row.ts > cEntry.lastSeenMs) cEntry.lastSeenMs = row.ts;

        addFlow(cEntry, popNode, cat, row.ts, row.duration_ms);
      }
    }

    // 2. Aggregate real Cloudflare firewall events inside [win.from, win.to]
    let fwBlocked = 0;
    let fwChallenged = 0;
    let fwRateLimited = 0;
    let fwSuspicious = 0;
    let fwReachedOrigin = 0;
    const hostCounts = new Map<string, number>();
    const allSanitizedEvents: MapSanitizedEventDto[] = [];

    const sortedFwEvents = Array.from(fwEventMap.values()).sort(
      (a, b) => b.tsMs - a.tsMs
    );

    for (const evt of sortedFwEvents) {
      if (evt.tsMs > latestAnyFirewallMs) latestAnyFirewallMs = evt.tsMs;
      const { flowCategory, isRateLimit, isReachedOrigin } = classifyFirewallCategory(
        evt.action,
        evt.source
      );

      totalThreats += 1;
      totalRequests += 1;
      if (flowCategory === 'blocked') fwBlocked += 1;
      else if (flowCategory === 'challenged') fwChallenged += 1;
      else fwSuspicious += 1;
      if (isRateLimit) fwRateLimited += 1;
      if (isReachedOrigin && (evt.edgeStatus === undefined || evt.edgeStatus >= 200)) {
        fwReachedOrigin += 1;
      }

      if (evt.host) {
        hostCounts.set(evt.host, (hostCounts.get(evt.host) ?? 0) + 1);
      }

      const popNode = ensurePop(evt.coloCode);
      popNode.requests += 1;
      popNode.threats += 1;

      const cMeta = resolveCountryGeo(evt.countryCode);
      const sanitized: MapSanitizedEventDto = {
        id: evt.id,
        action: evt.action,
        category: flowCategory,
        source: evt.source,
        countryCode: cMeta.code,
        countryName: cMeta.name,
        host: evt.host,
        path: evt.path,
        datetime: evt.datetime,
        ruleId: evt.ruleId,
        popCode: popNode.colo,
      };
      allSanitizedEvents.push(sanitized);

      const cEntry = ensureCountry(evt.countryCode);
      if (cEntry) {
        cEntry.requests += 1;
        cEntry.threats += 1;
        if (flowCategory === 'blocked') cEntry.blocked += 1;
        else if (flowCategory === 'challenged') cEntry.challenged += 1;
        else cEntry.suspicious += 1;
        if (isRateLimit) cEntry.rateLimited += 1;
        if (evt.tsMs > cEntry.lastSeenMs) cEntry.lastSeenMs = evt.tsMs;
        if (cEntry.events.length < 5) {
          cEntry.events.push(sanitized);
        }
        addFlow(cEntry, popNode, flowCategory, evt.tsMs);
      }
    }

    // Ensure viewer POP is always listed in POPs if there was activity or for reference
    const viewerPopEntry = ensurePop(viewerColo);
    if (viewerRtt !== null && viewerPopEntry.latCount === 0) {
      viewerPopEntry.latSum = viewerRtt;
      viewerPopEntry.latCount = 1;
    }

    const activeCountries: MapGeoCountryStatsDto[] = Array.from(countryAccum.values())
      .map((c) => ({
        code: c.code,
        name: c.name,
        lat: c.lat,
        lng: c.lng,
        requests: c.requests,
        apiCalls: c.apiCalls,
        accessRequests: c.accessRequests,
        threats: c.threats,
        blocked: c.blocked,
        challenged: c.challenged,
        rateLimited: c.rateLimited,
        suspicious: c.suspicious,
        otherActions: c.otherActions,
        avgLatencyMs: c.latCount > 0 ? Math.round(c.latSum / c.latCount) : null,
        lastSeenAt: c.lastSeenMs > 0 ? new Date(c.lastSeenMs).toISOString() : new Date(win.to).toISOString(),
        recentEvents: c.events,
      }))
      .sort((a, b) => b.requests + b.threats * 3 - (a.requests + a.threats * 3));

    const flows: MapGeoFlowDto[] = Array.from(flowAccum.values())
      .map((f) => ({
        id: `${f.originCode}->${f.popCode}:${f.category}`,
        originCode: f.originCode,
        originName: f.originName,
        originLat: f.originLat,
        originLng: f.originLng,
        popCode: f.popCode,
        popCity: f.popCity,
        popLat: f.popLat,
        popLng: f.popLng,
        category: f.category,
        count: f.count,
        avgLatencyMs: f.latCount > 0 ? Math.round(f.latSum / f.latCount) : null,
        lastSeenAt: new Date(f.lastSeenMs).toISOString(),
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 120);

    const pops: MapGeoPopNodeDto[] = Array.from(popAccum.values())
      .map((p) => {
        const avgLat = p.latCount > 0 ? Math.round(p.latSum / p.latCount) : null;
        const isBusy = p.requests > 400 || p.threats >= 10 || (avgLat !== null && avgLat > 250);
        return {
          colo: p.colo,
          city: p.city,
          countryCode: p.countryCode,
          lat: p.lat,
          lng: p.lng,
          requests: p.requests,
          threats: p.threats,
          avgLatencyMs: avgLat,
          status: (isBusy ? 'busy' : 'normal') as 'normal' | 'busy',
          isViewerPop: p.isViewerPop,
        };
      })
      .sort((a, b) => {
        if (a.isViewerPop !== b.isViewerPop) return a.isViewerPop ? -1 : 1;
        return b.requests - a.requests;
      });

    // Protection status logic (honest, strictly from real telemetry)
    const FW_STALE_THRESHOLD_MS = 24 * 3600 * 1000;
    const isCfConfigured = Boolean(env.CF_API_TOKEN) && secTelemetry.hasLiveCloudflareData;
    const isFwStale =
      latestAnyFirewallMs > 0
        ? now - latestAnyFirewallMs > FW_STALE_THRESHOLD_MS
        : true;

    let protectionState: MapProtectionState = 'active';
    let protectionReason = 'Cloudflare edge rules and Worker Threat Guard are active.';

    if (!isCfConfigured) {
      protectionState = 'check_protection';
      protectionReason = 'Cloudflare telemetry token missing or API unreachable.';
    } else if (isFwStale && totalThreats === 0) {
      protectionState = 'check_protection';
      protectionReason = 'No firewall telemetry received in over 24 hours.';
    } else if (
      (range === 'live' && totalThreats > 0) ||
      secTelemetry.liveAttackCount > 0
    ) {
      protectionState = 'under_attack';
      protectionReason = `Actively mitigating ${
        range === 'live' ? totalThreats : secTelemetry.liveAttackCount
      } incoming threat event(s).`;
    }

    const topAttackingCountries = activeCountries
      .filter((c) => c.threats > 0)
      .sort((a, b) => b.threats - a.threats)
      .slice(0, 3)
      .map((c) => ({ code: c.code, name: c.name, threats: c.threats }));

    let topTargetedHost: { host: string; count: number } | null = null;
    for (const [host, count] of hostCounts.entries()) {
      if (!topTargetedHost || count > topTargetedHost.count) {
        topTargetedHost = { host, count };
      }
    }

    return {
      range,
      from: win.from,
      to: win.to,
      generatedAt: now,
      viewerPop: {
        ...viewerPopInfo,
        rttMs: viewerRtt,
      },
      totals: {
        requests: totalRequests,
        apiCalls: totalApiCalls,
        accessRequests: totalAccessRequests,
        threats: totalThreats,
        activeCountries: activeCountries.length,
        activePops: pops.length,
      },
      activeCountries,
      flows,
      pops,
      protection: {
        state: protectionState,
        reason: protectionReason,
        totalThreats,
        blocked: fwBlocked,
        challenged: fwChallenged,
        rateLimited: fwRateLimited,
        suspicious: fwSuspicious,
        reachedOriginCount: fwReachedOrigin > 0 ? fwReachedOrigin : null,
        lastFirewallEventAt:
          latestAnyFirewallMs > 0 ? new Date(latestAnyFirewallMs).toISOString() : null,
        topAttackingCountries,
        topTargetedHost,
        recentEvents: allSanitizedEvents.slice(0, 10),
      },
    };
  },
};
