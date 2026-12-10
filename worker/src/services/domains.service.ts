import { cfFetch } from '../lib/cloudflare-api';
import { classifyDnsRecord, computeCategoryCounts, type CategoryCounts } from '../lib/dns-classification';
import { validateDnsRecord } from '../lib/dns-validation';
import {
  normalizeCfRecord,
  readCachedZoneRecords,
  readRecentDnsAuditEntries,
  writeCachedZoneRecords,
  writeDnsAuditEntry,
  type CfDnsRecordRaw,
} from '../lib/domains-cache';
import { HttpError } from '../lib/http-error';
import { type MailHealthSummary } from '../lib/mail-health';
import type {
  CreateDomainInput,
  CreateRecordInput,
  DnsAuditEntryDto,
  DnsRecordType,
  DomainRecordDto,
  DomainRecordsResponseDto,
  DomainSummaryDto,
  UpdateRecordInput,
} from '../types/domains.types';
import type { Env } from '../types/env.types';
import type {
  CreateSubdomainInput,
  DomainDto,
  SubdomainDto,
} from '../types/mail.types';

interface CfZone {
  id: string;
  name: string;
  status: string;
  name_servers?: string[];
  created_on?: string;
}

interface CfDnsRecord {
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
    source?: string;
  };
  comment?: string;
  created_on?: string;
  modified_on?: string;
}

interface CustomDomainRow {
  id: string;
  zone_id: string | null;
  name: string;
  status: string;
  name_servers: string | null;
  created_at: string;
}

interface DomainDnsRecordRow {
  id: string;
  domain_name: string;
  zone_id: string | null;
  subdomain: string;
  name: string;
  type: string;
  content: string;
  ttl: number;
  proxied: number;
  priority?: number | null;
  comment: string | null;
  cf_record_id: string | null;
  created_at: string;
  updated_at: string;
}

const DOMAIN_NAME_REGEX = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/i;
const SUBDOMAIN_PATTERN = /^[a-z0-9_*](?:[a-z0-9_.*-]{0,253}[a-z0-9_*])?$/i;

function cleanDomainName(raw: string): string {
  let cleaned = raw.trim().toLowerCase();
  cleaned = cleaned.replace(/^https?:\/\//, '');
  cleaned = cleaned.split('/')[0];
  cleaned = cleaned.split(':')[0];
  return cleaned;
}

export const domainsService = {
  /** Ensure D1 custom_domains and domain_dns_records tables exist */
  async ensureTables(env: Env): Promise<void> {
    try {
      await env.DB.prepare(`
        CREATE TABLE IF NOT EXISTS custom_domains (
          id TEXT PRIMARY KEY,
          zone_id TEXT,
          name TEXT NOT NULL UNIQUE,
          status TEXT DEFAULT 'active',
          name_servers TEXT,
          created_at TEXT DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
        )
      `).run();
      await env.DB.prepare(`
        CREATE TABLE IF NOT EXISTS domain_dns_records (
          id TEXT PRIMARY KEY,
          domain_name TEXT NOT NULL,
          zone_id TEXT,
          subdomain TEXT NOT NULL,
          name TEXT NOT NULL,
          type TEXT NOT NULL,
          content TEXT NOT NULL,
          ttl INTEGER DEFAULT 1,
          proxied INTEGER DEFAULT 1,
          comment TEXT,
          cf_record_id TEXT,
          created_at TEXT DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
          updated_at TEXT DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
        )
      `).run();
      await env.DB.prepare(`
        CREATE TABLE IF NOT EXISTS domain_records_cache (
          zone_key TEXT PRIMARY KEY,
          zone_id TEXT,
          records_json TEXT NOT NULL,
          counts_json TEXT NOT NULL,
          fetched_at TEXT NOT NULL
        )
      `).run();
      await env.DB.prepare(`
        CREATE TABLE IF NOT EXISTS domain_dns_audit (
          id TEXT PRIMARY KEY,
          created_at TEXT NOT NULL,
          zone_name TEXT NOT NULL,
          record_id TEXT,
          record_name TEXT NOT NULL,
          record_type TEXT NOT NULL,
          action TEXT NOT NULL,
          before_json TEXT,
          after_json TEXT,
          actor TEXT NOT NULL
        )
      `).run();
    } catch {
      // Ignore if database execution errors
    }
  },

  /** Lists root zones in Cloudflare */
  async listZones(env: Env): Promise<DomainDto[]> {
    try {
      const zones = await cfFetch<CfZone[]>(
        env,
        `/zones?account.id=${env.CF_ACCOUNT_ID}&per_page=50&status=active`
      );
      return zones.map((z) => ({ id: z.id, name: z.name.toLowerCase(), status: z.status }));
    } catch {
      return [];
    }
  },

  /** Lists rich summary of all domains (Cloudflare zones + OneVault custom domains) */
  async listSummary(env: Env): Promise<DomainSummaryDto[]> {
    await this.ensureTables(env);

    let cfZones: CfZone[] = [];
    try {
      cfZones = await cfFetch<CfZone[]>(
        env,
        `/zones?account.id=${env.CF_ACCOUNT_ID}&per_page=50`
      );
    } catch {
      cfZones = [];
    }

    let customRows: CustomDomainRow[] = [];
    try {
      const { results } = await env.DB.prepare(
        'SELECT * FROM custom_domains ORDER BY created_at DESC'
      ).all<CustomDomainRow>();
      customRows = results || [];
    } catch {
      customRows = [];
    }

    // Collect all record counts from D1
    const recordCounts = new Map<string, { total: number; subdomains: Set<string> }>();
    try {
      const { results: dnsRows } = await env.DB.prepare(
        'SELECT domain_name, subdomain FROM domain_dns_records'
      ).all<{ domain_name: string; subdomain: string }>();
      for (const row of dnsRows || []) {
        const dName = row.domain_name.toLowerCase();
        if (!recordCounts.has(dName)) {
          recordCounts.set(dName, { total: 0, subdomains: new Set() });
        }
        const item = recordCounts.get(dName)!;
        item.total += 1;
        if (row.subdomain && row.subdomain !== '@') {
          item.subdomains.add(row.subdomain.toLowerCase());
        }
      }
    } catch {
      // Ignore
    }

    // Also include mail_subdomains
    try {
      const { results: mailSubs } = await env.DB.prepare(
        'SELECT root_domain, subdomain FROM mail_subdomains'
      ).all<{ root_domain: string; subdomain: string }>();
      for (const sub of mailSubs || []) {
        const rName = sub.root_domain.toLowerCase();
        if (!recordCounts.has(rName)) {
          recordCounts.set(rName, { total: 0, subdomains: new Set() });
        }
        const item = recordCounts.get(rName)!;
        item.subdomains.add(sub.subdomain.toLowerCase());
      }
    } catch {
      // Ignore
    }

    // Collect cached counts & fetchedAt from domain_records_cache
    const cachedSummaryMap = new Map<
      string,
      { counts: CategoryCounts; fetchedAt: string; subdomains: number }
    >();
    try {
      const { results: cacheRows } = await env.DB.prepare(
        'SELECT zone_key, records_json, fetched_at FROM domain_records_cache'
      ).all<{ zone_key: string; records_json: string; fetched_at: string }>();
      for (const row of cacheRows || []) {
        try {
          const recs = JSON.parse(row.records_json) as DomainRecordDto[];
          const counts = computeCategoryCounts(recs);
          const subs = new Set<string>();
          for (const r of recs) {
            if (r.subdomain && r.subdomain !== '@') {
              subs.add(r.subdomain.toLowerCase());
            }
          }
          cachedSummaryMap.set(row.zone_key.toLowerCase(), {
            counts,
            fetchedAt: row.fetched_at,
            subdomains: subs.size,
          });
        } catch {
          // Ignore malformed cache row
        }
      }
    } catch {
      // Ignore
    }

    const domainMap = new Map<string, DomainSummaryDto>();

    // 1. Add Cloudflare Zones
    for (const z of cfZones) {
      const name = z.name.toLowerCase();
      const stats = recordCounts.get(name);
      const cached = cachedSummaryMap.get(name);
      domainMap.set(name, {
        id: z.id,
        name,
        status: z.status || 'active',
        nameServers: z.name_servers && z.name_servers.length > 0
          ? z.name_servers
          : ['felicity.ns.cloudflare.com', 'noor.ns.cloudflare.com'],
        recordCount: cached ? cached.counts.total : (stats?.total ?? 0),
        subdomainCount: cached ? cached.subdomains : (stats?.subdomains.size ?? 0),
        counts: cached?.counts,
        fetchedAt: cached?.fetchedAt ?? null,
        source: 'cloudflare',
        createdAt: z.created_on,
      });
    }

    // 2. Add or merge Custom Domains in D1
    for (const row of customRows) {
      const name = row.name.toLowerCase();
      const stats = recordCounts.get(name);
      const cached = cachedSummaryMap.get(name);
      const existing = domainMap.get(name);

      let ns: string[] = ['ns1.cloudflare.com', 'ns2.cloudflare.com'];
      if (row.name_servers) {
        try {
          ns = JSON.parse(row.name_servers);
        } catch {
          ns = row.name_servers.split(',').map((s) => s.trim()).filter(Boolean);
        }
      }

      if (existing) {
        if (!cached) {
          existing.recordCount = Math.max(existing.recordCount, stats?.total ?? 0);
          existing.subdomainCount = Math.max(existing.subdomainCount, stats?.subdomains.size ?? 0);
        }
      } else {
        domainMap.set(name, {
          id: row.id,
          name,
          status: row.status || 'active',
          nameServers: ns,
          recordCount: cached ? cached.counts.total : (stats?.total ?? 0),
          subdomainCount: cached ? cached.subdomains : (stats?.subdomains.size ?? 0),
          counts: cached?.counts,
          fetchedAt: cached?.fetchedAt ?? null,
          source: 'local',
          createdAt: row.created_at,
        });
      }
    }

    return Array.from(domainMap.values()).sort((a, b) => a.name.localeCompare(b.name));
  },

  /** Registers a new domain for web hosting / DNS */
  async createDomain(env: Env, input: CreateDomainInput): Promise<DomainSummaryDto> {
    await this.ensureTables(env);
    const domainName = cleanDomainName(input.name);

    if (!domainName || !DOMAIN_NAME_REGEX.test(domainName)) {
      throw new HttpError(
        400,
        `"${input.name}" is not a valid domain name (e.g. example.com or app.mybrand.io).`
      );
    }

    // Check if domain already exists in D1 or CF
    const existingList = await this.listSummary(env);
    if (existingList.some((d) => d.name === domainName)) {
      throw new HttpError(409, `Domain "${domainName}" is already registered in OneVault.`);
    }

    let cfZoneId: string | null = null;
    let nameServers: string[] = ['ns1.cloudflare.com', 'ns2.cloudflare.com'];
    let status = 'active';

    // Attempt to register zone in Cloudflare
    try {
      const created = await cfFetch<CfZone>(env, '/zones', {
        method: 'POST',
        body: JSON.stringify({
          account: { id: env.CF_ACCOUNT_ID },
          name: domainName,
          type: 'full',
          jump_start: true,
        }),
      });
      if (created?.id) {
        cfZoneId = created.id;
        if (created.name_servers && created.name_servers.length > 0) {
          nameServers = created.name_servers;
        }
        status = created.status || 'pending';
      }
    } catch {
      // If Cloudflare fails (e.g. permission or plan constraint), fallback to local management seamlessly
    }

    const domainId = cfZoneId || crypto.randomUUID();
    const now = new Date().toISOString();

    await env.DB.prepare(
      `INSERT INTO custom_domains (id, zone_id, name, status, name_servers, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
      .bind(
        domainId,
        cfZoneId,
        domainName,
        status,
        JSON.stringify(nameServers),
        now
      )
      .run();

    // Automatically seed starter website records:
    // 1. Apex (@) A record -> 192.0.2.1 (example web IP)
    // 2. www CNAME record -> domainName
    const apexId = crypto.randomUUID();
    const wwwId = crypto.randomUUID();

    try {
      await env.DB.prepare(
        `INSERT INTO domain_dns_records (id, domain_name, zone_id, subdomain, name, type, content, ttl, proxied, comment, created_at, updated_at)
         VALUES (?, ?, ?, '@', ?, 'A', '192.0.2.1', 1, 1, 'Primary web server apex', ?, ?)`
      )
        .bind(apexId, domainName, cfZoneId, domainName, now, now)
        .run();

      await env.DB.prepare(
        `INSERT INTO domain_dns_records (id, domain_name, zone_id, subdomain, name, type, content, ttl, proxied, comment, created_at, updated_at)
         VALUES (?, ?, ?, 'www', ?, 'CNAME', ?, 1, 1, 'Standard www subdomain redirect', ?, ?)`
      )
        .bind(wwwId, domainName, cfZoneId, `www.${domainName}`, domainName, now, now)
        .run();
    } catch {
      // Ignore seeding errors
    }

    return {
      id: domainId,
      name: domainName,
      status,
      nameServers,
      recordCount: 2,
      subdomainCount: 1,
      source: cfZoneId ? 'cloudflare' : 'local',
      createdAt: now,
    };
  },

  /** Removes a domain and its DNS records */
  async deleteDomain(env: Env, domainIdentifier: string): Promise<{ ok: boolean }> {
    await this.ensureTables(env);
    const normalized = cleanDomainName(domainIdentifier);

    // Find zone
    let zoneId: string | null = null;
    try {
      const row = await env.DB.prepare(
        'SELECT id, zone_id FROM custom_domains WHERE name = ? OR id = ?'
      )
        .bind(normalized, domainIdentifier)
        .first<{ id: string; zone_id: string | null }>();
      if (row) {
        zoneId = row.zone_id;
      }
    } catch {
      // Ignore
    }

    // Try CF zone lookup if not in D1
    if (!zoneId) {
      const zones = await this.listZones(env);
      const match = zones.find((z) => z.name === normalized || z.id === domainIdentifier);
      if (match) zoneId = match.id;
    }

    // Try Cloudflare delete if allowed
    if (zoneId) {
      await cfFetch(env, `/zones/${zoneId}`, { method: 'DELETE' }).catch(() => undefined);
    }

    // Delete records from D1
    await env.DB.prepare('DELETE FROM custom_domains WHERE name = ? OR id = ?')
      .bind(normalized, domainIdentifier)
      .run()
      .catch(() => undefined);

    await env.DB.prepare('DELETE FROM domain_dns_records WHERE domain_name = ?')
      .bind(normalized)
      .run()
      .catch(() => undefined);

    return { ok: true };
  },

  /** Resolves Cloudflare zoneId for a domain name */
  async resolveZoneId(env: Env, domainName: string): Promise<string | null> {
    const zones = await this.listZones(env);
    const cfZone = zones.find((z) => z.name === domainName);
    if (cfZone) {
      return cfZone.id;
    }
    try {
      const row = await env.DB.prepare(
        'SELECT zone_id FROM custom_domains WHERE name = ?'
      )
        .bind(domainName)
        .first<{ zone_id: string | null }>();
      return row?.zone_id || null;
    } catch {
      return null;
    }
  },

  /** Fetches fresh DNS records from Cloudflare (or D1 fallback) and updates D1 cache */
  async refreshRecordsFromSource(
    env: Env,
    domainNameInput: string
  ): Promise<DomainRecordsResponseDto> {
    await this.ensureTables(env);
    const domainName = cleanDomainName(domainNameInput);
    const zoneId = await this.resolveZoneId(env, domainName);

    let records: DomainRecordDto[] | null = null;

    if (zoneId) {
      try {
        const cfRecords = await cfFetch<CfDnsRecordRaw[]>(
          env,
          `/zones/${zoneId}/dns_records?per_page=500`
        );
        if (Array.isArray(cfRecords)) {
          records = cfRecords.map((r) => normalizeCfRecord(r, domainName, zoneId));
        }
      } catch {
        // Fallback to D1 below
      }
    }

    if (!records) {
      const { results } = await env.DB.prepare(
        'SELECT * FROM domain_dns_records WHERE domain_name = ? ORDER BY type ASC, subdomain ASC'
      )
        .bind(domainName)
        .all<DomainDnsRecordRow>();

      if (results && results.length > 0) {
        records = results.map((r) => ({
          id: r.id,
          domainName: r.domain_name,
          zoneId: r.zone_id || undefined,
          subdomain: r.subdomain,
          name: r.name,
          type: r.type as DnsRecordType,
          content: r.content,
          priority: r.priority ?? undefined,
          ttl: r.ttl,
          proxied: Boolean(r.proxied),
          category: classifyDnsRecord({
            name: r.name,
            subdomain: r.subdomain,
            type: r.type,
            content: r.content,
          }),
          locked: false,
          lockReason: null,
          comment: r.comment,
          cfRecordId: r.cf_record_id,
          createdAt: r.created_at,
          updatedAt: r.updated_at,
        }));
      } else {
        records = [];
      }
    }

    const cached = await writeCachedZoneRecords(env, domainName, zoneId, records);
    return {
      records: cached.records,
      counts: cached.counts,
      fetchedAt: cached.fetchedAt,
      mailHealth: cached.mailHealth,
      stale: false,
    };
  },

  /** Returns cached records immediately if present (stale-while-revalidate), or fetches fresh */
  async listRecordsResponse(
    env: Env,
    domainNameInput: string,
    forceRefresh = false
  ): Promise<DomainRecordsResponseDto> {
    await this.ensureTables(env);
    const domainName = cleanDomainName(domainNameInput);

    if (!forceRefresh) {
      const cached = await readCachedZoneRecords(env, domainName);
      if (cached) {
        return {
          records: cached.records,
          counts: cached.counts,
          fetchedAt: cached.fetchedAt,
          mailHealth: cached.mailHealth,
          stale: true,
        };
      }
    }

    return this.refreshRecordsFromSource(env, domainName);
  },

  /** Lists all DNS records & subdomains for a domain */
  async listRecords(env: Env, domainNameInput: string): Promise<DomainRecordDto[]> {
    const res = await this.listRecordsResponse(env, domainNameInput, false);
    return res.records;
  },

  /** Computes mail health for a zone from cached records */
  async getMailHealth(
    env: Env,
    domainNameInput: string
  ): Promise<MailHealthSummary> {
    const res = await this.listRecordsResponse(env, domainNameInput, false);
    return res.mailHealth;
  },

  /** Lists recent DNS changes from the audit table */
  async listRecentChanges(
    env: Env,
    limit = 10,
    zoneName?: string
  ): Promise<DnsAuditEntryDto[]> {
    await this.ensureTables(env);
    return readRecentDnsAuditEntries(env, limit, zoneName);
  },

  /** Public DNS lookup via Cloudflare DoH to verify propagation */
  async verifyDnsPropagation(
    _env: Env,
    name: string,
    type: string,
    expectedContent?: string
  ): Promise<{ live: boolean; answers: string[] }> {
    try {
      const url = `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(
        name
      )}&type=${encodeURIComponent(type.toUpperCase())}`;
      const res = await fetch(url, {
        headers: { Accept: 'application/dns-json' },
      });
      if (!res.ok) return { live: false, answers: [] };
      const data = (await res.json().catch(() => null)) as {
        Answer?: Array<{ data: string }>;
      } | null;
      const answers = (data?.Answer || []).map((a) =>
        a.data.replace(/^"|"$/g, '').replace(/\.$/, '').trim()
      );
      if (!expectedContent) {
        return { live: answers.length > 0, answers };
      }
      const normExpected = expectedContent.replace(/^"|"$/g, '').replace(/\.$/, '').trim().toLowerCase();
      const matched = answers.some((ans) => ans.toLowerCase().includes(normExpected));
      return { live: matched, answers };
    } catch {
      return { live: false, answers: [] };
    }
  },

  /** Creates a new subdomain or DNS record */
  async createRecord(
    env: Env,
    domainNameInput: string,
    input: CreateRecordInput,
    actor = 'admin'
  ): Promise<DomainRecordDto> {
    await this.ensureTables(env);
    const domainName = cleanDomainName(domainNameInput);
    const currentRes = await this.listRecordsResponse(env, domainName, false);

    const recordType = (input.type || 'A').toUpperCase() as DnsRecordType;
    const proxied = ['A', 'AAAA', 'CNAME'].includes(recordType)
      ? input.proxied !== undefined
        ? Boolean(input.proxied)
        : true
      : false;
    const ttl = proxied ? 1 : (input.ttl ?? 1);
    const priority = ['MX', 'SRV', 'URI'].includes(recordType)
      ? Number(input.priority ?? 10)
      : undefined;

    const validation = validateDnsRecord(
      {
        domainName,
        subdomain: input.subdomain || '@',
        type: recordType,
        content: input.content || '',
        priority,
        ttl,
        proxied,
        comment: input.comment,
      },
      currentRes.records
    );

    if (!validation.valid) {
      const firstErr = Object.values(validation.fieldErrors)[0] || 'Invalid DNS record.';
      throw new HttpError(400, firstErr, {
        code: 'VALIDATION_ERROR',
        details: JSON.stringify(validation.fieldErrors),
      });
    }

    const subdomain = validation.normalizedSubdomain;
    const fullName = validation.fullName;
    const content = input.content.trim();
    const comment = validation.sanitizedComment;

    const zoneId = await this.resolveZoneId(env, domainName);

    let createdDto: DomainRecordDto;
    const now = new Date().toISOString();

    if (zoneId) {
      const cfRecord = await cfFetch<CfDnsRecordRaw>(
        env,
        `/zones/${zoneId}/dns_records`,
        {
          method: 'POST',
          body: JSON.stringify({
            type: recordType,
            name: fullName,
            content,
            priority,
            ttl,
            proxied,
            comment: comment || undefined,
          }),
        }
      );
      createdDto = normalizeCfRecord(cfRecord, domainName, zoneId);
    } else {
      const newId = crypto.randomUUID();
      createdDto = {
        id: newId,
        domainName,
        zoneId: undefined,
        subdomain,
        name: fullName,
        type: recordType,
        content,
        priority,
        ttl,
        proxied,
        category: classifyDnsRecord({
          name: fullName,
          subdomain,
          type: recordType,
          content,
        }),
        locked: false,
        lockReason: null,
        comment,
        cfRecordId: null,
        createdAt: now,
        updatedAt: now,
      };
    }

    await env.DB.prepare(
      `INSERT INTO domain_dns_records (id, domain_name, zone_id, subdomain, name, type, content, ttl, proxied, comment, cf_record_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        createdDto.id,
        domainName,
        zoneId,
        subdomain,
        fullName,
        recordType,
        content,
        ttl,
        proxied ? 1 : 0,
        comment,
        createdDto.cfRecordId || null,
        createdDto.createdAt || now,
        createdDto.updatedAt || now
      )
      .run()
      .catch(() => undefined);

    // Update D1 cache immediately & log audit entry
    await writeCachedZoneRecords(env, domainName, zoneId, [
      ...currentRes.records,
      createdDto,
    ]);
    await writeDnsAuditEntry(env, {
      zoneName: domainName,
      recordId: createdDto.id,
      recordName: createdDto.name,
      recordType: createdDto.type,
      action: 'create',
      before: null,
      after: createdDto,
      actor,
    });

    return createdDto;
  },

  /** Updates an existing DNS record / subdomain */
  async updateRecord(
    env: Env,
    domainNameInput: string,
    recordId: string,
    input: UpdateRecordInput,
    actor = 'admin'
  ): Promise<DomainRecordDto> {
    await this.ensureTables(env);
    const domainName = cleanDomainName(domainNameInput);
    const currentRes = await this.listRecordsResponse(env, domainName, false);
    const cachedExisting = currentRes.records.find(
      (r) => r.id === recordId || r.cfRecordId === recordId
    );

    if (cachedExisting?.locked) {
      throw new HttpError(403, cachedExisting.lockReason || 'Managed by Cloudflare. Read only.');
    }

    const existing = await env.DB.prepare(
      'SELECT * FROM domain_dns_records WHERE (id = ? OR cf_record_id = ?) AND domain_name = ?'
    )
      .bind(recordId, recordId, domainName)
      .first<DomainDnsRecordRow>();

    const recordType = (
      input.type || cachedExisting?.type || existing?.type || 'A'
    ).toUpperCase() as DnsRecordType;
    const rawSubdomain =
      input.subdomain !== undefined
        ? input.subdomain
        : cachedExisting?.subdomain || existing?.subdomain || '@';
    const content =
      input.content !== undefined
        ? input.content.trim()
        : cachedExisting?.content || existing?.content || '';
    const proxied = ['A', 'AAAA', 'CNAME'].includes(recordType)
      ? input.proxied !== undefined
        ? Boolean(input.proxied)
        : cachedExisting?.proxied ?? Boolean(existing?.proxied ?? 1)
      : false;
    const ttl = proxied
      ? 1
      : input.ttl !== undefined
        ? input.ttl
        : cachedExisting?.ttl ?? existing?.ttl ?? 1;
    const priority = ['MX', 'SRV', 'URI'].includes(recordType)
      ? input.priority !== undefined
        ? Number(input.priority)
        : cachedExisting?.priority ?? existing?.priority ?? 10
      : undefined;
    const commentInput =
      input.comment !== undefined
        ? input.comment
        : cachedExisting?.comment ?? existing?.comment ?? null;

    const validation = validateDnsRecord(
      {
        domainName,
        subdomain: rawSubdomain,
        type: recordType,
        content,
        priority,
        ttl,
        proxied,
        comment: commentInput,
        recordId,
      },
      currentRes.records
    );

    if (!validation.valid) {
      const firstErr = Object.values(validation.fieldErrors)[0] || 'Invalid DNS record.';
      throw new HttpError(400, firstErr, {
        code: 'VALIDATION_ERROR',
        details: JSON.stringify(validation.fieldErrors),
      });
    }

    const subdomain = validation.normalizedSubdomain;
    const fullName = validation.fullName;
    const comment = validation.sanitizedComment;
    const now = new Date().toISOString();

    const zoneId =
      cachedExisting?.zoneId || existing?.zone_id || (await this.resolveZoneId(env, domainName));
    const cfRecordId = cachedExisting?.cfRecordId || existing?.cf_record_id || recordId;

    let updatedDto: DomainRecordDto;
    if (zoneId && cfRecordId) {
      const cfRecord = await cfFetch<CfDnsRecordRaw>(
        env,
        `/zones/${zoneId}/dns_records/${cfRecordId}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            type: recordType,
            name: fullName,
            content,
            priority,
            ttl,
            proxied,
            comment: comment || undefined,
          }),
        }
      );
      updatedDto = normalizeCfRecord(cfRecord, domainName, zoneId);
    } else {
      updatedDto = {
        id: recordId,
        domainName,
        zoneId: zoneId || undefined,
        subdomain,
        name: fullName,
        type: recordType,
        content,
        priority,
        ttl,
        proxied,
        category: classifyDnsRecord({
          name: fullName,
          subdomain,
          type: recordType,
          content,
        }),
        locked: false,
        lockReason: null,
        comment,
        cfRecordId,
        createdAt: cachedExisting?.createdAt || existing?.created_at || now,
        updatedAt: now,
      };
    }

    await env.DB.prepare(
      `UPDATE domain_dns_records
       SET subdomain = ?, name = ?, type = ?, content = ?, ttl = ?, proxied = ?, comment = ?, updated_at = ?
       WHERE id = ? OR cf_record_id = ?`
    )
      .bind(
        subdomain,
        fullName,
        recordType,
        content,
        ttl,
        proxied ? 1 : 0,
        comment,
        now,
        recordId,
        cfRecordId
      )
      .run()
      .catch(() => undefined);

    const nextList = currentRes.records.some((r) => r.id === recordId || r.cfRecordId === recordId)
      ? currentRes.records.map((r) =>
          r.id === recordId || r.cfRecordId === recordId ? updatedDto : r
        )
      : [...currentRes.records, updatedDto];
    await writeCachedZoneRecords(env, domainName, zoneId, nextList);

    await writeDnsAuditEntry(env, {
      zoneName: domainName,
      recordId: updatedDto.id,
      recordName: updatedDto.name,
      recordType: updatedDto.type,
      action: 'update',
      before: cachedExisting ?? null,
      after: updatedDto,
      actor,
    });

    return updatedDto;
  },

  /** Deletes a DNS record / subdomain */
  async deleteRecord(
    env: Env,
    domainNameInput: string,
    recordId: string,
    actor = 'admin'
  ): Promise<{ ok: boolean }> {
    await this.ensureTables(env);
    const domainName = cleanDomainName(domainNameInput);
    const currentRes = await this.listRecordsResponse(env, domainName, false);
    const cachedExisting = currentRes.records.find(
      (r) => r.id === recordId || r.cfRecordId === recordId
    );

    if (cachedExisting?.locked) {
      throw new HttpError(403, cachedExisting.lockReason || 'Managed by Cloudflare. Read only.');
    }

    const existing = await env.DB.prepare(
      'SELECT zone_id, cf_record_id FROM domain_dns_records WHERE (id = ? OR cf_record_id = ?) AND domain_name = ?'
    )
      .bind(recordId, recordId, domainName)
      .first<{ zone_id: string | null; cf_record_id: string | null }>();

    const zoneId =
      cachedExisting?.zoneId || existing?.zone_id || (await this.resolveZoneId(env, domainName));
    const cfRecordId = cachedExisting?.cfRecordId || existing?.cf_record_id || recordId;

    if (zoneId && cfRecordId) {
      try {
        await cfFetch(
          env,
          `/zones/${zoneId}/dns_records/${cfRecordId}`,
          { method: 'DELETE' }
        );
      } catch (err) {
        if (!(err instanceof HttpError && err.status === 404)) {
          throw err;
        }
      }
    }

    await env.DB.prepare(
      'DELETE FROM domain_dns_records WHERE (id = ? OR cf_record_id = ?) AND domain_name = ?'
    )
      .bind(recordId, cfRecordId, domainName)
      .run()
      .catch(() => undefined);

    const nextList = currentRes.records.filter(
      (r) => r.id !== recordId && r.cfRecordId !== recordId
    );
    await writeCachedZoneRecords(env, domainName, zoneId, nextList);

    if (cachedExisting) {
      await writeDnsAuditEntry(env, {
        zoneName: domainName,
        recordId: cachedExisting.id,
        recordName: cachedExisting.name,
        recordType: cachedExisting.type,
        action: 'delete',
        before: cachedExisting,
        after: null,
        actor,
      });
    }

    return { ok: true };
  },

  /**
   * LEGACY COMPATIBILITY FOR MAIL VIEW:
   * Lists root domains plus any Email Routing subdomains
   */
  async list(env: Env): Promise<DomainDto[]> {
    const zones = await this.listZones(env);
    if (!zones.length) return [];

    const subdomainsByZone = new Map<string, Set<string>>();
    for (const z of zones) {
      subdomainsByZone.set(z.id, new Set<string>());
    }

    try {
      const { results: subRows } = await env.DB.prepare(
        'SELECT full_domain, zone_id FROM mail_subdomains'
      ).all<{ full_domain: string; zone_id: string }>();
      for (const row of subRows || []) {
        const domain = row.full_domain.trim().toLowerCase();
        const zone = zones.find((z) => z.id === row.zone_id);
        if (zone && domain !== zone.name && domain.endsWith(`.${zone.name}`)) {
          subdomainsByZone.get(zone.id)?.add(domain);
        }
      }
    } catch {
      // Ignore
    }

    try {
      const { results: accRows } = await env.DB.prepare(
        'SELECT DISTINCT domain, zone_id FROM mail_accounts'
      ).all<{ domain: string; zone_id?: string }>();
      for (const row of accRows || []) {
        const domain = (row.domain || '').trim().toLowerCase();
        const zone = zones.find(
          (z) => (row.zone_id && z.id === row.zone_id) || (domain !== z.name && domain.endsWith(`.${z.name}`))
        );
        if (zone && domain !== zone.name && domain.endsWith(`.${zone.name}`)) {
          subdomainsByZone.get(zone.id)?.add(domain);
        }
      }
    } catch {
      // Ignore
    }

    const output: DomainDto[] = [];
    for (const zone of zones) {
      output.push(zone);
      const subs = Array.from(subdomainsByZone.get(zone.id) ?? []).sort();
      for (const sub of subs) {
        output.push({
          id: zone.id,
          name: sub,
          status: zone.status,
        });
      }
    }
    return output;
  },

  async findByName(env: Env, name: string): Promise<DomainDto | undefined> {
    const normalized = name.trim().toLowerCase();
    const zones = await this.listZones(env);
    const zone = zones.find(
      (d) => d.name === normalized || normalized.endsWith(`.${d.name}`)
    );
    return zone ? { id: zone.id, name: normalized, status: zone.status } : undefined;
  },

  async createSubdomain(
    env: Env,
    input: CreateSubdomainInput
  ): Promise<SubdomainDto> {
    const rootDomainInput = input.rootDomain.trim().toLowerCase();
    const subPart = input.subdomain.trim().toLowerCase();

    if (!SUBDOMAIN_PATTERN.test(subPart)) {
      throw new HttpError(
        400,
        'Subdomain may only contain lowercase letters, numbers, and hyphens.'
      );
    }

    const zones = await this.listZones(env);
    const zone = zones.find(
      (z) => z.name === rootDomainInput || rootDomainInput.endsWith(`.${z.name}`)
    );
    if (!zone) {
      throw new HttpError(400, `Root domain "${rootDomainInput}" was not found.`);
    }

    const fullDomain = `${subPart}.${zone.name}`;

    const existing = await env.DB.prepare(
      'SELECT id FROM mail_subdomains WHERE full_domain = ?'
    )
      .bind(fullDomain)
      .first<{ id: string }>();

    if (existing) {
      throw new HttpError(409, `Subdomain "${fullDomain}" is already registered.`);
    }

    const newId = crypto.randomUUID();
    const createdAt = new Date().toISOString();

    // Provision Cloudflare Email Routing MX & SPF DNS records on the zone (gracefully ignore duplicates/offline)
    const emailRoutingDnsRecords: Array<{
      type: 'MX' | 'TXT';
      name: string;
      content: string;
      priority?: number;
    }> = [
      { type: 'MX', name: fullDomain, content: 'route1.mx.cloudflare.net', priority: 49 },
      { type: 'MX', name: fullDomain, content: 'route2.mx.cloudflare.net', priority: 63 },
      { type: 'MX', name: fullDomain, content: 'route3.mx.cloudflare.net', priority: 20 },
      {
        type: 'TXT',
        name: fullDomain,
        content: 'v=spf1 include:_spf.mx.cloudflare.net ~all',
      },
    ];

    await Promise.all(
      emailRoutingDnsRecords.map((rec) =>
        cfFetch<CfDnsRecord>(env, `/zones/${zone.id}/dns_records`, {
          method: 'POST',
          body: JSON.stringify({
            type: rec.type,
            name: rec.name,
            content: rec.content,
            priority: rec.priority,
            ttl: 1,
            proxied: false,
            comment: 'OneVault Email Routing subdomain record',
          }),
        }).catch(() => undefined)
      )
    );

    await env.DB.prepare(
      `INSERT INTO mail_subdomains (id, zone_id, root_domain, subdomain, full_domain, dns_status, created_at)
       VALUES (?, ?, ?, ?, ?, 'ready', ?)`
    )
      .bind(newId, zone.id, zone.name, subPart, fullDomain, createdAt)
      .run();

    return {
      id: newId,
      zoneId: zone.id,
      rootDomain: zone.name,
      subdomain: subPart,
      fullDomain,
      dnsStatus: 'ready',
      createdAt,
    };
  },

  async deleteSubdomain(
    env: Env,
    fullDomain: string
  ): Promise<{ deletedAccountsCount: number; deletedDnsRecordsCount: number }> {
    const normalized = fullDomain.trim().toLowerCase();
    let deletedAccountsCount = 0;
    let deletedDnsRecordsCount = 0;

    // 1. Delete associated mail_accounts & their Cloudflare Email Routing rules
    const { results: accounts } = await env.DB.prepare(
      'SELECT id, zone_id, routing_rule_id FROM mail_accounts WHERE LOWER(domain) = ?'
    )
      .bind(normalized)
      .all<{ id: string; zone_id: string; routing_rule_id: string | null }>();

    for (const acc of accounts || []) {
      if (acc.routing_rule_id && acc.zone_id) {
        await cfFetch(
          env,
          `/zones/${acc.zone_id}/email/routing/rules/${acc.routing_rule_id}`,
          { method: 'DELETE' }
        ).catch(() => undefined);
      }
      await env.DB.prepare('DELETE FROM mail_accounts WHERE id = ?')
        .bind(acc.id)
        .run()
        .catch(() => undefined);
      deletedAccountsCount += 1;
    }

    // 2. Delete associated Cloudflare Email Routing MX/SPF DNS records for this subdomain
    const zoneId = await this.resolveZoneId(env, normalized);
    if (zoneId) {
      try {
        const cfRecords = await cfFetch<CfDnsRecord[]>(
          env,
          `/zones/${zoneId}/dns_records?name=${encodeURIComponent(normalized)}&per_page=100`
        );
        for (const rec of cfRecords || []) {
          const recName = rec.name.toLowerCase();
          const recContent = rec.content.toLowerCase();
          const isEmailRoutingRecord =
            recName === normalized &&
            ((rec.type === 'MX' && recContent.includes('.mx.cloudflare.net')) ||
              (rec.type === 'TXT' && recContent.includes('_spf.mx.cloudflare.net')));
          if (isEmailRoutingRecord) {
            await cfFetch(env, `/zones/${zoneId}/dns_records/${rec.id}`, {
              method: 'DELETE',
            })
              .then(() => {
                deletedDnsRecordsCount += 1;
              })
              .catch(() => undefined);
          }
        }
      } catch {
        // Ignore Cloudflare DNS cleanup errors if offline/unavailable
      }
    }

    // 3. Remove subdomain registration from D1
    await env.DB.prepare('DELETE FROM mail_subdomains WHERE LOWER(full_domain) = ?')
      .bind(normalized)
      .run()
      .catch(() => undefined);

    return { deletedAccountsCount, deletedDnsRecordsCount };
  },
};
