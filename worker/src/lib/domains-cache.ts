import { classifyDnsRecord, computeCategoryCounts, type CategoryCounts } from './dns-classification';
import { computeMailHealth, type MailHealthSummary } from './mail-health';
import type { DnsAuditEntryDto, DnsRecordType, DomainRecordDto } from '../types/domains.types';
import type { Env } from '../types/env.types';

export interface CfDnsRecordRaw {
  id: string;
  zone_id: string;
  zone_name: string;
  name: string;
  type: string;
  content: string;
  priority?: number;
  proxiable?: boolean;
  proxied?: boolean;
  ttl?: number;
  locked?: boolean;
  meta?: {
    auto_added?: boolean;
    managed_by_apps?: boolean;
    managed_by_argo_tunnel?: boolean;
    read_only?: boolean;
    source?: string;
  };
  comment?: string;
  created_on?: string;
  modified_on?: string;
}

export interface CachedZoneRecords {
  zoneKey: string;
  zoneId: string | null;
  records: DomainRecordDto[];
  counts: CategoryCounts;
  fetchedAt: string;
  mailHealth: MailHealthSummary;
}

export function normalizeCfRecord(
  r: CfDnsRecordRaw,
  domainName: string,
  zoneId?: string
): DomainRecordDto {
  let subdomain = '@';
  const lowerName = r.name.toLowerCase();
  if (lowerName === domainName) {
    subdomain = '@';
  } else if (lowerName.endsWith(`.${domainName}`)) {
    subdomain = lowerName.slice(0, lowerName.length - domainName.length - 1);
  } else {
    subdomain = lowerName;
  }

  // Managed/locked status comes strictly from Cloudflare API flags, never name/content heuristics
  const isApiLocked = Boolean(
    r.locked ||
      r.meta?.auto_added ||
      r.meta?.managed_by_apps ||
      r.meta?.managed_by_argo_tunnel ||
      r.meta?.read_only
  );
  const lockReason = isApiLocked ? 'Managed by Cloudflare' : null;

  const category = classifyDnsRecord({
    name: r.name,
    subdomain,
    type: r.type,
    content: r.content,
  });

  return {
    id: r.id,
    domainName,
    zoneId: zoneId || r.zone_id || undefined,
    subdomain,
    name: r.name,
    type: r.type as DnsRecordType,
    content: r.content,
    priority: r.priority,
    ttl: r.ttl ?? 1,
    proxied: Boolean(r.proxied),
    category,
    locked: Boolean(lockReason),
    lockReason,
    comment: r.comment || null,
    cfRecordId: r.id,
    createdAt: r.created_on,
    updatedAt: r.modified_on,
  };
}

export async function readCachedZoneRecords(
  env: Env,
  domainName: string
): Promise<CachedZoneRecords | null> {
  const zoneKey = domainName.toLowerCase();
  try {
    const row = await env.DB.prepare(
      'SELECT zone_key, zone_id, records_json, counts_json, fetched_at FROM domain_records_cache WHERE zone_key = ?'
    )
      .bind(zoneKey)
      .first<{
        zone_key: string;
        zone_id: string | null;
        records_json: string;
        counts_json: string;
        fetched_at: string;
      }>();

    if (!row) return null;

    const rawRecords = JSON.parse(row.records_json) as DomainRecordDto[];
    // Re-classify on read using the canonical rule table so edits to rules apply immediately
    const records = rawRecords.map((rec) => ({
      ...rec,
      category: classifyDnsRecord(rec),
    }));
    const counts = computeCategoryCounts(records);
    const mailHealth = computeMailHealth(zoneKey, records);

    return {
      zoneKey: row.zone_key,
      zoneId: row.zone_id,
      records,
      counts,
      fetchedAt: row.fetched_at,
      mailHealth,
    };
  } catch {
    return null;
  }
}

export async function writeCachedZoneRecords(
  env: Env,
  domainName: string,
  zoneId: string | null,
  records: DomainRecordDto[]
): Promise<CachedZoneRecords> {
  const zoneKey = domainName.toLowerCase();
  const normalized = records.map((rec) => ({
    ...rec,
    category: classifyDnsRecord(rec),
  }));
  const counts = computeCategoryCounts(normalized);
  const fetchedAt = new Date().toISOString();
  const mailHealth = computeMailHealth(zoneKey, normalized);

  try {
    await env.DB.prepare(
      `INSERT INTO domain_records_cache (zone_key, zone_id, records_json, counts_json, fetched_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(zone_key) DO UPDATE SET
         zone_id = excluded.zone_id,
         records_json = excluded.records_json,
         counts_json = excluded.counts_json,
         fetched_at = excluded.fetched_at`
    )
      .bind(
        zoneKey,
        zoneId,
        JSON.stringify(normalized),
        JSON.stringify(counts),
        fetchedAt
      )
      .run();
  } catch {
    // Ignore cache write errors
  }

  return {
    zoneKey,
    zoneId,
    records: normalized,
    counts,
    fetchedAt,
    mailHealth,
  };
}

export async function writeDnsAuditEntry(
  env: Env,
  entry: {
    zoneName: string;
    recordId: string | null;
    recordName: string;
    recordType: string;
    action: 'create' | 'update' | 'delete';
    before: DomainRecordDto | null;
    after: DomainRecordDto | null;
    actor: string;
  }
): Promise<void> {
  try {
    await env.DB.prepare(
      `INSERT INTO domain_dns_audit (id, created_at, zone_name, record_id, record_name, record_type, action, before_json, after_json, actor)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        crypto.randomUUID(),
        new Date().toISOString(),
        entry.zoneName.toLowerCase(),
        entry.recordId,
        entry.recordName,
        entry.recordType,
        entry.action,
        entry.before ? JSON.stringify(entry.before) : null,
        entry.after ? JSON.stringify(entry.after) : null,
        entry.actor || 'admin'
      )
      .run();
  } catch {
    // Never fail mutation if audit insert has an issue
  }
}

export async function readRecentDnsAuditEntries(
  env: Env,
  limit = 10,
  zoneName?: string
): Promise<DnsAuditEntryDto[]> {
  const safeLimit = Math.max(1, Math.min(50, limit));
  try {
    const query = zoneName
      ? env.DB.prepare(
          'SELECT * FROM domain_dns_audit WHERE zone_name = ? ORDER BY created_at DESC LIMIT ?'
        ).bind(zoneName.toLowerCase(), safeLimit)
      : env.DB.prepare(
          'SELECT * FROM domain_dns_audit ORDER BY created_at DESC LIMIT ?'
        ).bind(safeLimit);

    const { results } = await query.all<{
      id: string;
      created_at: string;
      zone_name: string;
      record_id: string | null;
      record_name: string;
      record_type: string;
      action: 'create' | 'update' | 'delete';
      before_json: string | null;
      after_json: string | null;
      actor: string;
    }>();

    return (results || []).map((row) => ({
      id: row.id,
      createdAt: row.created_at,
      zoneName: row.zone_name,
      recordId: row.record_id,
      recordName: row.record_name,
      recordType: row.record_type,
      action: row.action,
      before: row.before_json ? (JSON.parse(row.before_json) as DomainRecordDto) : null,
      after: row.after_json ? (JSON.parse(row.after_json) as DomainRecordDto) : null,
      actor: row.actor,
    }));
  } catch {
    return [];
  }
}
