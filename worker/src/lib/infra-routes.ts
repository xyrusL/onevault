/**
 * Shared route taxonomy for the Infrastructure monitor.
 * Used by the request-log middleware (to normalize paths), the graph aggregator
 * (to group routes into API groups) and the probe service (to pick a data-path table).
 */

export interface ApiGroupDef {
  key: string;
  label: string;
  /** Lower-case path prefixes that belong to this group */
  prefixes: string[];
  /** D1 table read by the data-path probe for this group */
  probeTable: string;
  /** True when the group's handlers call the Cloudflare REST API (DNS / Email Routing) */
  usesCloudflareApi: boolean;
}

export const API_GROUPS: ApiGroupDef[] = [
  { key: 'notes', label: 'Notes', prefixes: ['/api/notes'], probeTable: 'notes', usesCloudflareApi: false },
  {
    key: 'mail',
    label: 'Mail Routing',
    prefixes: ['/api/mail', '/api/mail-inbox', '/api/forward-targets'],
    probeTable: 'mail_accounts',
    usesCloudflareApi: true,
  },
  {
    key: 'credentials',
    label: 'Credentials / 2FA',
    prefixes: ['/api/credentials', '/api/passwords', '/api/two-factor', '/api/2fa'],
    probeTable: 'password_credentials',
    usesCloudflareApi: false,
  },
  {
    key: 'auth',
    label: 'Auth / Session',
    prefixes: ['/api/auth'],
    probeTable: 'admin_sessions',
    usesCloudflareApi: false,
  },
  { key: 'backup', label: 'Backup / Sync', prefixes: ['/api/backup'], probeTable: 'note_folders', usesCloudflareApi: false },
  { key: 'domains', label: 'Domains / DNS', prefixes: ['/api/domains'], probeTable: 'custom_domains', usesCloudflareApi: true },
  {
    key: 'dashboard',
    label: 'Dashboard / Telemetry',
    prefixes: ['/api/dashboard', '/api/infra'],
    probeTable: 'system_audit_logs',
    usesCloudflareApi: false,
  },
];

/** Bucket for requests that match no known group (scanners, typos). Only shown when it has traffic. */
export const OTHER_GROUP: ApiGroupDef = {
  key: 'other',
  label: 'Unmatched',
  prefixes: [],
  probeTable: '',
  usesCloudflareApi: false,
};

export const UNMATCHED_ROUTE = '/api/(unmatched)';

/** Infra telemetry endpoints that must not be logged (they would log themselves forever). */
const UNLOGGED_PREFIXES = [
  '/api/infra/graph',
  '/api/infra/stream',
  '/api/infra/recent',
  '/api/infra/node',
  '/api/infra/probe',
  '/api/dashboard/map/geo',
];

export function isUnloggedPath(pathname: string): boolean {
  const lower = pathname.toLowerCase();
  return UNLOGGED_PREFIXES.some((p) => lower.startsWith(p));
}

function matchesPrefix(lowerPath: string, prefix: string): boolean {
  return lowerPath === prefix || lowerPath.startsWith(`${prefix}/`);
}

export function groupKeyOf(pathname: string): string {
  const lower = pathname.toLowerCase();
  // Longest prefix wins (/api/mail-inbox must not be swallowed by /api/mail, both map to mail anyway)
  for (const group of API_GROUPS) {
    if (group.prefixes.some((p) => matchesPrefix(lower, p))) return group.key;
  }
  return OTHER_GROUP.key;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function normalizeSegment(segment: string): string {
  if (!segment) return segment;
  if (/^\d+$/.test(segment)) return ':id';
  if (UUID_RE.test(segment)) return ':id';
  if (segment.includes('@') || segment.includes('.')) return ':param';
  if (/^[a-z]+_[0-9a-f-]{8,}$/i.test(segment)) return ':id';
  if (segment.length >= 16 && /\d/.test(segment)) return ':id';
  return segment;
}

/**
 * Collapses ids out of a path so one logical route == one graph node.
 * Unknown paths collapse into a single bucket so scanners cannot create unbounded nodes.
 */
export function normalizeRoute(pathname: string): string {
  let decoded = pathname;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    // keep raw path
  }
  const lower = decoded.toLowerCase();
  if (groupKeyOf(lower) === OTHER_GROUP.key) return UNMATCHED_ROUTE;
  const normalized = lower
    .split('/')
    .map(normalizeSegment)
    .join('/')
    .replace(/\/+$/, '');
  return (normalized || '/').slice(0, 80);
}

/**
 * SQL CASE expression mapping a `route` column to its group key.
 * Built from the same prefix table so SQL grouping can never drift from the TS grouping.
 */
export function groupCaseSql(column = 'route'): string {
  const whens = API_GROUPS.map((group) => {
    const conds = group.prefixes
      .map((p) => `(${column} = '${p}' OR ${column} LIKE '${p}/%')`)
      .join(' OR ');
    return `WHEN ${conds} THEN '${group.key}'`;
  });
  return `CASE ${whens.join(' ')} ELSE '${OTHER_GROUP.key}' END`;
}

/** SQL boolean (0/1) for "this request looks like a security event". */
export function threatSql(statusCol = 'status', routeCol = 'route'): string {
  return `(${statusCol} IN (403, 429) OR (${statusCol} = 401 AND ${routeCol} LIKE '/api/auth/%'))`;
}

export function isThreatRequest(status: number, route: string): boolean {
  return status === 403 || status === 429 || (status === 401 && route.startsWith('/api/auth/'));
}
