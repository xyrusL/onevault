import { useCallback, useEffect, useMemo, useState } from 'react';
import { classifyDnsRecord, computeCategoryCounts, verifyCategoryCountsInvariant } from '../config/dns-classification.config';
import { domainsService } from '../services/domains.service';
import type {
  CreateRecordPayload,
  DnsAuditEntry,
  DomainItem,
  DomainRecordItem,
  UpdateRecordPayload,
} from '../types/domains.types';

export interface DomainsStoreState {
  domains: DomainItem[];
  recordsByDomain: Record<string, DomainRecordItem[]>;
  fetchedAtByDomain: Record<string, string>;
  isLoadingDomains: boolean;
  isLoadingRecords: boolean;
  isRefreshing: boolean;
  error: string | null;
  recentChanges: DnsAuditEntry[];
}

export function useDomainsStore() {
  const initialDomains = useMemo(() => domainsService.getCachedDomains(), []);

  const [domains, setDomains] = useState<DomainItem[]>(() => initialDomains);
  const [recordsByDomain, setRecordsByDomain] = useState<Record<string, DomainRecordItem[]>>(() => {
    const map: Record<string, DomainRecordItem[]> = {};
    for (const d of initialDomains) {
      const cached = domainsService.getCachedRecords(d.name);
      if (cached) map[d.name.toLowerCase()] = cached;
    }
    return map;
  });
  const [fetchedAtByDomain, setFetchedAtByDomain] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const d of initialDomains) {
      const t = domainsService.getCachedFetchedAt(d.name);
      if (t) map[d.name.toLowerCase()] = t;
    }
    return map;
  });

  const [isLoadingDomains, setIsLoadingDomains] = useState<boolean>(
    () => initialDomains.length === 0
  );
  const [isLoadingRecords, setIsLoadingRecords] = useState<boolean>(false);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [recentChanges, setRecentChanges] = useState<DnsAuditEntry[]>([]);

  const loadRecentChanges = useCallback(async () => {
    try {
      const entries = await domainsService.listRecentChanges(10);
      setRecentChanges(entries);
    } catch {
      // Non-critical
    }
  }, []);

  const loadZoneRecords = useCallback(
    async (domainName: string, forceRefresh = false) => {
      const key = domainName.toLowerCase();
      const hasCached = Boolean(recordsByDomain[key] || domainsService.getCachedRecords(key));
      if (!hasCached) {
        setIsLoadingRecords(true);
      }

      try {
        const res = await domainsService.listRecordsResponse(domainName, forceRefresh);
        const invariant = verifyCategoryCountsInvariant(res.records, computeCategoryCounts(res.records));
        if (!invariant.ok) {
          console.warn('[DomainsStore] Category count invariant warning:', invariant.reason);
        }

        setRecordsByDomain((prev) => ({
          ...prev,
          [key]: res.records,
        }));
        setFetchedAtByDomain((prev) => ({
          ...prev,
          [key]: res.fetchedAt,
        }));
        setDomains((prev) =>
          prev.map((d) =>
            d.name.toLowerCase() === key
              ? { ...d, recordCount: res.records.length, counts: res.counts, fetchedAt: res.fetchedAt }
              : d
          )
        );

        // Stale-while-revalidate: if Worker returned D1 cache, refresh from Cloudflare in background
        if (!forceRefresh && res.stale) {
          void domainsService
            .listRecordsResponse(domainName, true)
            .then((fresh) => {
              setRecordsByDomain((prev) => ({ ...prev, [key]: fresh.records }));
              setFetchedAtByDomain((prev) => ({ ...prev, [key]: fresh.fetchedAt }));
              setDomains((prev) =>
                prev.map((d) =>
                  d.name.toLowerCase() === key
                    ? { ...d, recordCount: fresh.records.length, counts: fresh.counts, fetchedAt: fresh.fetchedAt }
                    : d
                )
              );
            })
            .catch(() => undefined);
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : `Unable to load DNS records for ${domainName}.`
        );
      } finally {
        setIsLoadingRecords(false);
      }
    },
    [recordsByDomain]
  );

  const loadAll = useCallback(
    async (forceRefresh = false) => {
      if (forceRefresh) {
        setIsRefreshing(true);
      } else if (domainsService.getCachedDomains().length === 0) {
        setIsLoadingDomains(true);
      }
      setError(null);

      try {
        const list = await domainsService.listDomains();
        setDomains(list);

        // Hydrate from local cache first, then fetch each zone in background
        await Promise.all(
          list.map(async (d) => {
            const key = d.name.toLowerCase();
            const cached = domainsService.getCachedRecords(key);
            if (cached && !forceRefresh) {
              setRecordsByDomain((prev) => ({ ...prev, [key]: cached }));
            }
            await loadZoneRecords(d.name, forceRefresh);
          })
        );
        void loadRecentChanges();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load domains.');
      } finally {
        setIsLoadingDomains(false);
        setIsRefreshing(false);
      }
    },
    [loadZoneRecords, loadRecentChanges]
  );

  useEffect(() => {
    void loadAll(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const createRecord = useCallback(
    async (domainName: string, payload: CreateRecordPayload): Promise<DomainRecordItem> => {
      const key = domainName.toLowerCase();
      const tempId = `optimistic-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const sub = (payload.subdomain || '@').trim().toLowerCase();
      const fullName = sub === '@' ? key : `${sub}.${key}`;
      const optimistic: DomainRecordItem = {
        id: tempId,
        domainName: key,
        subdomain: sub,
        name: fullName,
        type: payload.type,
        content: payload.content.trim(),
        priority: payload.priority,
        ttl: payload.ttl ?? 1,
        proxied: Boolean(payload.proxied),
        category: classifyDnsRecord({
          name: fullName,
          subdomain: sub,
          type: payload.type,
          content: payload.content,
        }),
        locked: false,
        comment: payload.comment || null,
      };

      const prevSnapshot = recordsByDomain[key] || [];
      setRecordsByDomain((prev) => ({
        ...prev,
        [key]: [...(prev[key] || []), optimistic],
      }));

      try {
        const created = await domainsService.createRecord(domainName, payload);
        setRecordsByDomain((prev) => ({
          ...prev,
          [key]: (prev[key] || []).map((r) => (r.id === tempId ? created : r)),
        }));
        setFetchedAtByDomain((prev) => ({ ...prev, [key]: new Date().toISOString() }));
        void loadRecentChanges();
        return created;
      } catch (err) {
        // Roll back optimistic insert
        setRecordsByDomain((prev) => ({
          ...prev,
          [key]: prevSnapshot,
        }));
        throw err;
      }
    },
    [recordsByDomain, loadRecentChanges]
  );

  const updateRecord = useCallback(
    async (
      domainName: string,
      recordId: string,
      payload: UpdateRecordPayload
    ): Promise<DomainRecordItem> => {
      const key = domainName.toLowerCase();
      const prevSnapshot = recordsByDomain[key] || [];
      const existing = prevSnapshot.find((r) => r.id === recordId);

      if (existing) {
        const sub = (payload.subdomain ?? existing.subdomain).trim().toLowerCase();
        const fullName = sub === '@' ? key : `${sub}.${key}`;
        const optimistic: DomainRecordItem = {
          ...existing,
          subdomain: sub,
          name: fullName,
          content: payload.content !== undefined ? payload.content.trim() : existing.content,
          priority: payload.priority !== undefined ? payload.priority : existing.priority,
          ttl: payload.ttl !== undefined ? payload.ttl : existing.ttl,
          proxied: payload.proxied !== undefined ? payload.proxied : existing.proxied,
          comment: payload.comment !== undefined ? payload.comment : existing.comment,
          category: classifyDnsRecord({
            name: fullName,
            subdomain: sub,
            type: existing.type,
            content: payload.content ?? existing.content,
          }),
        };
        setRecordsByDomain((prev) => ({
          ...prev,
          [key]: (prev[key] || []).map((r) => (r.id === recordId ? optimistic : r)),
        }));
      }

      try {
        const updated = await domainsService.updateRecord(domainName, recordId, payload);
        setRecordsByDomain((prev) => ({
          ...prev,
          [key]: (prev[key] || []).map((r) => (r.id === recordId ? updated : r)),
        }));
        setFetchedAtByDomain((prev) => ({ ...prev, [key]: new Date().toISOString() }));
        void loadRecentChanges();
        return updated;
      } catch (err) {
        setRecordsByDomain((prev) => ({
          ...prev,
          [key]: prevSnapshot,
        }));
        throw err;
      }
    },
    [recordsByDomain, loadRecentChanges]
  );

  const deleteRecord = useCallback(
    async (domainName: string, recordId: string): Promise<void> => {
      const key = domainName.toLowerCase();
      const prevSnapshot = recordsByDomain[key] || [];
      setRecordsByDomain((prev) => ({
        ...prev,
        [key]: (prev[key] || []).filter((r) => r.id !== recordId),
      }));

      try {
        await domainsService.deleteRecord(domainName, recordId);
        setFetchedAtByDomain((prev) => ({ ...prev, [key]: new Date().toISOString() }));
        void loadRecentChanges();
      } catch (err) {
        setRecordsByDomain((prev) => ({
          ...prev,
          [key]: prevSnapshot,
        }));
        throw err;
      }
    },
    [recordsByDomain, loadRecentChanges]
  );

  const deleteDomain = useCallback(
    async (domain: DomainItem): Promise<void> => {
      await domainsService.deleteDomain(domain.id || domain.name);
      const key = domain.name.toLowerCase();
      setDomains((prev) => prev.filter((d) => d.name.toLowerCase() !== key));
      setRecordsByDomain((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    },
    []
  );

  const latestFetchedAt = useMemo(() => {
    const values = Object.values(fetchedAtByDomain).filter(Boolean);
    if (values.length === 0) return domainsService.getLatestFetchedAt();
    const sorted = values.sort();
    return sorted[sorted.length - 1] || null;
  }, [fetchedAtByDomain]);

  return {
    domains,
    recordsByDomain,
    fetchedAtByDomain,
    latestFetchedAt,
    isLoadingDomains,
    isLoadingRecords,
    isRefreshing,
    error,
    recentChanges,
    refreshAll: () => loadAll(true),
    refreshZone: (domainName: string) => loadZoneRecords(domainName, true),
    loadRecentChanges,
    createRecord,
    updateRecord,
    deleteRecord,
    deleteDomain,
  };
}
