import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  DownloadSimple,
  EnvelopeSimple,
  Funnel,
  Globe,
  ListBullets,
  MagnifyingGlass,
  SquaresFour,
  Tag,
  Trash,
  X,
} from '@phosphor-icons/react';
import { CustomSelect } from '../../../../shared/components/forms';
import { PaginationBar } from '../../../../shared/components/pagination/PaginationBar';
import {
  classifyDnsRecord,
  computeCategoryCounts,
  verifyCategoryCountsInvariant,
} from '../../config/dns-classification.config';
import { RECORD_TYPE_DESCRIPTIONS } from '../../config/record-templates.config';
import type {
  DomainItem,
  DomainRecordItem,
  MailCheckItem,
} from '../../types/domains.types';
import { computeMailHealth } from '../../utils/mail-health.utils';
import { MailPurposeView } from '../mail/MailPurposeView';
import { MailSetupPanel } from '../mail/MailSetupPanel';
import { MobileRecordCard } from './MobileRecordCard';
import { RecordGroupRow, type RecordGroup } from './RecordGroupRow';

export type DomainsTabCategory = 'all' | 'websites' | 'mail' | 'other';
type SortKey = 'name_asc' | 'name_desc' | 'type' | 'ttl' | 'updated';
type StatusFilter = 'locked' | 'proxied' | 'dns_only';

interface ParsedSearch {
  typeTokens: string[];
  nameTokens: string[];
  contentTokens: string[];
  plainTokens: string[];
  rawTokens: Array<{ raw: string; kind: 'type' | 'name' | 'content'; value: string }>;
}

function parseSearchQuery(query: string): ParsedSearch {
  const parts = query.trim().split(/\s+/).filter(Boolean);
  const typeTokens: string[] = [];
  const nameTokens: string[] = [];
  const contentTokens: string[] = [];
  const plainTokens: string[] = [];
  const rawTokens: Array<{ raw: string; kind: 'type' | 'name' | 'content'; value: string }> = [];

  for (const part of parts) {
    const lower = part.toLowerCase();
    if (lower.startsWith('type:') && part.length > 5) {
      const val = part.slice(5).toUpperCase();
      typeTokens.push(val);
      rawTokens.push({ raw: part, kind: 'type', value: val });
    } else if (lower.startsWith('name:') && part.length > 5) {
      const val = part.slice(5).toLowerCase();
      nameTokens.push(val);
      rawTokens.push({ raw: part, kind: 'name', value: val });
    } else if (lower.startsWith('content:') && part.length > 8) {
      const val = part.slice(8).toLowerCase();
      contentTokens.push(val);
      rawTokens.push({ raw: part, kind: 'content', value: val });
    } else {
      plainTokens.push(lower);
    }
  }

  return { typeTokens, nameTokens, contentTokens, plainTokens, rawTokens };
}

interface DnsRecordsViewProps {
  selectedDomain: DomainItem | null;
  allDomains: DomainItem[];
  recordsByDomain: Record<string, DomainRecordItem[]>;
  fetchedAtByDomain: Record<string, string>;
  isLoading: boolean;
  isRefreshing: boolean;
  activeTab: DomainsTabCategory;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  onChangeTab: (tab: DomainsTabCategory) => void;
  onSelectDomain: (domain: DomainItem | null) => void;
  onRefresh: () => void;
  onOpenRecordModal: (record: DomainRecordItem) => void;
  onToggleProxy: (record: DomainRecordItem) => void;
  onDuplicateRecord: (record: DomainRecordItem) => void;
  onDeleteRecord: (record: DomainRecordItem) => void;
  onBulkDeleteRecords: (records: DomainRecordItem[]) => Promise<void>;
  onMailCheckAction: (domain: DomainItem, check: MailCheckItem) => void;
  onSetupMail: (domain: DomainItem) => void;
  onManageAliases: (domainName: string) => void;
  onCopyText: (text: string, label?: string) => void;
  onFocusRow?: (record: DomainRecordItem) => void;
}

const SORT_OPTIONS = [
  { value: 'name_asc', label: 'Sort: Name (A–Z)' },
  { value: 'name_desc', label: 'Sort: Name (Z–A)' },
  { value: 'type', label: 'Sort: Type' },
  { value: 'ttl', label: 'Sort: TTL' },
  { value: 'updated', label: 'Sort: Updated' },
];

const STATUS_LABELS: Record<StatusFilter, string> = {
  proxied: 'Proxied',
  dns_only: 'DNS only',
  locked: 'Managed',
};

function groupRecords(records: DomainRecordItem[]): RecordGroup[] {
  const map = new Map<string, DomainRecordItem[]>();
  for (const r of records) {
    const key = `${r.domainName.toLowerCase()}::${r.name.toLowerCase()}::${r.type.toUpperCase()}`;
    const list = map.get(key) || [];
    list.push(r);
    map.set(key, list);
  }
  return Array.from(map.entries()).map(([key, list]) => ({
    key,
    name: list[0].name,
    subdomain: list[0].subdomain,
    domainName: list[0].domainName,
    type: list[0].type,
    records: list,
    allLocked: list.every((r) => Boolean(r.locked)),
  }));
}

function buildZoneFile(domainName: string, records: DomainRecordItem[]): string {
  const lines = [
    `; Zone file export for ${domainName}`,
    `; Exported by OneVault on ${new Date().toISOString()}`,
    `$ORIGIN ${domainName}.`,
    '',
  ];
  for (const r of records) {
    const ttl = r.ttl || 1;
    const fqdn = r.name.endsWith('.') ? r.name : `${r.name}.`;
    const prio = r.type === 'MX' ? `${r.priority ?? 10} ` : '';
    const val = r.type === 'TXT' ? `"${r.content.replace(/"/g, '\\"')}"` : r.content;
    lines.push(`${fqdn}\t${ttl}\tIN\t${r.type}\t${prio}${val}`);
  }
  return lines.join('\n');
}

export const DnsRecordsView: React.FC<DnsRecordsViewProps> = ({
  selectedDomain,
  allDomains,
  recordsByDomain,
  isLoading,
  activeTab,
  searchInputRef,
  onChangeTab,
  onSelectDomain,
  onOpenRecordModal,
  onToggleProxy,
  onDuplicateRecord,
  onDeleteRecord,
  onBulkDeleteRecords,
  onMailCheckAction,
  onSetupMail,
  onManageAliases,
  onCopyText,
  onFocusRow,
}) => {
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [selectedTypeChip, setSelectedTypeChip] = useState<string>('ALL');
  const [selectedStatuses, setSelectedStatuses] = useState<Set<StatusFilter>>(new Set());
  const [sortBy, setSortBy] = useState<SortKey>('name_asc');
  const [pageSize, setPageSize] = useState<number>(10);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [mailViewMode, setMailViewMode] = useState<'purpose' | 'flat'>('purpose');
  const [copiedNs, setCopiedNs] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);

  const [filterOpen, setFilterOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const filterRef = useRef<HTMLDivElement>(null);
  const exportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedQuery(searchInput);
      setCurrentPage(1);
    }, 150);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    setSelectedIds(new Set());
    setSelectedTypeChip('ALL');
    setCurrentPage(1);
  }, [selectedDomain?.name, activeTab]);

  useEffect(() => {
    if (!filterOpen && !exportOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (filterRef.current && !filterRef.current.contains(e.target as Node)) {
        setFilterOpen(false);
      }
      if (exportRef.current && !exportRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [filterOpen, exportOpen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (document.querySelector('[role="dialog"]')) return;
      if (filterOpen) {
        setFilterOpen(false);
        return;
      }
      if (exportOpen) {
        setExportOpen(false);
        return;
      }
      if (selectedIds.size > 0) {
        setSelectedIds(new Set());
      } else if (searchInput) {
        setSearchInput('');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedIds.size, searchInput, filterOpen, exportOpen]);

  const allDomainRecordsFlat = useMemo(() => {
    const list: DomainRecordItem[] = [];
    for (const d of allDomains) {
      const recs = recordsByDomain[d.name.toLowerCase()] || [];
      list.push(...recs);
    }
    return list;
  }, [allDomains, recordsByDomain]);

  const scopeRecords = useMemo(() => {
    if (!selectedDomain) return allDomainRecordsFlat;
    return recordsByDomain[selectedDomain.name.toLowerCase()] || [];
  }, [selectedDomain, allDomainRecordsFlat, recordsByDomain]);

  const scopeCounts = useMemo(() => {
    const counts = computeCategoryCounts(scopeRecords);
    const check = verifyCategoryCountsInvariant(scopeRecords, counts);
    if (!check.ok) {
      console.error('[DnsRecordsView] Category invariant failed:', check.reason);
    }
    return counts;
  }, [scopeRecords]);

  const tabRecords = useMemo(() => {
    if (activeTab === 'all') return scopeRecords;
    return scopeRecords.filter((r) => (r.category ?? classifyDnsRecord(r)) === activeTab);
  }, [scopeRecords, activeTab]);

  const typeChipCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of tabRecords) {
      const t = r.type.toUpperCase();
      map.set(t, (map.get(t) || 0) + 1);
    }
    const order = ['A', 'AAAA', 'CNAME', 'MX', 'TXT', 'NS', 'SRV', 'CAA'];
    return Array.from(map.entries()).sort((a, b) => {
      const ia = order.indexOf(a[0]);
      const ib = order.indexOf(b[0]);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a[0].localeCompare(b[0]);
    });
  }, [tabRecords]);

  const parsedSearch = useMemo(() => parseSearchQuery(debouncedQuery), [debouncedQuery]);

  const filteredAndSortedRecords = useMemo(() => {
    const filtered = tabRecords.filter((r) => {
      if (selectedTypeChip !== 'ALL' && r.type.toUpperCase() !== selectedTypeChip) {
        return false;
      }

      if (selectedStatuses.size > 0) {
        const matchesLocked = selectedStatuses.has('locked') && Boolean(r.locked);
        const matchesProxied = selectedStatuses.has('proxied') && Boolean(r.proxied);
        const matchesDnsOnly = selectedStatuses.has('dns_only') && !r.proxied;
        if (!matchesLocked && !matchesProxied && !matchesDnsOnly) {
          return false;
        }
      }

      if (parsedSearch.typeTokens.length > 0) {
        if (!parsedSearch.typeTokens.includes(r.type.toUpperCase())) return false;
      }
      if (parsedSearch.nameTokens.length > 0) {
        const lowerName = `${r.name} ${r.subdomain}`.toLowerCase();
        if (!parsedSearch.nameTokens.every((t) => lowerName.includes(t))) return false;
      }
      if (parsedSearch.contentTokens.length > 0) {
        const lowerContent = r.content.toLowerCase();
        if (!parsedSearch.contentTokens.every((t) => lowerContent.includes(t))) return false;
      }
      if (parsedSearch.plainTokens.length > 0) {
        const hay = `${r.name} ${r.subdomain} ${r.domainName} ${r.type} ${r.content} ${
          r.comment || ''
        }`.toLowerCase();
        if (!parsedSearch.plainTokens.every((t) => hay.includes(t))) return false;
      }

      return true;
    });

    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case 'name_asc':
          return a.name.localeCompare(b.name) || a.type.localeCompare(b.type);
        case 'name_desc':
          return b.name.localeCompare(a.name) || a.type.localeCompare(b.type);
        case 'type':
          return a.type.localeCompare(b.type) || a.name.localeCompare(b.name);
        case 'ttl':
          return (a.ttl || 1) - (b.ttl || 1);
        case 'updated':
          return (b.updatedAt || '').localeCompare(a.updatedAt || '');
        default:
          return 0;
      }
    });
  }, [tabRecords, selectedTypeChip, selectedStatuses, parsedSearch, sortBy]);

  const groupedRecords = useMemo(
    () => groupRecords(filteredAndSortedRecords),
    [filteredAndSortedRecords]
  );

  const totalPages = Math.max(1, Math.ceil(groupedRecords.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedGroups = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return groupedRecords.slice(start, start + pageSize);
  }, [groupedRecords, safePage, pageSize]);

  const selectedMailHealth = useMemo(() => {
    if (!selectedDomain) return null;
    const recs = recordsByDomain[selectedDomain.name.toLowerCase()] || [];
    return computeMailHealth(selectedDomain.name, recs);
  }, [selectedDomain, recordsByDomain]);

  const proxiedCount = useMemo(
    () => scopeRecords.filter((r) => r.proxied).length,
    [scopeRecords]
  );
  const managedCount = useMemo(
    () => scopeRecords.filter((r) => Boolean(r.locked)).length,
    [scopeRecords]
  );

  const toggleStatusFilter = (s: StatusFilter) => {
    setSelectedStatuses((prev) => {
      const next = new Set(prev);
      if (next.has(s)) next.delete(s);
      else next.add(s);
      return next;
    });
    setCurrentPage(1);
  };

  const removeSearchToken = (rawToken: string) => {
    const next = searchInput
      .split(/\s+/)
      .filter((t) => t && t !== rawToken)
      .join(' ');
    setSearchInput(next);
  };

  const handleToggleSelect = (recordId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(recordId)) next.delete(recordId);
      else next.add(recordId);
      return next;
    });
  };

  const selectedRecords = useMemo(
    () => filteredAndSortedRecords.filter((r) => selectedIds.has(r.id) && !r.locked),
    [filteredAndSortedRecords, selectedIds]
  );

  const handleBulkCopy = () => {
    if (selectedRecords.length === 0) return;
    const text = selectedRecords.map((r) => `${r.name}\t${r.type}\t${r.content}`).join('\n');
    onCopyText(text, `Copied ${selectedRecords.length} record(s)`);
  };

  const handleBulkDelete = async () => {
    if (selectedRecords.length === 0 || isBulkDeleting) return;
    setIsBulkDeleting(true);
    try {
      await onBulkDeleteRecords(selectedRecords);
      setSelectedIds(new Set());
    } finally {
      setIsBulkDeleting(false);
    }
  };

  const handleCopyZoneFile = () => {
    if (!selectedDomain) return;
    const zoneText = buildZoneFile(selectedDomain.name, scopeRecords);
    onCopyText(zoneText, `Zone file copied for ${selectedDomain.name}`);
  };

  const handleDownloadJson = () => {
    if (!selectedDomain) return;
    const blob = new Blob([JSON.stringify(scopeRecords, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedDomain.name}-dns-records.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeFilterCount =
    (selectedTypeChip !== 'ALL' ? 1 : 0) + selectedStatuses.size;
  const hasActiveFilterStrip =
    activeFilterCount > 0 || parsedSearch.rawTokens.length > 0;

  const tableMinHeightPx = pageSize === 10 ? 440 : undefined;

  return (
    <div className="flex-1 flex flex-col rounded-lg border border-[var(--dom-border)] bg-[var(--dom-panel)] overflow-hidden">
      {/* 1. Bar 1: Domain Switcher + Compact Zone Info & Export */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5 px-3 sm:px-4 py-2.5 bg-[var(--dom-canvas)] border-b border-[var(--dom-border)]">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
          <button
            type="button"
            onClick={() => onSelectDomain(null)}
            className={`inline-flex items-center gap-1.5 rounded-sm px-2.5 py-1 text-xs transition-colors duration-120 shrink-0 cursor-pointer ${
              selectedDomain === null
                ? 'bg-[var(--dom-text-primary)] text-[var(--dom-canvas)] font-semibold'
                : 'bg-[var(--dom-control)] text-[var(--dom-text-secondary)] hover:bg-[var(--dom-control-hover)] hover:text-[var(--dom-text-primary)] font-medium'
            }`}
          >
            <Globe size={13} />
            <span>All domains</span>
            <span
              className={`rounded-sm px-1.5 font-mono text-[11px] tabular-nums ${
                selectedDomain === null
                  ? 'bg-[var(--dom-canvas)]/15 text-[var(--dom-canvas)] font-bold'
                  : 'bg-[var(--dom-surface)] text-[var(--dom-text-primary)]'
              }`}
            >
              {allDomainRecordsFlat.length}
            </span>
          </button>

          {allDomains.map((d) => {
            const isSelected = selectedDomain?.name.toLowerCase() === d.name.toLowerCase();
            const count =
              recordsByDomain[d.name.toLowerCase()]?.length ?? d.recordCount ?? 0;
            return (
              <button
                key={d.id || d.name}
                type="button"
                onClick={() => onSelectDomain(d)}
                className={`inline-flex items-center gap-1.5 rounded-sm px-2.5 py-1 text-xs transition-colors duration-120 shrink-0 cursor-pointer ${
                  isSelected
                    ? 'bg-[var(--dom-text-primary)] text-[var(--dom-canvas)] font-semibold'
                    : 'bg-[var(--dom-control)] text-[var(--dom-text-secondary)] hover:bg-[var(--dom-control-hover)] hover:text-[var(--dom-text-primary)] font-medium'
                }`}
              >
                <span className="font-mono">{d.name}</span>
                <span
                  className={`rounded-sm px-1.5 font-mono text-[11px] tabular-nums ${
                    isSelected
                      ? 'bg-[var(--dom-canvas)]/15 text-[var(--dom-canvas)] font-bold'
                      : 'bg-[var(--dom-surface)] text-[var(--dom-text-primary)]'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {selectedDomain && (
          <div className="flex flex-wrap items-center gap-2.5 shrink-0 text-xs">
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[var(--dom-text-primary)]">
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full"
                style={{
                  backgroundColor:
                    selectedDomain.status === 'active'
                      ? 'var(--dom-status-good)'
                      : 'var(--dom-status-attention)',
                }}
              />
              <span className="capitalize">{selectedDomain.status || 'Active'}</span>
            </span>

            <div className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--dom-text-secondary)]">
              <span>NS:</span>
              <span className="rounded-sm bg-[var(--dom-control)] px-2 py-0.5 text-[var(--dom-text-primary)] truncate max-w-[180px]">
                {selectedDomain.nameServers?.[0] || 'Cloudflare DNS'}
              </span>
              <button
                type="button"
                onClick={() => {
                  onCopyText(
                    (selectedDomain.nameServers || []).join(', '),
                    'Nameservers copied'
                  );
                  setCopiedNs(true);
                  window.setTimeout(() => setCopiedNs(false), 1500);
                }}
                aria-label="Copy nameservers"
                title="Copy nameservers"
                className="p-1 rounded-sm bg-[var(--dom-control)] text-[var(--dom-text-secondary)] hover:bg-[var(--dom-control-hover)] hover:text-[var(--dom-text-primary)] cursor-pointer"
              >
                {copiedNs ? (
                  <Check size={12} style={{ color: 'var(--dom-status-good)' }} />
                ) : (
                  <Copy size={12} />
                )}
              </button>
            </div>

            {selectedDomain.dnssecStatus && (
              <span className="font-mono text-[11px] text-[var(--dom-text-secondary)]">
                DNSSEC: <strong className="text-[var(--dom-text-primary)]">{selectedDomain.dnssecStatus}</strong>
              </span>
            )}

            <div className="relative" ref={exportRef}>
              <button
                type="button"
                onClick={() => setExportOpen((o) => !o)}
                aria-expanded={exportOpen}
                className="inline-flex items-center gap-1 rounded-sm border border-[var(--dom-border)] bg-[var(--dom-control)] px-2 py-1 text-[11px] font-medium text-[var(--dom-text-secondary)] hover:bg-[var(--dom-control-hover)] hover:text-[var(--dom-text-primary)] transition-colors duration-120 cursor-pointer"
              >
                <DownloadSimple size={12} />
                <span>Export</span>
              </button>

              {exportOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-8 z-30 w-44 rounded-md border border-[var(--dom-border)] bg-[var(--dom-panel)] py-1 shadow-card"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setExportOpen(false);
                      handleCopyZoneFile();
                    }}
                    className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-[var(--dom-text-primary)] hover:bg-[var(--dom-control-hover)] cursor-pointer"
                  >
                    <Copy size={13} />
                    <span>Copy as zone file</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setExportOpen(false);
                      handleDownloadJson();
                    }}
                    className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-[var(--dom-text-primary)] hover:bg-[var(--dom-control-hover)] cursor-pointer"
                  >
                    <DownloadSimple size={13} />
                    <span>Download JSON</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 2. Bar 2: Tabs + Search + Filter Popover + Sort */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-2.5 px-3 sm:px-4 pt-2 border-b border-[var(--dom-border)] bg-[var(--dom-panel)]">
        <div
          role="tablist"
          aria-label="DNS record categories"
          className="flex items-center gap-1 overflow-x-auto no-scrollbar"
        >
          {(
            [
              {
                id: 'all' as DomainsTabCategory,
                label: 'All records',
                count: scopeCounts.total,
                icon: SquaresFour,
                tooltip: `All DNS records (Websites ${scopeCounts.websites} + Mail ${scopeCounts.mail} + Other ${scopeCounts.other})`,
              },
              {
                id: 'websites' as DomainsTabCategory,
                label: 'Websites',
                count: scopeCounts.websites,
                icon: Globe,
                tooltip: 'A, AAAA, and CNAME records (excluding DKIM CNAMEs)',
              },
              {
                id: 'mail' as DomainsTabCategory,
                label: 'Mail',
                count: scopeCounts.mail,
                icon: EnvelopeSimple,
                tooltip: 'MX, SPF (v=spf1), DKIM (_domainkey), and DMARC (_dmarc) records',
              },
              {
                id: 'other' as DomainsTabCategory,
                label: 'Other',
                count: scopeCounts.other,
                icon: Tag,
                tooltip: 'Verification TXT, NS, SRV, CAA, and other record types',
              },
            ]
          ).map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                title={tab.tooltip}
                onClick={() => onChangeTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs border-b-[3px] transition-colors duration-120 shrink-0 cursor-pointer ${
                  isActive
                    ? 'border-[var(--dom-accent)] text-[var(--dom-text-primary)] font-semibold'
                    : 'border-transparent text-[var(--dom-text-secondary)] hover:text-[var(--dom-text-primary)] font-medium'
                }`}
              >
                <Icon
                  size={14}
                  style={isActive ? { color: 'var(--dom-accent)' } : undefined}
                />
                <span>{tab.label}</span>
                <span className="rounded-sm bg-[var(--dom-control)] px-1.5 py-0.2 font-mono text-[11px] tabular-nums text-[var(--dom-text-primary)]">
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 pb-2 xl:justify-end">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <MagnifyingGlass
              size={13}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--dom-text-secondary)]"
            />
            <input
              ref={searchInputRef}
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search or type:MX name:www..."
              aria-label="Search DNS records"
              className="w-full rounded-sm border border-[var(--dom-border)] bg-[var(--dom-canvas)] pl-8 pr-7 py-1 text-xs text-[var(--dom-text-primary)] placeholder:text-fg-placeholder focus:border-[var(--dom-accent)] outline-hidden"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--dom-text-secondary)] hover:text-[var(--dom-text-primary)] cursor-pointer"
              >
                <X size={12} />
              </button>
            )}
          </div>

          {/* Unified Filter Popover (Record Type + Status) */}
          <div className="relative" ref={filterRef}>
            <button
              type="button"
              onClick={() => setFilterOpen((o) => !o)}
              aria-expanded={filterOpen}
              className={`inline-flex items-center gap-1.5 rounded-sm border px-2.5 py-1 text-xs transition-colors duration-120 cursor-pointer ${
                activeFilterCount > 0
                  ? 'border-[var(--dom-accent)] bg-[var(--dom-control-hover)] text-[var(--dom-text-primary)] font-semibold'
                  : 'border-[var(--dom-border)] bg-[var(--dom-control)] text-[var(--dom-text-secondary)] hover:bg-[var(--dom-control-hover)] hover:text-[var(--dom-text-primary)] font-medium'
              }`}
            >
              <Funnel size={13} />
              <span>Filter</span>
              {activeFilterCount > 0 && (
                <span className="rounded-sm bg-[var(--dom-surface)] px-1 font-mono text-[10px] tabular-nums text-[var(--dom-text-primary)]">
                  {activeFilterCount}
                </span>
              )}
            </button>

            {filterOpen && (
              <div className="absolute right-0 top-9 z-30 w-64 rounded-md border border-[var(--dom-border)] bg-[var(--dom-panel)] p-3 space-y-3 shadow-card">
                <div className="space-y-1.5">
                  <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--dom-text-secondary)]">
                    Record type
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTypeChip('ALL');
                        setCurrentPage(1);
                      }}
                      className={`rounded-sm px-2 py-0.5 font-mono text-[11px] cursor-pointer ${
                        selectedTypeChip === 'ALL'
                          ? 'bg-[var(--dom-text-primary)] text-[var(--dom-canvas)] font-semibold'
                          : 'bg-[var(--dom-control)] text-[var(--dom-text-secondary)] hover:bg-[var(--dom-control-hover)] hover:text-[var(--dom-text-primary)]'
                      }`}
                    >
                      All ({tabRecords.length})
                    </button>
                    {typeChipCounts.map(([type, count]) => {
                      const active = selectedTypeChip === type;
                      return (
                        <button
                          key={type}
                          type="button"
                          title={RECORD_TYPE_DESCRIPTIONS[type]}
                          onClick={() => {
                            setSelectedTypeChip(active ? 'ALL' : type);
                            setCurrentPage(1);
                          }}
                          className={`rounded-sm px-2 py-0.5 font-mono text-[11px] cursor-pointer ${
                            active
                              ? 'bg-[var(--dom-text-primary)] text-[var(--dom-canvas)] font-semibold'
                              : 'bg-[var(--dom-control)] text-[var(--dom-text-secondary)] hover:bg-[var(--dom-control-hover)] hover:text-[var(--dom-text-primary)]'
                          }`}
                        >
                          {type} ({count})
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--dom-text-secondary)]">
                    Status
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(['proxied', 'dns_only', 'locked'] as StatusFilter[]).map((st) => {
                      const active = selectedStatuses.has(st);
                      return (
                        <button
                          key={st}
                          type="button"
                          onClick={() => toggleStatusFilter(st)}
                          className={`rounded-sm px-2 py-0.5 text-[11px] cursor-pointer ${
                            active
                              ? 'bg-[var(--dom-text-primary)] text-[var(--dom-canvas)] font-semibold'
                              : 'bg-[var(--dom-control)] text-[var(--dom-text-secondary)] hover:bg-[var(--dom-control-hover)] hover:text-[var(--dom-text-primary)]'
                          }`}
                        >
                          {STATUS_LABELS[st]}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTypeChip('ALL');
                      setSelectedStatuses(new Set());
                    }}
                    className="w-full rounded-sm border border-[var(--dom-border)] bg-[var(--dom-control)] py-1 text-[11px] text-[var(--dom-text-secondary)] hover:bg-[var(--dom-control-hover)] hover:text-[var(--dom-text-primary)] cursor-pointer"
                  >
                    Clear filters
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="w-36">
            <CustomSelect
              compact
              value={sortBy}
              onChange={(val) => setSortBy(val as SortKey)}
              options={SORT_OPTIONS}
              triggerClassName="!h-[26px] !px-2.5 !py-1 !text-xs !rounded-sm !border-[var(--dom-border)] !bg-[var(--dom-control)] hover:!bg-[var(--dom-control-hover)] !text-[var(--dom-text-secondary)] hover:!text-[var(--dom-text-primary)]"
            />
          </div>
        </div>
      </div>

      {/* Conditional Active Filter / Search Token Chips */}
      {hasActiveFilterStrip && (
        <div className="flex flex-wrap items-center gap-1.5 px-3 sm:px-4 py-1.5 bg-[var(--dom-canvas)] border-b border-[var(--dom-border-subtle)] text-[11px]">
          <span className="font-mono text-[var(--dom-text-secondary)] mr-1">Active:</span>
          {selectedTypeChip !== 'ALL' && (
            <span className="inline-flex items-center gap-1 rounded-sm bg-[var(--dom-control)] px-2 py-0.5 font-mono text-[var(--dom-text-primary)]">
              <span>type:{selectedTypeChip}</span>
              <button
                type="button"
                onClick={() => setSelectedTypeChip('ALL')}
                aria-label="Clear type filter"
                className="text-[var(--dom-text-secondary)] hover:text-[var(--dom-text-primary)] cursor-pointer"
              >
                <X size={11} />
              </button>
            </span>
          )}
          {Array.from(selectedStatuses).map((st) => (
            <span
              key={st}
              className="inline-flex items-center gap-1 rounded-sm bg-[var(--dom-control)] px-2 py-0.5 font-mono text-[var(--dom-text-primary)]"
            >
              <span>{STATUS_LABELS[st]}</span>
              <button
                type="button"
                onClick={() => toggleStatusFilter(st)}
                aria-label={`Remove ${STATUS_LABELS[st]} filter`}
                className="text-[var(--dom-text-secondary)] hover:text-[var(--dom-text-primary)] cursor-pointer"
              >
                <X size={11} />
              </button>
            </span>
          ))}
          {parsedSearch.rawTokens.map((tok) => (
            <span
              key={tok.raw}
              className="inline-flex items-center gap-1 rounded-sm bg-[var(--dom-control)] px-2 py-0.5 font-mono text-[var(--dom-text-primary)]"
            >
              <span>{tok.raw}</span>
              <button
                type="button"
                onClick={() => removeSearchToken(tok.raw)}
                aria-label={`Remove token ${tok.raw}`}
                className="text-[var(--dom-text-secondary)] hover:text-[var(--dom-text-primary)] cursor-pointer"
              >
                <X size={11} />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* 3. Mail Setup Panel (Mail Tab only) */}
      {activeTab === 'mail' && (
        <div className="p-3 sm:p-4 bg-[var(--dom-canvas)] border-b border-[var(--dom-border)] space-y-3">
          <MailSetupPanel
            selectedDomain={selectedDomain}
            allDomains={allDomains}
            recordsByDomain={recordsByDomain}
            mailHealth={selectedMailHealth}
            onSelectDomain={(d) => onSelectDomain(d)}
            onCheckAction={(check) => {
              if (selectedDomain) onMailCheckAction(selectedDomain, check);
            }}
            onSetupMail={() => {
              if (selectedDomain) onSetupMail(selectedDomain);
            }}
            onManageAliases={onManageAliases}
            onFilterByHost={(hostname) => setSearchInput(`name:${hostname}`)}
          />

          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--dom-text-secondary)]">
              Mail DNS records
            </span>
            <div className="inline-flex items-center rounded-sm border border-[var(--dom-border)] bg-[var(--dom-control)] p-0.5">
              <button
                type="button"
                onClick={() => setMailViewMode('purpose')}
                className={`inline-flex items-center gap-1 rounded-sm px-2 py-0.5 text-[11px] transition-colors cursor-pointer ${
                  mailViewMode === 'purpose'
                    ? 'bg-[var(--dom-text-primary)] text-[var(--dom-canvas)] font-semibold'
                    : 'text-[var(--dom-text-secondary)] hover:text-[var(--dom-text-primary)]'
                }`}
              >
                <SquaresFour size={12} />
                <span>By purpose</span>
              </button>
              <button
                type="button"
                onClick={() => setMailViewMode('flat')}
                className={`inline-flex items-center gap-1 rounded-sm px-2 py-0.5 text-[11px] transition-colors cursor-pointer ${
                  mailViewMode === 'flat'
                    ? 'bg-[var(--dom-text-primary)] text-[var(--dom-canvas)] font-semibold'
                    : 'text-[var(--dom-text-secondary)] hover:text-[var(--dom-text-primary)]'
                }`}
              >
                <ListBullets size={12} />
                <span>Flat list</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Selection Bar */}
      {selectedRecords.length > 0 && (
        <div
          className="flex items-center justify-between gap-2 px-4 py-2 border-b border-[var(--dom-border)] text-xs"
          style={{
            backgroundColor: 'var(--dom-surface)',
            borderLeftWidth: '3px',
            borderLeftColor: 'var(--dom-accent)',
          }}
        >
          <span className="font-mono text-[var(--dom-text-primary)]">
            {selectedRecords.length} record{selectedRecords.length > 1 ? 's' : ''} selected
            (managed records excluded)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleBulkCopy}
              className="inline-flex items-center gap-1 rounded-sm border border-[var(--dom-border)] bg-[var(--dom-control)] px-2.5 py-1 text-xs text-[var(--dom-text-primary)] hover:bg-[var(--dom-control-hover)] cursor-pointer"
            >
              <Copy size={12} />
              <span>Copy</span>
            </button>
            <button
              type="button"
              disabled={isBulkDeleting}
              onClick={() => void handleBulkDelete()}
              className="inline-flex items-center gap-1 rounded-sm px-2.5 py-1 text-xs font-medium text-[var(--dom-status-missing)] hover:bg-[var(--dom-status-missing)] hover:text-[var(--dom-text-primary)] transition-colors duration-120 cursor-pointer disabled:opacity-50"
            >
              <Trash size={12} />
              <span>Delete selected</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="text-xs text-[var(--dom-text-secondary)] hover:text-[var(--dom-text-primary)] cursor-pointer px-1"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* 4. Records Body */}
      <div className="flex-1 flex flex-col">
        {activeTab === 'mail' && mailViewMode === 'purpose' ? (
          filteredAndSortedRecords.length > 0 ? (
            <MailPurposeView
              records={filteredAndSortedRecords}
              selectedIds={selectedIds}
              hasAnySelection={selectedIds.size > 0}
              onToggleSelect={handleToggleSelect}
              onOpenModal={onOpenRecordModal}
              onToggleProxy={onToggleProxy}
              onDuplicate={onDuplicateRecord}
              onDelete={onDeleteRecord}
              onCopyValue={(val) => onCopyText(val, 'Value copied')}
              onFocusRow={onFocusRow}
            />
          ) : (
            <div className="py-14 text-center text-xs text-[var(--dom-text-secondary)]">
              {debouncedQuery
                ? `No mail records matching "${debouncedQuery}".`
                : 'No mail records found for this view.'}
            </div>
          )
        ) : (
          <>
            <div className="md:hidden divide-y divide-[var(--dom-border-subtle)]">
              {isLoading && scopeRecords.length === 0 ? (
                <div className="py-12 text-center text-xs text-[var(--dom-text-secondary)]">
                  Loading records...
                </div>
              ) : filteredAndSortedRecords.length > 0 ? (
                filteredAndSortedRecords
                  .slice((safePage - 1) * pageSize, safePage * pageSize)
                  .map((rec) => (
                    <MobileRecordCard
                      key={rec.id}
                      record={rec}
                      onOpenModal={onOpenRecordModal}
                      onDelete={onDeleteRecord}
                      onCopyValue={(val) => onCopyText(val, 'Value copied')}
                    />
                  ))
              ) : (
                <div className="py-12 text-center text-xs text-[var(--dom-text-secondary)]">
                  No records found.
                </div>
              )}
            </div>

            <div
              className="hidden md:block overflow-x-auto"
              style={tableMinHeightPx ? { minHeight: `${tableMinHeightPx}px` } : undefined}
            >
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--dom-border)] bg-[var(--dom-canvas)] font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--dom-text-secondary)]">
                    <th className="w-9 pl-3 pr-1 py-2.5">
                      <span className="sr-only">Select</span>
                    </th>
                    <th className="px-3 py-2.5 w-20">Type</th>
                    <th className="px-3 py-2.5">Name</th>
                    <th className="px-3 py-2.5">Content</th>
                    <th className="px-3 py-2.5 w-32">Proxy status</th>
                    <th className="px-3 py-2.5 w-20">TTL</th>
                    <th className="px-3 py-2.5 text-right w-36">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {isLoading && scopeRecords.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-16 text-center text-[var(--dom-text-secondary)]">
                        Loading records...
                      </td>
                    </tr>
                  ) : paginatedGroups.length > 0 ? (
                    paginatedGroups.map((group) => (
                      <RecordGroupRow
                        key={group.key}
                        group={group}
                        selectedIds={selectedIds}
                        hasAnySelection={selectedIds.size > 0}
                        onToggleSelect={handleToggleSelect}
                        onOpenModal={onOpenRecordModal}
                        onToggleProxy={onToggleProxy}
                        onDuplicate={onDuplicateRecord}
                        onDelete={onDeleteRecord}
                        onCopyValue={(val) => onCopyText(val, 'Value copied')}
                        onFocusRow={onFocusRow}
                      />
                    ))
                  ) : (
                    <tr>
                      <td colSpan={7} className="py-16 text-center text-[var(--dom-text-secondary)]">
                        {debouncedQuery
                          ? `No records matching "${debouncedQuery}".`
                          : 'No records found for this filter.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* 5. Pagination */}
      {(activeTab !== 'mail' || mailViewMode === 'flat') && groupedRecords.length > 0 && (
        <PaginationBar
          currentPage={safePage}
          totalItems={groupedRecords.length}
          pageSize={pageSize}
          pageSizeOptions={[10, 25, 50]}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setCurrentPage(1);
          }}
          onPageChange={setCurrentPage}
          itemLabel="records"
        />
      )}

      {/* 6. Footer (Each number shown once) */}
      <footer className="flex flex-wrap items-center gap-4 px-4 py-2 border-t border-[var(--dom-border)] bg-[var(--dom-canvas)] font-mono text-[11px] text-[var(--dom-text-secondary)]">
        <span>
          {selectedDomain
            ? `${scopeCounts.total} records in ${selectedDomain.name}`
            : `${scopeCounts.total} records`}
        </span>
        <span>{proxiedCount} proxied</span>
        <span>{managedCount} managed by Cloudflare</span>
      </footer>
    </div>
  );
};
