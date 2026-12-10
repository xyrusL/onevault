import { apiRequest } from '../../../shared/services/api-client.service';
import { classifyDnsRecord } from '../config/dns-classification.config';
import type {
  CreateDomainPayload,
  CreateRecordPayload,
  DnsAuditEntry,
  DomainItem,
  DomainRecordItem,
  DomainRecordsResponse,
  UpdateRecordPayload,
} from '../types/domains.types';

const CACHE_KEY = 'onevault.domains.cache.v2';

interface DomainsCache {
  domains: DomainItem[];
  recordsByDomain: Record<string, DomainRecordItem[]>;
  fetchedAtByDomain: Record<string, string>;
}

let memoryCache: DomainsCache = (() => {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DomainsCache>;
      return {
        domains: parsed.domains || [],
        recordsByDomain: parsed.recordsByDomain || {},
        fetchedAtByDomain: parsed.fetchedAtByDomain || {},
      };
    }
  } catch {
    // Ignore parse errors
  }
  return { domains: [], recordsByDomain: {}, fetchedAtByDomain: {} };
})();

function persistCache() {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(memoryCache));
  } catch {
    // Ignore quota issues
  }
}

function normalizeClientRecords(records: DomainRecordItem[]): DomainRecordItem[] {
  return records.map((r) => ({
    ...r,
    locked: Boolean(r.locked),
    lockReason: r.lockReason ?? null,
    category: classifyDnsRecord(r),
  }));
}

export const domainsService = {
  getCachedDomains(): DomainItem[] {
    return memoryCache.domains || [];
  },

  getCachedRecords(domainName: string): DomainRecordItem[] | null {
    const recs = memoryCache.recordsByDomain?.[domainName.toLowerCase()];
    return recs ? normalizeClientRecords(recs) : null;
  },

  getCachedFetchedAt(domainName: string): string | null {
    return memoryCache.fetchedAtByDomain?.[domainName.toLowerCase()] || null;
  },

  getLatestFetchedAt(): string | null {
    const times = Object.values(memoryCache.fetchedAtByDomain || {}).filter(Boolean);
    if (times.length === 0) return null;
    const sorted = times.sort();
    return sorted[sorted.length - 1] || null;
  },

  async listDomains(): Promise<DomainItem[]> {
    const domains = await apiRequest<DomainItem[]>('/domains');
    memoryCache.domains = domains;
    persistCache();
    return domains;
  },

  async createDomain(payload: CreateDomainPayload): Promise<DomainItem> {
    const created = await apiRequest<DomainItem>('/domains', {
      method: 'POST',
      body: payload,
    });
    memoryCache.domains = [
      created,
      ...memoryCache.domains.filter((d) => d.name !== created.name),
    ];
    persistCache();
    return created;
  },

  async deleteDomain(idOrName: string): Promise<void> {
    await apiRequest<{ ok: boolean }>(`/domains/${encodeURIComponent(idOrName)}`, {
      method: 'DELETE',
    });
    memoryCache.domains = memoryCache.domains.filter(
      (d) => d.id !== idOrName && d.name !== idOrName
    );
    delete memoryCache.recordsByDomain[idOrName.toLowerCase()];
    delete memoryCache.fetchedAtByDomain[idOrName.toLowerCase()];
    persistCache();
  },

  async listRecordsResponse(
    domainName: string,
    forceRefresh = false
  ): Promise<DomainRecordsResponse> {
    const suffix = forceRefresh ? '?refresh=1' : '';
    const res = await apiRequest<DomainRecordsResponse | DomainRecordItem[]>(
      `/domains/${encodeURIComponent(domainName)}/records${suffix}`
    );

    const normalizedList = Array.isArray(res)
      ? normalizeClientRecords(res)
      : normalizeClientRecords(res.records || []);
    const fetchedAt = Array.isArray(res)
      ? new Date().toISOString()
      : res.fetchedAt || new Date().toISOString();

    const key = domainName.toLowerCase();
    memoryCache.recordsByDomain[key] = normalizedList;
    memoryCache.fetchedAtByDomain[key] = fetchedAt;

    const dom = memoryCache.domains.find((d) => d.name.toLowerCase() === key);
    if (dom) {
      dom.recordCount = normalizedList.length;
      dom.fetchedAt = fetchedAt;
      if (!Array.isArray(res) && res.counts) {
        dom.counts = res.counts;
      }
    }
    persistCache();

    if (Array.isArray(res)) {
      return {
        records: normalizedList,
        counts: {
          websites: normalizedList.filter((r) => r.category === 'websites').length,
          mail: normalizedList.filter((r) => r.category === 'mail').length,
          other: normalizedList.filter((r) => r.category === 'other').length,
          total: normalizedList.length,
        },
        fetchedAt,
        mailHealth: {
          domainName,
          hostCount: 0,
          recordCount: 0,
          overallStatus: 'missing',
          checks: {
            receiving: { key: 'receiving', label: 'Receiving (MX)', status: 'missing', summary: '', action: 'Add', recordIds: [] },
            spf: { key: 'spf', label: 'SPF', status: 'missing', summary: '', action: 'Add', recordIds: [] },
            dkim: { key: 'dkim', label: 'DKIM', status: 'missing', summary: '', action: 'Add', recordIds: [] },
            dmarc: { key: 'dmarc', label: 'DMARC', status: 'missing', summary: '', action: 'Add', recordIds: [] },
          },
        },
        stale: false,
      };
    }

    return {
      ...res,
      records: normalizedList,
      fetchedAt,
    };
  },

  async listRecords(domainName: string, forceRefresh = false): Promise<DomainRecordItem[]> {
    const res = await this.listRecordsResponse(domainName, forceRefresh);
    return res.records;
  },

  async createRecord(
    domainName: string,
    payload: CreateRecordPayload
  ): Promise<DomainRecordItem> {
    const created = await apiRequest<DomainRecordItem>(
      `/domains/${encodeURIComponent(domainName)}/records`,
      {
        method: 'POST',
        body: payload,
      }
    );
    const normalized = { ...created, category: classifyDnsRecord(created) };
    const key = domainName.toLowerCase();
    const existing = memoryCache.recordsByDomain[key] || [];
    memoryCache.recordsByDomain[key] = [...existing, normalized];
    const dom = memoryCache.domains.find((d) => d.name.toLowerCase() === key);
    if (dom) {
      dom.recordCount = memoryCache.recordsByDomain[key].length;
    }
    persistCache();
    return normalized;
  },

  async updateRecord(
    domainName: string,
    recordId: string,
    payload: UpdateRecordPayload
  ): Promise<DomainRecordItem> {
    const updated = await apiRequest<DomainRecordItem>(
      `/domains/${encodeURIComponent(domainName)}/records/${encodeURIComponent(recordId)}`,
      {
        method: 'PUT',
        body: payload,
      }
    );
    const normalized = { ...updated, category: classifyDnsRecord(updated) };
    const key = domainName.toLowerCase();
    const existing = memoryCache.recordsByDomain[key] || [];
    memoryCache.recordsByDomain[key] = existing.map((r) =>
      r.id === recordId ? normalized : r
    );
    persistCache();
    return normalized;
  },

  async deleteRecord(domainName: string, recordId: string): Promise<void> {
    await apiRequest<{ ok: boolean }>(
      `/domains/${encodeURIComponent(domainName)}/records/${encodeURIComponent(recordId)}`,
      {
        method: 'DELETE',
      }
    );
    const key = domainName.toLowerCase();
    const existing = memoryCache.recordsByDomain[key] || [];
    memoryCache.recordsByDomain[key] = existing.filter((r) => r.id !== recordId);
    const dom = memoryCache.domains.find((d) => d.name.toLowerCase() === key);
    if (dom) {
      dom.recordCount = memoryCache.recordsByDomain[key].length;
    }
    persistCache();
  },

  async listRecentChanges(limit = 10, domainName?: string): Promise<DnsAuditEntry[]> {
    const params = new URLSearchParams({ limit: String(limit) });
    if (domainName) params.set('domain', domainName);
    return apiRequest<DnsAuditEntry[]>(`/domains/changes?${params.toString()}`);
  },

  async verifyDnsPropagation(
    domainName: string,
    name: string,
    type: string,
    content?: string
  ): Promise<{ live: boolean; answers: string[] }> {
    return apiRequest<{ live: boolean; answers: string[] }>(
      `/domains/${encodeURIComponent(domainName)}/records/verify-dns`,
      {
        method: 'POST',
        body: { name, type, content },
      }
    );
  },
};
