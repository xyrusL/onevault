import type { Env } from '../types/env.types';
import { cfFetch } from '../lib/cloudflare-api';
import {
  resolveColoAndCountryGeo,
  resolveCountryGeo,
} from '../../../src/features/dashboard/utils/flat-map-geo.utils';

export interface CloudflareFirewallEventDto {
  id: string;
  zoneId?: string;
  zoneName?: string;
  rayId?: string;
  action: string;
  clientCountryName: string;
  clientIP: string;
  clientAsn?: string;
  clientAsnDescription?: string;
  datetime: string;
  ruleId: string;
  ruleName?: string;
  description?: string;
  kind?: string;
  source: string;
  host: string;
  path?: string;
  httpMethod?: string;
  httpProtocol?: string;
  scheme?: string;
  hasQuery?: boolean;
  queryMasked?: string;
  userAgent?: string;
  coloCode?: string;
  edgeResponseStatus?: number;
  score?: number;
}

export interface FirewallEventRelatedItemDto {
  id: string;
  action: string;
  datetime: string;
  host: string;
  path?: string;
  source: string;
  ruleId: string;
}

export interface FirewallEventTimelineBucketDto {
  hourIso: string;
  label: string;
  count: number;
}

export interface CloudflareFirewallEventDetailDto {
  event: CloudflareFirewallEventDto;
  rawJson: Record<string, unknown> | null;
  cloudflareDashboardUrl?: string;
  relatedActivity: {
    sameIpCount24h: number;
    sameHostCount24h: number;
    recentSameIpEvents: FirewallEventRelatedItemDto[];
    timelineBuckets24h: FirewallEventTimelineBucketDto[];
  };
}

export interface CloudflareColoTrafficDto {
  coloCode: string;
  city: string;
  country: string;
  lat: number;
  lng: number;
  requests: number;
  bytes: number;
}

export interface CloudflareDailyMetricDto {
  date: string;
  requests: number;
  threats: number;
  bytes: number;
}

export interface CloudflareSecurityTelemetryDto {
  totalThreats7d: number;
  totalRequests7d: number;
  totalFirewallEvents: number;
  mitigationsByAction: Record<string, number>;
  topThreatCountries: Array<{
    countryCode: string;
    countryName: string;
    threats: number;
    lat: number;
    lng: number;
  }>;
  recentFirewallEvents: CloudflareFirewallEventDto[];
  topColos: CloudflareColoTrafficDto[];
  dailyMetrics: CloudflareDailyMetricDto[];
  hasLiveCloudflareData: boolean;
  liveAttackCount: number;
  liveThreatCountries: Array<{
    countryCode: string;
    countryName: string;
    action: string;
    datetime: string;
    lat: number;
    lng: number;
  }>;
}

export const KNOWN_COLOS: Record<string, { city: string; country: string; lat: number; lng: number }> = {
  SYD: { city: 'Sydney', country: 'Australia', lat: -33.8688, lng: 151.2093 },
  ICN: { city: 'Seoul', country: 'South Korea', lat: 37.5665, lng: 126.978 },
  MNL: { city: 'Manila', country: 'Philippines', lat: 14.5995, lng: 120.9842 },
  BOM: { city: 'Mumbai', country: 'India', lat: 19.076, lng: 72.8777 },
  CDG: { city: 'Paris', country: 'France', lat: 48.8566, lng: 2.3522 },
  AMS: { city: 'Amsterdam', country: 'Netherlands', lat: 52.3676, lng: 4.9041 },
  HKG: { city: 'Hong Kong', country: 'Hong Kong', lat: 22.3193, lng: 114.1694 },
  WAW: { city: 'Warsaw', country: 'Poland', lat: 52.2297, lng: 21.0122 },
  KIX: { city: 'Osaka', country: 'Japan', lat: 34.6937, lng: 135.5023 },
  NRT: { city: 'Tokyo', country: 'Japan', lat: 35.6762, lng: 139.6503 },
  SJC: { city: 'San Jose', country: 'United States', lat: 37.3382, lng: -121.8863 },
  LHR: { city: 'London', country: 'United Kingdom', lat: 51.5074, lng: -0.1278 },
  FRA: { city: 'Frankfurt', country: 'Germany', lat: 50.1109, lng: 8.6821 },
  SIN: { city: 'Singapore', country: 'Singapore', lat: 1.3521, lng: 103.8198 },
  YYZ: { city: 'Toronto', country: 'Canada', lat: 43.6532, lng: -79.3832 },
  SEA: { city: 'Seattle', country: 'United States', lat: 47.6062, lng: -122.3321 },
  DFW: { city: 'Dallas', country: 'United States', lat: 32.7767, lng: -96.797 },
  MXP: { city: 'Milan', country: 'Italy', lat: 45.4642, lng: 9.19 },
  LAX: { city: 'Los Angeles', country: 'United States', lat: 34.0522, lng: -118.2437 },
  ORD: { city: 'Chicago', country: 'United States', lat: 41.8781, lng: -87.6298 },
  EWR: { city: 'Newark', country: 'United States', lat: 40.7357, lng: -74.1724 },
  IAD: { city: 'Washington DC', country: 'United States', lat: 38.9072, lng: -77.0369 },
  MIA: { city: 'Miami', country: 'United States', lat: 25.7617, lng: -80.1918 },
  GRU: { city: 'São Paulo', country: 'Brazil', lat: -23.5505, lng: -46.6333 },
  JNB: { city: 'Johannesburg', country: 'South Africa', lat: -26.2041, lng: 28.0473 },
  DXB: { city: 'Dubai', country: 'United Arab Emirates', lat: 25.2048, lng: 55.2708 },
  MAD: { city: 'Madrid', country: 'Spain', lat: 40.4168, lng: -3.7038 },
  ZRH: { city: 'Zurich', country: 'Switzerland', lat: 47.3769, lng: 8.5417 },
  ARN: { city: 'Stockholm', country: 'Sweden', lat: 59.3293, lng: 18.0686 },
  CPH: { city: 'Copenhagen', country: 'Denmark', lat: 55.6761, lng: 12.5683 },
  MEL: { city: 'Melbourne', country: 'Australia', lat: -37.8136, lng: 144.9631 },
  BNE: { city: 'Brisbane', country: 'Australia', lat: -27.4698, lng: 153.0251 },
  AKL: { city: 'Auckland', country: 'New Zealand', lat: -36.8485, lng: 174.7633 },
  TPE: { city: 'Taipei', country: 'Taiwan', lat: 25.033, lng: 121.5654 },
  BKK: { city: 'Bangkok', country: 'Thailand', lat: 13.7563, lng: 100.5018 },
  KUL: { city: 'Kuala Lumpur', country: 'Malaysia', lat: 3.139, lng: 101.6869 },
  CGK: { city: 'Jakarta', country: 'Indonesia', lat: -6.2088, lng: 106.8456 },
  DEL: { city: 'Delhi', country: 'India', lat: 28.6139, lng: 77.209 },
  DOH: { city: 'Doha', country: 'Qatar', lat: 25.2854, lng: 51.531 },
  CAI: { city: 'Cairo', country: 'Egypt', lat: 30.0444, lng: 31.2357 },
  SCL: { city: 'Santiago', country: 'Chile', lat: -33.4489, lng: -70.6693 },
  EZE: { city: 'Buenos Aires', country: 'Argentina', lat: -34.6037, lng: -58.3816 },
  BOG: { city: 'Bogota', country: 'Colombia', lat: 4.711, lng: -74.0721 },
  LIM: { city: 'Lima', country: 'Peru', lat: -12.0464, lng: -77.0428 },
  MEX: { city: 'Mexico City', country: 'Mexico', lat: 19.4326, lng: -99.1332 },
};

export const KNOWN_COUNTRIES: Record<
  string,
  { name: string; lat: number; lng: number; continent: 'NA' | 'EU' | 'AS' | 'SA' | 'OC' | 'AF' }
> = {
  US: { name: 'United States', lat: 37.0902, lng: -95.7129, continent: 'NA' },
  AU: { name: 'Australia', lat: -25.2744, lng: 133.7751, continent: 'OC' },
  KR: { name: 'South Korea', lat: 35.9078, lng: 127.7669, continent: 'AS' },
  NL: { name: 'Netherlands', lat: 52.1326, lng: 5.2913, continent: 'EU' },
  PH: { name: 'Philippines', lat: 12.8797, lng: 121.774, continent: 'AS' },
  HK: { name: 'Hong Kong', lat: 22.3193, lng: 114.1694, continent: 'AS' },
  CA: { name: 'Canada', lat: 56.1304, lng: -106.3468, continent: 'NA' },
  PL: { name: 'Poland', lat: 51.9194, lng: 19.1451, continent: 'EU' },
  SG: { name: 'Singapore', lat: 1.3521, lng: 103.8198, continent: 'AS' },
  DE: { name: 'Germany', lat: 51.1657, lng: 10.4515, continent: 'EU' },
  GB: { name: 'United Kingdom', lat: 55.3781, lng: -3.436, continent: 'EU' },
  FR: { name: 'France', lat: 46.2276, lng: 2.2137, continent: 'EU' },
  JP: { name: 'Japan', lat: 36.2048, lng: 138.2529, continent: 'AS' },
  IN: { name: 'India', lat: 20.5937, lng: 78.9629, continent: 'AS' },
  CN: { name: 'China', lat: 35.8617, lng: 104.1954, continent: 'AS' },
  BR: { name: 'Brazil', lat: -14.235, lng: -51.9253, continent: 'SA' },
  ZA: { name: 'South Africa', lat: -30.5595, lng: 22.9375, continent: 'AF' },
  AE: { name: 'United Arab Emirates', lat: 23.4241, lng: 53.8478, continent: 'AS' },
  TR: { name: 'Turkey', lat: 38.9637, lng: 35.2433, continent: 'AS' },
  IT: { name: 'Italy', lat: 41.8719, lng: 12.5674, continent: 'EU' },
  ES: { name: 'Spain', lat: 40.4637, lng: -3.7492, continent: 'EU' },
  NZ: { name: 'New Zealand', lat: -40.9006, lng: 174.886, continent: 'OC' },
  MX: { name: 'Mexico', lat: 23.6345, lng: -102.5528, continent: 'NA' },
  ID: { name: 'Indonesia', lat: -0.7893, lng: 113.9213, continent: 'AS' },
  TH: { name: 'Thailand', lat: 15.87, lng: 100.9925, continent: 'AS' },
  VN: { name: 'Vietnam', lat: 14.0583, lng: 108.2772, continent: 'AS' },
  MY: { name: 'Malaysia', lat: 4.2105, lng: 101.9758, continent: 'AS' },
  TW: { name: 'Taiwan', lat: 23.6978, lng: 120.9605, continent: 'AS' },
  SE: { name: 'Sweden', lat: 60.1282, lng: 18.6435, continent: 'EU' },
  CH: { name: 'Switzerland', lat: 46.8182, lng: 8.2275, continent: 'EU' },
  AT: { name: 'Austria', lat: 47.5162, lng: 14.5501, continent: 'EU' },
  BE: { name: 'Belgium', lat: 50.5039, lng: 4.4699, continent: 'EU' },
  IE: { name: 'Ireland', lat: 53.1424, lng: -7.6921, continent: 'EU' },
  NO: { name: 'Norway', lat: 60.472, lng: 8.4689, continent: 'EU' },
  DK: { name: 'Denmark', lat: 56.2639, lng: 9.5018, continent: 'EU' },
  FI: { name: 'Finland', lat: 61.9241, lng: 25.7482, continent: 'EU' },
  CZ: { name: 'Czech Republic', lat: 49.8175, lng: 15.473, continent: 'EU' },
  RO: { name: 'Romania', lat: 45.9432, lng: 24.9668, continent: 'EU' },
  UA: { name: 'Ukraine', lat: 48.3794, lng: 31.1656, continent: 'EU' },
  IL: { name: 'Israel', lat: 31.0461, lng: 34.8516, continent: 'AS' },
  EG: { name: 'Egypt', lat: 26.8206, lng: 30.8025, continent: 'AF' },
  NG: { name: 'Nigeria', lat: 9.082, lng: 8.6753, continent: 'AF' },
  KE: { name: 'Kenya', lat: -0.0236, lng: 37.9062, continent: 'AF' },
  AR: { name: 'Argentina', lat: -38.4161, lng: -63.6167, continent: 'SA' },
  CL: { name: 'Chile', lat: -35.6751, lng: -71.543, continent: 'SA' },
  CO: { name: 'Colombia', lat: 4.5709, lng: -74.2973, continent: 'SA' },
  PE: { name: 'Peru', lat: -9.19, lng: -75.0152, continent: 'SA' },
};

// In-memory cache in worker runtime keyed by range to protect Cloudflare Free Tier & prevent rate-limiting
const cachedTelemetryByRange = new Map<
  string,
  { data: CloudflareSecurityTelemetryDto; fetchedAt: number }
>();
const cachedEventsById = new Map<
  string,
  { event: CloudflareFirewallEventDto; rawJson: Record<string, unknown> }
>();
const persistedEventIds = new Set<string>();
const TELEMETRY_CACHE_TTL_MS = 60000; // 60 seconds TTL

const FALLBACK_ZONE_NAMES: Record<string, string> = {
  '3d6bf35a0d76404bae731257d5ee8a58': 'ainxe.com',
  '0eac00bf795003fb6744685ae5c50e17': 'dezely.com',
  '60be8001944d6c2354d8ccedc81bf06a': 'deze.me',
};

const SENSITIVE_QUERY_PARAM_RE =
  /^(?:token|secret|key|auth|pass|pwd|password|jwt|session|sig|signature|code|otp|totp|credential|bearer|cookie|apikey|api_key|access_token|refresh_token|nonce|state|ticket|hash|hmac)$/i;

interface RawCfFirewallEvent {
  action: string;
  clientCountryName: string;
  clientIP: string;
  clientAsn?: string;
  clientASNDescription?: string;
  datetime: string;
  ruleId: string;
  source: string;
  clientRequestHTTPHost: string;
  clientRequestPath?: string;
  clientRequestHTTPMethodName?: string;
  clientRequestQuery?: string;
  clientRequestScheme?: string;
  clientRequestHTTPProtocol?: string;
  userAgent?: string;
  rayName?: string;
  description?: string;
  kind?: string;
  coloCode?: string;
  edgeResponseStatus?: number;
}

interface GraphQLZoneNode {
  zoneTag: string;
  httpRequests1dGroups?: Array<{
    dimensions: { date: string };
    sum: { requests?: number; bytes?: number; threats?: number; pageViews?: number };
  }>;
  firewallEventsAdaptive?: RawCfFirewallEvent[];
  httpRequestsAdaptiveGroups?: Array<{
    count: number;
    dimensions: { clientCountryName: string; coloCode: string };
    sum: { edgeResponseBytes?: number; visits?: number };
  }>;
}

interface GraphQLResponse {
  data?: {
    viewer?: {
      zones?: GraphQLZoneNode[];
    };
  };
  errors?: Array<{ message: string }>;
}

interface StoredFirewallEventRow {
  id: string;
  zone_id: string | null;
  zone_name: string | null;
  ray_id: string | null;
  action: string;
  source: string | null;
  rule_id: string | null;
  rule_name: string | null;
  description: string | null;
  kind: string | null;
  client_ip: string;
  client_country_code: string | null;
  client_asn: string | null;
  client_asn_description: string | null;
  user_agent: string | null;
  host: string | null;
  path: string | null;
  http_method: string | null;
  http_protocol: string | null;
  scheme: string | null;
  has_query: number;
  query_masked: string | null;
  colo_code: string | null;
  edge_response_status: number | null;
  score: number | null;
  occurred_at: string;
  raw_json: string | null;
}

function cleanOptionalString(val: unknown): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/**
 * Masks query-string values so secrets, tokens, or session params are never stored or leaked.
 */
function maskQueryString(rawQuery?: string | null): {
  hasQuery: boolean;
  queryMasked: string | undefined;
} {
  const cleaned = typeof rawQuery === 'string' ? rawQuery.replace(/^\?/, '').trim() : '';
  if (!cleaned) {
    return { hasQuery: false, queryMasked: undefined };
  }

  const maskedParts = cleaned.split('&').map((part) => {
    if (!part) return '';
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) {
      return part.length > 24 ? `${part.slice(0, 6)}***` : part;
    }
    const rawKey = part.slice(0, eqIdx);
    const rawVal = part.slice(eqIdx + 1);
    let decodedKey = rawKey;
    try {
      decodedKey = decodeURIComponent(rawKey);
    } catch {
      // Keep rawKey if malformed encoding
    }

    const looksSensitive =
      SENSITIVE_QUERY_PARAM_RE.test(decodedKey) ||
      rawVal.length >= 20 ||
      rawVal.includes('.');

    return looksSensitive ? `${rawKey}=***` : `${rawKey}=${rawVal}`;
  });

  return {
    hasQuery: true,
    queryMasked: maskedParts.filter(Boolean).join('&') || '***',
  };
}

async function buildStableEventId(
  zoneTag: string,
  evt: RawCfFirewallEvent
): Promise<string> {
  const seed = [
    zoneTag,
    evt.rayName ?? '',
    evt.datetime ?? '',
    evt.clientIP ?? '',
    evt.action ?? '',
    evt.source ?? '',
    evt.ruleId ?? '',
    evt.clientRequestHTTPHost ?? '',
    evt.clientRequestPath ?? '',
  ].join('|');

  const bytes = new TextEncoder().encode(seed);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const hex = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  const cleanRay = (evt.rayName ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 20);

  return cleanRay ? `cf_${cleanRay}_${hex.slice(0, 8)}` : `cf_${hex.slice(0, 16)}`;
}

function mapStoredRowToDto(row: StoredFirewallEventRow): {
  event: CloudflareFirewallEventDto;
  rawJson: Record<string, unknown> | null;
} {
  let parsedRaw: Record<string, unknown> | null = null;
  if (row.raw_json) {
    try {
      parsedRaw = JSON.parse(row.raw_json) as Record<string, unknown>;
    } catch {
      parsedRaw = null;
    }
  }

  return {
    event: {
      id: row.id,
      zoneId: cleanOptionalString(row.zone_id),
      zoneName: cleanOptionalString(row.zone_name),
      rayId: cleanOptionalString(row.ray_id),
      action: row.action,
      clientCountryName: (row.client_country_code || 'XX').toUpperCase(),
      clientIP: row.client_ip,
      clientAsn: cleanOptionalString(row.client_asn),
      clientAsnDescription: cleanOptionalString(row.client_asn_description),
      datetime: row.occurred_at,
      ruleId: row.rule_id || '',
      ruleName: cleanOptionalString(row.rule_name),
      description: cleanOptionalString(row.description),
      kind: cleanOptionalString(row.kind),
      source: row.source || '',
      host: row.host || '',
      path: cleanOptionalString(row.path),
      httpMethod: cleanOptionalString(row.http_method),
      httpProtocol: cleanOptionalString(row.http_protocol),
      scheme: cleanOptionalString(row.scheme),
      hasQuery: Boolean(row.has_query),
      queryMasked: cleanOptionalString(row.query_masked),
      userAgent: cleanOptionalString(row.user_agent),
      coloCode: cleanOptionalString(row.colo_code),
      edgeResponseStatus:
        typeof row.edge_response_status === 'number'
          ? row.edge_response_status
          : undefined,
      score: typeof row.score === 'number' ? row.score : undefined,
    },
    rawJson: parsedRaw,
  };
}

function buildGraphQLQuery(extended: boolean): string {
  const firewallFields = extended
    ? `
                action
                clientCountryName
                clientIP
                clientAsn
                clientASNDescription
                datetime
                ruleId
                source
                clientRequestHTTPHost
                clientRequestPath
                clientRequestHTTPMethodName
                clientRequestQuery
                clientRequestScheme
                clientRequestHTTPProtocol
                userAgent
                rayName
                description
                kind
                coloCode
                edgeResponseStatus
      `
    : `
                action
                clientCountryName
                clientIP
                clientAsn
                datetime
                ruleId
                source
                clientRequestHTTPHost
                clientRequestPath
                clientRequestHTTPMethodName
                userAgent
                rayName
                description
      `;

  return `
        query GetSecurityAndTraffic($zoneTags: [String!], $sinceDate: String!, $sinceDateTime: String!, $dailyLimit: Int!) {
          viewer {
            zones(filter: { zoneTag_in: $zoneTags }) {
              zoneTag
              httpRequests1dGroups(limit: $dailyLimit, filter: { date_geq: $sinceDate }) {
                dimensions { date }
                sum { requests bytes threats pageViews }
              }
              firewallEventsAdaptive(limit: 100, filter: { datetime_geq: $sinceDateTime }) {
                ${firewallFields}
              }
              httpRequestsAdaptiveGroups(limit: 100, filter: { datetime_geq: $sinceDateTime }) {
                count
                dimensions {
                  clientCountryName
                  coloCode
                }
                sum {
                  edgeResponseBytes
                  visits
                }
              }
            }
          }
        }
      `;
}

async function fetchGraphQLZones(
  env: Env,
  zoneTags: string[],
  sinceDate: string,
  sinceDateTime: string,
  dailyLimit: number
): Promise<GraphQLZoneNode[]> {
  const runQuery = async (query: string) => {
    const response = await fetch('https://api.cloudflare.com/client/v4/graphql', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.CF_API_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        query,
        variables: { zoneTags, sinceDate, sinceDateTime, dailyLimit },
      }),
    });
    if (!response.ok) {
      throw new Error(`Cloudflare GraphQL HTTP ${response.status}`);
    }
    return (await response.json()) as GraphQLResponse;
  };

  const extendedBody = await runQuery(buildGraphQLQuery(true));
  const extendedZones = extendedBody.data?.viewer?.zones ?? [];
  if (extendedZones.length > 0 && !extendedBody.errors?.length) {
    return extendedZones;
  }

  // Fallback gracefully if a Cloudflare plan rejects an extended scalar field
  if (extendedBody.errors?.length && extendedZones.length === 0) {
    const fallbackBody = await runQuery(buildGraphQLQuery(false));
    const fallbackZones = fallbackBody.data?.viewer?.zones ?? [];
    if (fallbackZones.length > 0) {
      return fallbackZones;
    }
  }

  return extendedZones;
}

async function persistFirewallEvents(
  env: Env,
  items: Array<{ event: CloudflareFirewallEventDto; rawJson: Record<string, unknown> }>
): Promise<void> {
  if (!env.DB || items.length === 0) return;

  const pending = items.filter((item) => !persistedEventIds.has(item.event.id));
  if (pending.length === 0) return;

  const nowIso = new Date().toISOString();
  const sql = `
    INSERT INTO cloudflare_firewall_events (
      id, zone_id, zone_name, ray_id, action, source, rule_id, rule_name,
      description, kind, client_ip, client_country_code, client_asn,
      client_asn_description, user_agent, host, path, http_method,
      http_protocol, scheme, has_query, query_masked, colo_code,
      edge_response_status, score, occurred_at, raw_json, created_at
    ) VALUES (
      ?, ?, ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?
    )
    ON CONFLICT(id) DO UPDATE SET
      zone_id = COALESCE(cloudflare_firewall_events.zone_id, excluded.zone_id),
      zone_name = COALESCE(cloudflare_firewall_events.zone_name, excluded.zone_name),
      ray_id = COALESCE(cloudflare_firewall_events.ray_id, excluded.ray_id),
      rule_name = COALESCE(cloudflare_firewall_events.rule_name, excluded.rule_name),
      description = COALESCE(cloudflare_firewall_events.description, excluded.description),
      kind = COALESCE(cloudflare_firewall_events.kind, excluded.kind),
      client_asn = COALESCE(cloudflare_firewall_events.client_asn, excluded.client_asn),
      client_asn_description = COALESCE(cloudflare_firewall_events.client_asn_description, excluded.client_asn_description),
      user_agent = COALESCE(cloudflare_firewall_events.user_agent, excluded.user_agent),
      path = COALESCE(cloudflare_firewall_events.path, excluded.path),
      http_method = COALESCE(cloudflare_firewall_events.http_method, excluded.http_method),
      http_protocol = COALESCE(cloudflare_firewall_events.http_protocol, excluded.http_protocol),
      scheme = COALESCE(cloudflare_firewall_events.scheme, excluded.scheme),
      query_masked = COALESCE(cloudflare_firewall_events.query_masked, excluded.query_masked),
      colo_code = COALESCE(cloudflare_firewall_events.colo_code, excluded.colo_code),
      edge_response_status = COALESCE(cloudflare_firewall_events.edge_response_status, excluded.edge_response_status),
      raw_json = COALESCE(cloudflare_firewall_events.raw_json, excluded.raw_json)
  `;

  try {
    const CHUNK_SIZE = 40;
    for (let i = 0; i < pending.length; i += CHUNK_SIZE) {
      const chunk = pending.slice(i, i + CHUNK_SIZE);
      const statements = chunk.map(({ event, rawJson }) =>
        env.DB!.prepare(sql).bind(
          event.id,
          event.zoneId ?? null,
          event.zoneName ?? null,
          event.rayId ?? null,
          event.action,
          event.source || null,
          event.ruleId || null,
          event.ruleName ?? null,
          event.description ?? null,
          event.kind ?? null,
          event.clientIP,
          event.clientCountryName || null,
          event.clientAsn ?? null,
          event.clientAsnDescription ?? null,
          event.userAgent ?? null,
          event.host || null,
          event.path ?? null,
          event.httpMethod ?? null,
          event.httpProtocol ?? null,
          event.scheme ?? null,
          event.hasQuery ? 1 : 0,
          event.queryMasked ?? null,
          event.coloCode ?? null,
          event.edgeResponseStatus ?? null,
          event.score ?? null,
          event.datetime,
          JSON.stringify(rawJson),
          nowIso
        )
      );
      await env.DB.batch(statements);
      for (const { event } of chunk) {
        persistedEventIds.add(event.id);
      }
      if (persistedEventIds.size > 1200) {
        const overflow = persistedEventIds.size - 1000;
        let removed = 0;
        for (const id of persistedEventIds) {
          persistedEventIds.delete(id);
          removed++;
          if (removed >= overflow) break;
        }
      }
    }
  } catch {
    // Graceful no-op if migration 0015 has not been applied yet
  }
}

function buildTimelineBuckets24h(
  timestamps: string[],
  nowMs: number
): FirewallEventTimelineBucketDto[] {
  const BUCKET_COUNT = 24;
  const HOUR_MS = 3600 * 1000;
  const currentHourStart = Math.floor(nowMs / HOUR_MS) * HOUR_MS;
  const firstHourStart = currentHourStart - (BUCKET_COUNT - 1) * HOUR_MS;

  const counts = new Array<number>(BUCKET_COUNT).fill(0);
  for (const iso of timestamps) {
    const t = new Date(iso).getTime();
    if (Number.isNaN(t)) continue;
    const idx = Math.floor((t - firstHourStart) / HOUR_MS);
    if (idx >= 0 && idx < BUCKET_COUNT) {
      counts[idx]++;
    }
  }

  return counts.map((count, idx) => {
    const startMs = firstHourStart + idx * HOUR_MS;
    const d = new Date(startMs);
    const label = `${String(d.getUTCHours()).padStart(2, '0')}:00 UTC`;
    return {
      hourIso: d.toISOString(),
      label,
      count,
    };
  });
}

function buildCloudflareDashboardUrl(
  env: Env,
  event: CloudflareFirewallEventDto
): string | undefined {
  const accountId = cleanOptionalString(env.CF_ACCOUNT_ID);
  if (!accountId) return undefined;

  const zoneName =
    event.zoneName ||
    (event.zoneId ? FALLBACK_ZONE_NAMES[event.zoneId] : undefined) ||
    Object.values(FALLBACK_ZONE_NAMES).find(
      (z) => event.host === z || event.host.endsWith(`.${z}`)
    );

  if (!zoneName) return undefined;

  const base = `https://dash.cloudflare.com/${encodeURIComponent(accountId)}/${encodeURIComponent(zoneName)}/security/events`;
  return event.rayId ? `${base}?ray-id=${encodeURIComponent(event.rayId)}` : base;
}

export const cloudflareTelemetryService = {
  async getSecurityTelemetry(
    env: Env,
    range = '7d'
  ): Promise<CloudflareSecurityTelemetryDto> {
    const now = Date.now();
    const cacheKey = range === '30d' ? '30d' : '7d';
    const cachedEntry = cachedTelemetryByRange.get(cacheKey);
    if (cachedEntry && now - cachedEntry.fetchedAt < TELEMETRY_CACHE_TTL_MS) {
      return cachedEntry.data;
    }

    if (!env.CF_API_TOKEN) {
      return {
        totalThreats7d: 0,
        totalRequests7d: 0,
        totalFirewallEvents: 0,
        mitigationsByAction: {},
        topThreatCountries: [],
        recentFirewallEvents: [],
        topColos: [],
        dailyMetrics: [],
        hasLiveCloudflareData: false,
        liveAttackCount: 0,
        liveThreatCountries: [],
      };
    }

    try {
      // 1. Resolve Zone IDs & names: either from Cloudflare Zones REST API or known active zones
      let zoneTags: string[] = [];
      const zoneNameById = new Map<string, string>(
        Object.entries(FALLBACK_ZONE_NAMES)
      );
      try {
        interface ZoneSummary {
          id: string;
          name?: string;
        }
        const zones = await cfFetch<ZoneSummary[]>(
          env,
          `/zones?account.id=${env.CF_ACCOUNT_ID}&per_page=50&status=active`
        );
        zoneTags = zones.map((z) => z.id);
        for (const z of zones) {
          if (z.name) zoneNameById.set(z.id, z.name);
        }
      } catch {
        // Fallback to known zones if zones REST endpoint errors
      }

      if (zoneTags.length === 0) {
        zoneTags = Object.keys(FALLBACK_ZONE_NAMES);
      }

      const daysForDaily = cacheKey === '30d' ? 30 : 7;
      const sinceDailyDate = new Date(now - daysForDaily * 86400000)
        .toISOString()
        .slice(0, 10);
      // Keep adaptive queries capped at 7 days max so Cloudflare Free-tier GraphQL never errors
      const sevenDaysAgoIso = new Date(now - 7 * 86400000).toISOString();

      const zonesData = await fetchGraphQLZones(
        env,
        zoneTags,
        sinceDailyDate,
        sevenDaysAgoIso,
        cacheKey === '30d' ? 32 : 14
      );

      let totalRequests7d = 0;
      let totalThreats7d = 0;
      const mitigationsByAction: Record<string, number> = {};
      const threatCountryCounts: Record<string, number> = {};
      const coloAggregates: Record<
        string,
        { count: number; bytes: number; country: string }
      > = {};
      const dailyMap: Record<string, { requests: number; threats: number; bytes: number }> = {};
      const allFirewallEvents: CloudflareFirewallEventDto[] = [];
      const persistItems: Array<{
        event: CloudflareFirewallEventDto;
        rawJson: Record<string, unknown>;
      }> = [];
      const batchIdCounts = new Map<string, number>();

      for (const zone of zonesData) {
        const zoneName = zoneNameById.get(zone.zoneTag);

        // Daily HTTP metrics
        for (const day of zone.httpRequests1dGroups || []) {
          const reqs = day.sum?.requests || 0;
          const threats = day.sum?.threats || 0;
          const bytes = day.sum?.bytes || 0;
          totalRequests7d += reqs;
          totalThreats7d += threats;

          const dKey = day.dimensions?.date;
          if (dKey) {
            if (!dailyMap[dKey]) {
              dailyMap[dKey] = { requests: 0, threats: 0, bytes: 0 };
            }
            dailyMap[dKey].requests += reqs;
            dailyMap[dKey].threats += threats;
            dailyMap[dKey].bytes += bytes;
          }
        }

        // Firewall adaptive events
        for (const evt of zone.firewallEventsAdaptive || []) {
          const act = evt.action || 'block';
          mitigationsByAction[act] = (mitigationsByAction[act] || 0) + 1;

          const cCountry = (evt.clientCountryName || 'XX').toUpperCase();
          threatCountryCounts[cCountry] = (threatCountryCounts[cCountry] || 0) + 1;

          const baseId = await buildStableEventId(zone.zoneTag, evt);
          const seenCount = batchIdCounts.get(baseId) ?? 0;
          batchIdCounts.set(baseId, seenCount + 1);
          const stableId = seenCount === 0 ? baseId : `${baseId}_${seenCount + 1}`;

          const { hasQuery, queryMasked } = maskQueryString(evt.clientRequestQuery);
          const description = cleanOptionalString(evt.description);

          const dto: CloudflareFirewallEventDto = {
            id: stableId,
            zoneId: zone.zoneTag,
            zoneName,
            rayId: cleanOptionalString(evt.rayName),
            action: act,
            clientCountryName: cCountry,
            clientIP: evt.clientIP,
            clientAsn:
              evt.clientAsn !== undefined && evt.clientAsn !== null
                ? String(evt.clientAsn)
                : undefined,
            clientAsnDescription: cleanOptionalString(evt.clientASNDescription),
            datetime: evt.datetime,
            ruleId: evt.ruleId || '',
            ruleName: description,
            description,
            kind: cleanOptionalString(evt.kind),
            source: evt.source || '',
            host: evt.clientRequestHTTPHost || '',
            path: cleanOptionalString(evt.clientRequestPath),
            httpMethod: cleanOptionalString(evt.clientRequestHTTPMethodName),
            httpProtocol: cleanOptionalString(evt.clientRequestHTTPProtocol),
            scheme: cleanOptionalString(evt.clientRequestScheme),
            hasQuery,
            queryMasked,
            userAgent: cleanOptionalString(evt.userAgent),
            coloCode: cleanOptionalString(evt.coloCode)?.toUpperCase(),
            edgeResponseStatus:
              typeof evt.edgeResponseStatus === 'number'
                ? evt.edgeResponseStatus
                : undefined,
          };

          const sanitizedRaw: Record<string, unknown> = {
            ...evt,
            zoneTag: zone.zoneTag,
            zoneName,
            clientRequestQuery: hasQuery ? queryMasked ?? '***' : '',
          };

          allFirewallEvents.push(dto);
          persistItems.push({ event: dto, rawJson: sanitizedRaw });
          cachedEventsById.set(dto.id, { event: dto, rawJson: sanitizedRaw });
        }

        // Colo edge routing groups
        for (const group of zone.httpRequestsAdaptiveGroups || []) {
          const colo = (group.dimensions?.coloCode || '').toUpperCase();
          if (colo) {
            if (!coloAggregates[colo]) {
              coloAggregates[colo] = {
                count: 0,
                bytes: 0,
                country: group.dimensions?.clientCountryName || 'US',
              };
            }
            coloAggregates[colo].count += group.count || 0;
            coloAggregates[colo].bytes += group.sum?.edgeResponseBytes || 0;
          }
        }
      }

      // Persist newly observed firewall events to D1 (deduped so repeat polls do 0 writes)
      await persistFirewallEvents(env, persistItems);

      if (cachedEventsById.size > 1500) {
        const overflow = cachedEventsById.size - 1000;
        let removed = 0;
        for (const key of cachedEventsById.keys()) {
          cachedEventsById.delete(key);
          removed++;
          if (removed >= overflow) break;
        }
      }

      // Format top colos with resolved coordinates (never falling back to dummy [20, 0])
      const topColos: CloudflareColoTrafficDto[] = Object.entries(coloAggregates)
        .sort((a, b) => b[1].count - a[1].count)
        .slice(0, 16)
        .map(([coloCode, data]) => {
          const resolved = resolveColoAndCountryGeo({
            coloCode,
            country: data.country,
          });
          return {
            coloCode: resolved.coloCode,
            city: resolved.city,
            country: resolved.countryCode,
            lat: resolved.lat,
            lng: resolved.lng,
            requests: data.count,
            bytes: data.bytes,
          };
        });

      // Format top threat countries
      const topThreatCountries = Object.entries(threatCountryCounts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 12)
        .map(([cCode, count]) => {
          const info = resolveCountryGeo(cCode);
          return {
            countryCode: info.code,
            countryName: info.name,
            threats: count,
            lat: info.lat,
            lng: info.lng,
          };
        });

      // Format daily metrics
      const dailyMetrics: CloudflareDailyMetricDto[] = Object.entries(dailyMap)
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([date, d]) => ({
          date,
          requests: d.requests,
          threats: d.threats,
          bytes: d.bytes,
        }));

      // Sort recent firewall events descending by datetime
      allFirewallEvents.sort(
        (a, b) => new Date(b.datetime).getTime() - new Date(a.datetime).getTime()
      );

      // A LIVE attack must be actively detected in the recent live window (last 15 minutes)
      const LIVE_ATTACK_WINDOW_MS = 15 * 60 * 1000;
      const liveEvents = allFirewallEvents.filter((evt) => {
        const t = new Date(evt.datetime).getTime();
        return !isNaN(t) && now - t <= LIVE_ATTACK_WINDOW_MS;
      });

      const liveAttackCount = liveEvents.length;
      const liveThreatCountryMap = new Map<
        string,
        {
          countryCode: string;
          countryName: string;
          action: string;
          datetime: string;
          lat: number;
          lng: number;
        }
      >();

      for (const evt of liveEvents) {
        const info = resolveCountryGeo(evt.clientCountryName || 'US');
        if (!liveThreatCountryMap.has(info.code)) {
          liveThreatCountryMap.set(info.code, {
            countryCode: info.code,
            countryName: info.name,
            action: evt.action,
            datetime: evt.datetime,
            lat: info.lat,
            lng: info.lng,
          });
        }
      }

      const liveThreatCountries = Array.from(liveThreatCountryMap.values());

      const result: CloudflareSecurityTelemetryDto = {
        totalThreats7d,
        totalRequests7d,
        totalFirewallEvents: allFirewallEvents.length,
        mitigationsByAction,
        topThreatCountries,
        recentFirewallEvents: allFirewallEvents.slice(0, 50),
        topColos,
        dailyMetrics,
        hasLiveCloudflareData: true,
        liveAttackCount,
        liveThreatCountries,
      };

      cachedTelemetryByRange.set(cacheKey, { data: result, fetchedAt: now });
      return result;
    } catch {
      // Fallback gracefully on any API error without breaking dashboard
      return (
        cachedEntry?.data ?? {
          totalThreats7d: 0,
          totalRequests7d: 0,
          totalFirewallEvents: 0,
          mitigationsByAction: {},
          topThreatCountries: [],
          recentFirewallEvents: [],
          topColos: [],
          dailyMetrics: [],
          hasLiveCloudflareData: false,
          liveAttackCount: 0,
          liveThreatCountries: [],
        }
      );
    }
  },

  async getFirewallEventDetail(
    env: Env,
    eventId: string
  ): Promise<CloudflareFirewallEventDetailDto | null> {
    const cleanId = eventId.trim();
    if (!cleanId) return null;

    let found: {
      event: CloudflareFirewallEventDto;
      rawJson: Record<string, unknown> | null;
    } | null = null;

    // 1. Check D1 persisted firewall events first
    if (env.DB) {
      try {
        const row = await env.DB.prepare(
          `SELECT * FROM cloudflare_firewall_events WHERE id = ? LIMIT 1`
        )
          .bind(cleanId)
          .first<StoredFirewallEventRow>();
        if (row) {
          found = mapStoredRowToDto(row);
        }
      } catch {
        // Table may not exist yet in un-migrated environments; continue to memory/live lookup
      }
    }

    // 2. Fallback to in-memory isolate cache or trigger a telemetry sync
    if (!found) {
      const mem = cachedEventsById.get(cleanId);
      if (mem) {
        found = mem;
      } else {
        await this.getSecurityTelemetry(env, '7d');
        found = cachedEventsById.get(cleanId) ?? null;
      }
    }

    if (!found) return null;

    const { event, rawJson } = found;
    const nowMs = Date.now();
    const since24hIso = new Date(nowMs - 24 * 3600 * 1000).toISOString();

    // 3. Compute 24h related activity (D1 + in-memory merge, deduplicated by id)
    const relatedMap = new Map<string, CloudflareFirewallEventDto>();
    const sameHostIds = new Set<string>();
    const sameIpTimestamps: string[] = [];

    if (env.DB) {
      try {
        const [ipRowsRes, hostCountRes] = await Promise.all([
          env.DB.prepare(
            `SELECT id, action, source, rule_id, host, path, occurred_at
             FROM cloudflare_firewall_events
             WHERE client_ip = ? AND occurred_at >= ?
             ORDER BY occurred_at DESC
             LIMIT 250`
          )
            .bind(event.clientIP, since24hIso)
            .all<{
              id: string;
              action: string;
              source: string | null;
              rule_id: string | null;
              host: string | null;
              path: string | null;
              occurred_at: string;
            }>(),
          event.host
            ? env.DB.prepare(
                `SELECT id FROM cloudflare_firewall_events
                 WHERE host = ? AND occurred_at >= ?
                 LIMIT 500`
              )
                .bind(event.host, since24hIso)
                .all<{ id: string }>()
            : Promise.resolve({ results: [] as Array<{ id: string }> }),
        ]);

        for (const r of ipRowsRes.results ?? []) {
          relatedMap.set(r.id, {
            id: r.id,
            action: r.action,
            clientCountryName: event.clientCountryName,
            clientIP: event.clientIP,
            datetime: r.occurred_at,
            ruleId: r.rule_id || '',
            source: r.source || '',
            host: r.host || '',
            path: cleanOptionalString(r.path),
          });
        }
        for (const r of hostCountRes.results ?? []) {
          sameHostIds.add(r.id);
        }
      } catch {
        // Ignore D1 errors if migration is pending
      }
    }

    for (const { event: memEvt } of cachedEventsById.values()) {
      const t = new Date(memEvt.datetime).getTime();
      if (Number.isNaN(t) || nowMs - t > 24 * 3600 * 1000) continue;
      if (memEvt.clientIP === event.clientIP && !relatedMap.has(memEvt.id)) {
        relatedMap.set(memEvt.id, memEvt);
      }
      if (event.host && memEvt.host === event.host) {
        sameHostIds.add(memEvt.id);
      }
    }

    const sameIpEvents24h = Array.from(relatedMap.values()).sort(
      (a, b) => new Date(b.datetime).getTime() - new Date(a.datetime).getTime()
    );
    for (const item of sameIpEvents24h) {
      sameIpTimestamps.push(item.datetime);
    }

    const recentSameIpEvents: FirewallEventRelatedItemDto[] = sameIpEvents24h
      .slice(0, 5)
      .map((item) => ({
        id: item.id,
        action: item.action,
        datetime: item.datetime,
        host: item.host,
        path: item.path,
        source: item.source,
        ruleId: item.ruleId,
      }));

    const timelineBuckets24h = buildTimelineBuckets24h(sameIpTimestamps, nowMs);

    return {
      event,
      rawJson:
        rawJson ?? {
          id: event.id,
          action: event.action,
          source: event.source,
          ruleId: event.ruleId,
          description: event.description ?? null,
          clientIP: event.clientIP,
          clientCountryName: event.clientCountryName,
          clientAsn: event.clientAsn ?? null,
          clientAsnDescription: event.clientAsnDescription ?? null,
          host: event.host,
          path: event.path ?? null,
          httpMethod: event.httpMethod ?? null,
          queryMasked: event.queryMasked ?? null,
          userAgent: event.userAgent ?? null,
          rayId: event.rayId ?? null,
          datetime: event.datetime,
        },
      cloudflareDashboardUrl: buildCloudflareDashboardUrl(env, event),
      relatedActivity: {
        sameIpCount24h: sameIpEvents24h.length,
        sameHostCount24h: sameHostIds.size,
        recentSameIpEvents,
        timelineBuckets24h,
      },
    };
  },
};
