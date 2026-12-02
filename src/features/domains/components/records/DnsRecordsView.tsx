import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CloudCheck,
  EnvelopeSimple,
  Globe,
  HardDrives,
  MagnifyingGlass,
  Plus,
  ShieldCheck,
  SquaresFour,
  TreeStructure,
  X,
} from '@phosphor-icons/react';
import { PaginationBar } from '../../../../shared/components/pagination/PaginationBar';
import { useViewportPageSize } from '../../../../shared/hooks';
import type { DnsRecordType, DomainItem, DomainRecordItem } from '../../types/domains.types';
import { MobileRecordCard } from './MobileRecordCard';
import { RecordRow } from './RecordRow';

interface DnsRecordsViewProps {
  domain: DomainItem;
  allDomains: DomainItem[];
  records: DomainRecordItem[];
  allDomainRecordsMap?: Record<string, DomainRecordItem[]>;
  isLoading: boolean;
  onSelectDomain: (domain: DomainItem) => void;
  onOpenCreateRecord: (presetSubdomain?: string, presetType?: DnsRecordType) => void;
  onEditRecord: (record: DomainRecordItem) => void;
  onDeleteRecord: (record: DomainRecordItem) => void;
}

type RecordCategory = 'websites' | 'mail' | 'all';

function matchesRecordHeuristic(record: DomainRecordItem, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;

  const tokens = q.split(/\s+/).filter(Boolean);
  const searchableText = [
    record.name,
    record.subdomain,
    record.domainName,
    record.type,
    record.content,
    record.comment || '',
    record.proxied ? 'proxied cdn' : 'dns only direct',
    record.locked ? 'locked cloudflare system' : '',
    record.priority !== undefined ? `priority ${record.priority}` : '',
  ]
    .join(' ')
    .toLowerCase();

  return tokens.every((token) => searchableText.includes(token));
}

export const DnsRecordsView: React.FC<DnsRecordsViewProps> = ({
  domain,
  allDomains,
  records,
  allDomainRecordsMap = {},
  isLoading,
  onSelectDomain,
  onOpenCreateRecord,
  onEditRecord,
  onDeleteRecord,
}) => {
  const [activeCategory, setActiveCategory] = useState<RecordCategory>('websites');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchScope, setSearchScope] = useState<'current' | 'all'>('current');
  const [currentPage, setCurrentPage] = useState(1);
  const tableContainerRef = useRef<HTMLDivElement>(null);

  const pageSize = useViewportPageSize({
    containerRef: tableContainerRef,
    rowHeight: 46,
    mobileRowHeight: 76,
    mobileBreakpoint: 768,
    headerReserve: 34,
    mobileHeaderReserve: 0,
    footerReserve: 74,
    mobileFooterReserve: 96,
    minRows: 4,
    maxRows: 24,
    rowSelector: '[data-record-row]',
  });

  useEffect(() => {
    setCurrentPage(1);
  }, [pageSize]);

  // 1. Build combined records pool across all domains for global search
  const allCombinedRecords = useMemo(() => {
    const map: Record<string, DomainRecordItem[]> = {
      ...allDomainRecordsMap,
      [domain.name.toLowerCase()]: records,
    };
    const list: DomainRecordItem[] = [];
    const seen = new Set<string>();

    for (const dName of Object.keys(map)) {
      for (const r of map[dName] || []) {
        const uid = r.id || `${r.domainName}-${r.name}-${r.type}`;
        if (!seen.has(uid)) {
          seen.add(uid);
          list.push(r);
        }
      }
    }
    return list;
  }, [allDomainRecordsMap, domain.name, records]);

  // Selected pool based on search scope
  const targetPool = searchScope === 'all' ? allCombinedRecords : records;

  // 2. Separate Records by Category and apply heuristic search
  const { websiteRecords, mailRecords, allFilteredRecords, matchCountInOtherDomains } = useMemo(() => {
    const webList: DomainRecordItem[] = [];
    const mailList: DomainRecordItem[] = [];
    const allMatches: DomainRecordItem[] = [];

    for (const r of targetPool) {
      if (!matchesRecordHeuristic(r, searchQuery)) continue;

      const lowerName = r.name.toLowerCase();
      const lowerContent = r.content.toLowerCase();
      const isMail =
        r.type === 'MX' ||
        lowerContent.includes('spf.mx.cloudflare.net') ||
        lowerContent.includes('v=spf1') ||
        lowerName.includes('_dmarc') ||
        lowerName.includes('domainkey') ||
        lowerContent.includes('v=dkim1');

      if (isMail) {
        mailList.push(r);
      } else {
        webList.push(r);
      }
      allMatches.push(r);
    }

    let activeList = allMatches;
    if (activeCategory === 'websites') {
      activeList = webList;
    } else if (activeCategory === 'mail') {
      activeList = mailList;
    }

    // Check if other domains have matches when user is searching only current domain
    let othersCount = 0;
    if (searchQuery.trim() && searchScope === 'current') {
      for (const r of allCombinedRecords) {
        if (
          r.domainName.toLowerCase() !== domain.name.toLowerCase() &&
          matchesRecordHeuristic(r, searchQuery)
        ) {
          othersCount++;
        }
      }
    }

    return {
      websiteRecords: webList,
      mailRecords: mailList,
      allFilteredRecords: activeList,
      matchCountInOtherDomains: othersCount,
    };
  }, [targetPool, searchQuery, activeCategory, searchScope, allCombinedRecords, domain.name]);

  const totalPages = Math.max(1, Math.ceil(allFilteredRecords.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedRecords = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return allFilteredRecords.slice(start, start + pageSize);
  }, [allFilteredRecords, safePage, pageSize]);

  // Subdomain count
  const subdomainsCount = useMemo(() => {
    const set = new Set<string>();
    for (const r of websiteRecords) {
      if (r.subdomain && r.subdomain !== '@' && r.name !== r.domainName) {
        set.add(r.subdomain.toLowerCase());
      }
    }
    return set.size;
  }, [websiteRecords]);

  const proxiedCount = useMemo(() => {
    return websiteRecords.filter((r) => r.proxied).length;
  }, [websiteRecords]);

  const renderEmptyState = () => {
    if (searchQuery) {
      return (
        <div className="flex flex-col items-center justify-center space-y-2.5 max-w-md mx-auto px-4">
          <p className="text-xs">
            No records matching <strong className="text-fg-primary">"{searchQuery}"</strong> in{' '}
            {searchScope === 'current' ? domain.name : 'all domains'}.
          </p>
          {searchScope === 'current' && matchCountInOtherDomains > 0 && (
            <button
              type="button"
              onClick={() => setSearchScope('all')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-fg hover:opacity-90 transition-opacity cursor-pointer shadow-xs"
            >
              <Globe size={14} weight="duotone" />
              <span>
                Found {matchCountInOtherDomains} result(s) in other domains! Tap to Search All
              </span>
            </button>
          )}
        </div>
      );
    }
    if (activeCategory === 'websites') {
      return 'No website subdomains configured yet. Tap "Add" to create one.';
    }
    if (activeCategory === 'mail') {
      return 'No mail routing records configured for this domain.';
    }
    return 'No records found.';
  };

  return (
    <div className="flex-1 flex flex-col justify-between rounded-lg border border-default bg-surface-low overflow-hidden">
      <div>
      {/* 1. Sleek One-Click Domain Switcher Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3 px-3 sm:px-4 py-2.5 sm:py-3 bg-surface-lowest border-b border-default">
        <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar py-0.5">
          <span className="hidden sm:inline text-[11px] font-semibold text-fg-muted uppercase tracking-wider shrink-0 mr-1">
            Domain:
          </span>
          {allDomains.map((d) => {
            const isSelected = d.name === domain.name;
            return (
              <button
                key={d.id || d.name}
                type="button"
                onClick={() => {
                  onSelectDomain(d);
                  setCurrentPage(1);
                }}
                className={`flex items-center gap-1.5 sm:gap-2 rounded-sm px-2.5 sm:px-3 py-1.5 text-xs font-semibold transition-colors duration-100 shrink-0 cursor-pointer ${
                  isSelected && searchScope === 'current'
                    ? 'bg-fg-primary text-canvas'
                    : 'bg-surface-container border border-default text-fg-secondary hover:text-fg-primary hover:bg-surface-high'
                }`}
              >
                <Globe size={13} weight="duotone" className="shrink-0" />
                <span>{d.name}</span>
                {d.recordCount > 0 && (
                  <span
                    className={`rounded-sm px-1.5 py-0.2 text-[10px] font-mono tabular-nums ${
                      isSelected && searchScope === 'current'
                        ? 'bg-canvas/20 text-canvas font-bold'
                        : 'bg-surface-low text-fg-muted'
                    }`}
                  >
                    {d.recordCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Selected Domain Nameservers */}
        <div className="flex items-center gap-1.5 text-xs font-mono text-fg-muted shrink-0">
          <span className="text-[11px] text-fg-muted">NS:</span>
          <span className="rounded-sm bg-surface-container border border-default px-2 py-0.5 text-[11px] text-fg-secondary truncate select-all">
            {domain.nameServers?.[0] || 'Cloudflare DNS'}
          </span>
        </div>
      </div>

      {/* 2. Sub-Header: Categorized Tabs, Heuristic Search Bar, Scope Switcher, and Add Record */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-2.5 px-3 sm:px-4 py-2.5 bg-surface-low border-b border-default">
        {/* Left: Category Navigation Pills */}
        <div className="grid grid-cols-3 sm:flex items-center gap-1 p-1 rounded-md bg-surface-lowest border border-default w-full sm:w-auto shrink-0">
          <button
            type="button"
            onClick={() => {
              setActiveCategory('websites');
              setCurrentPage(1);
            }}
            className={`flex items-center justify-center gap-1.5 sm:gap-2 rounded-sm px-2 sm:px-3 py-1.5 text-xs font-semibold transition-colors duration-100 cursor-pointer min-w-0 ${
              activeCategory === 'websites'
                ? 'bg-fg-primary text-canvas'
                : 'text-fg-secondary hover:text-fg-primary hover:bg-surface-high'
            }`}
          >
            <Globe size={13} weight="duotone" className="shrink-0" />
            <span className="sm:hidden truncate">Websites</span>
            <span className="hidden sm:inline">Websites &amp; Subdomains</span>
            <span
              className={`rounded-sm px-1.5 py-0.2 text-[10px] font-mono tabular-nums shrink-0 ${
                activeCategory === 'websites'
                  ? 'bg-canvas/20 text-canvas'
                  : 'bg-surface-container text-fg-muted'
              }`}
            >
              {websiteRecords.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveCategory('mail');
              setCurrentPage(1);
            }}
            className={`flex items-center justify-center gap-1.5 sm:gap-2 rounded-sm px-2 sm:px-3 py-1.5 text-xs font-semibold transition-colors duration-100 cursor-pointer min-w-0 ${
              activeCategory === 'mail'
                ? 'bg-fg-primary text-canvas'
                : 'text-fg-secondary hover:text-fg-primary hover:bg-surface-high'
            }`}
          >
            <EnvelopeSimple size={13} weight="duotone" className="shrink-0" />
            <span className="sm:hidden truncate">Mail</span>
            <span className="hidden sm:inline">Mail &amp; Email Routing</span>
            <span
              className={`rounded-sm px-1.5 py-0.2 text-[10px] font-mono tabular-nums shrink-0 ${
                activeCategory === 'mail'
                  ? 'bg-canvas/20 text-canvas'
                  : 'bg-surface-container text-fg-muted'
              }`}
            >
              {mailRecords.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveCategory('all');
              setCurrentPage(1);
            }}
            className={`flex items-center justify-center gap-1.5 sm:gap-2 rounded-sm px-2 sm:px-3 py-1.5 text-xs font-semibold transition-colors duration-100 cursor-pointer min-w-0 ${
              activeCategory === 'all'
                ? 'bg-fg-primary text-canvas'
                : 'text-fg-secondary hover:text-fg-primary hover:bg-surface-high'
            }`}
          >
            <SquaresFour size={13} weight="duotone" className="shrink-0" />
            <span className="sm:hidden truncate">All</span>
            <span className="hidden sm:inline">All Records</span>
            <span
              className={`rounded-sm px-1.5 py-0.2 text-[10px] font-mono tabular-nums shrink-0 ${
                activeCategory === 'all'
                  ? 'bg-canvas/20 text-canvas'
                  : 'bg-surface-container text-fg-muted'
              }`}
            >
              {allFilteredRecords.length}
            </span>
          </button>
        </div>

        {/* Right: Heuristic Search & Scope Switcher & Add Record */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 flex-1 xl:max-w-xl xl:justify-end">
          {/* Heuristic Search Input */}
          <div className="relative flex-1 min-w-0 sm:min-w-[200px]">
            <MagnifyingGlass
              size={14}
              weight="bold"
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-fg-muted"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder={`Search (e.g. "rioanime", IP, host)...`}
              className="w-full rounded-lg border border-default bg-surface hover:bg-elevated/40 focus:border-focus focus:ring-1 focus:ring-accent-ring pl-8 pr-7 py-1.5 text-xs text-fg-primary placeholder:text-fg-muted transition-colors outline-hidden shadow-2xs"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setCurrentPage(1);
                }}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-fg-muted hover:text-fg-primary cursor-pointer p-0.5"
                title="Clear search"
              >
                <X size={12} weight="bold" />
              </button>
            )}
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto shrink-0">
            {/* Scope Selector: Active Domain vs All Domains */}
            <div
              className="grid grid-cols-2 sm:flex items-center p-0.5 rounded-lg bg-surface border border-subtle flex-1 sm:flex-initial min-w-0"
              title="Switch search scope between current domain or all domains"
            >
              <button
                type="button"
                onClick={() => {
                  setSearchScope('current');
                  setCurrentPage(1);
                }}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-all cursor-pointer truncate ${
                  searchScope === 'current'
                    ? 'bg-accent text-accent-fg shadow-2xs'
                    : 'text-fg-secondary hover:text-fg-primary hover:bg-elevated'
                }`}
              >
                <span className="truncate">{domain.name}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSearchScope('all');
                  setCurrentPage(1);
                }}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-all cursor-pointer flex items-center justify-center gap-1 min-w-0 ${
                  searchScope === 'all'
                    ? 'bg-accent text-accent-fg shadow-2xs'
                    : 'text-fg-secondary hover:text-fg-primary hover:bg-elevated'
                }`}
              >
                <Globe size={11} weight="duotone" className="shrink-0" />
                <span className="truncate">All Domains</span>
                {matchCountInOtherDomains > 0 && searchScope === 'current' && (
                  <span className="rounded-full bg-accent px-1 text-[9px] font-bold text-accent-fg shrink-0">
                    +{matchCountInOtherDomains}
                  </span>
                )}
              </button>
            </div>

            {/* Add Record button */}
            <button
              type="button"
              onClick={() =>
                onOpenCreateRecord(
                  undefined,
                  activeCategory === 'mail' ? 'MX' : 'A'
                )
              }
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-fg hover:opacity-90 transition-opacity cursor-pointer shadow-xs shrink-0"
            >
              <Plus size={14} weight="bold" />
              <span className="sm:hidden">Add</span>
              <span className="hidden sm:inline">Add Record</span>
            </button>
          </div>
        </div>
      </div>

      {/* 3. RECORDS LIST / TABLE (Measured for viewport-fitted pagination) */}
      <div ref={tableContainerRef}>
        {/* 3A. MOBILE DEDICATED RECORDS CARD LIST (< md) */}
      <div className="md:hidden divide-y divide-subtle">
        {isLoading && records.length === 0 ? (
          <div className="py-12 text-center text-xs text-fg-muted">
            Loading records from Cloudflare...
          </div>
        ) : paginatedRecords.length > 0 ? (
          paginatedRecords.map((record) => (
            <MobileRecordCard
              key={record.id || `${record.domainName}-${record.name}-${record.type}`}
              record={record}
              showDomainBadge={searchScope === 'all'}
              onEdit={onEditRecord}
              onDelete={onDeleteRecord}
            />
          ))
        ) : (
          <div className="py-10 text-center text-xs text-fg-muted">
            {renderEmptyState()}
          </div>
        )}
      </div>

      {/* 3B. DESKTOP CATEGORIZED RECORDS TABLE (md: and above) */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-default bg-elevated/50 text-[11px] font-semibold text-fg-muted uppercase tracking-wider">
              <th className="px-4 py-2.5">
                {activeCategory === 'mail' ? 'Mail Host / Address' : 'Subdomain / Hostname'}
              </th>
              <th className="px-4 py-2.5">Type</th>
              <th className="px-4 py-2.5">
                {activeCategory === 'mail' ? 'Destination Server / Policy' : 'Target Host / IP Address'}
              </th>
              <th className="px-4 py-2.5">Cloudflare Proxy</th>
              <th className="px-4 py-2.5">TTL</th>
              <th className="px-4 py-2.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {isLoading && records.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-12 text-center text-fg-muted">
                  Loading records from Cloudflare...
                </td>
              </tr>
            ) : paginatedRecords.length > 0 ? (
              paginatedRecords.map((record) => (
                <RecordRow
                  key={record.id || `${record.domainName}-${record.name}-${record.type}`}
                  record={record}
                  showDomainBadge={searchScope === 'all'}
                  onEdit={onEditRecord}
                  onDelete={onDeleteRecord}
                />
              ))
            ) : (
              <tr>
                <td colSpan={6} className="py-12 text-center text-fg-muted">
                  {renderEmptyState()}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      </div>

      {/* 4. Pagination Bar */}
      </div>
      <div>
      {allFilteredRecords.length > pageSize && (
        <div className="border-t border-default">
          <PaginationBar
            currentPage={safePage}
            totalItems={allFilteredRecords.length}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            itemLabel="records"
          />
        </div>
      )}

      {/* 5A. MOBILE COMPACT TELEMETRY FOOTER (< sm) */}
      <div className="sm:hidden grid grid-cols-4 gap-1 px-2.5 py-1.5 border-t border-default bg-elevated/25 text-xs text-fg-secondary">
        <div className="flex items-center justify-center gap-1 rounded-md bg-surface/70 border border-subtle px-1.5 py-1 min-w-0">
          <TreeStructure size={11} weight="duotone" className="text-blue-400 shrink-0" />
          <span className="truncate font-medium tabular-nums">{subdomainsCount} Sub</span>
        </div>
        <div className="flex items-center justify-center gap-1 rounded-md bg-surface/70 border border-subtle px-1.5 py-1 min-w-0">
          <CloudCheck size={11} weight="fill" className="text-amber-400 shrink-0" />
          <span className="truncate font-medium tabular-nums">{proxiedCount} CDN</span>
        </div>
        <div className="flex items-center justify-center gap-1 rounded-md bg-surface/70 border border-subtle px-1.5 py-1 min-w-0">
          <HardDrives size={11} weight="duotone" className="text-purple-400 shrink-0" />
          <span className="truncate font-medium tabular-nums">{targetPool.length} Rec</span>
        </div>
        <div className="flex items-center justify-center gap-1 rounded-md bg-surface/70 border border-subtle px-1.5 py-1 min-w-0 text-fg-muted">
          <ShieldCheck size={11} weight="duotone" className="text-emerald-400 shrink-0" />
          <span className="truncate font-medium">Edge</span>
        </div>
      </div>

      {/* 5B. DESKTOP SUMMARY TELEMETRY BAR (sm: and above) */}
      <div className="hidden sm:flex flex-wrap items-center justify-between gap-3 px-4 py-2 border-t border-default bg-elevated/25 text-[11px] text-fg-muted">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="inline-flex items-center gap-1.5 text-fg-secondary">
            <TreeStructure size={13} weight="duotone" className="text-blue-400" />
            <span>
              {subdomainsCount} custom website subdomains {searchScope === 'all' ? '(across all domains)' : ''}
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-fg-secondary">
            <CloudCheck size={13} weight="fill" className="text-amber-400" />
            <span>{proxiedCount} CDN proxied (SSL & DDoS protected)</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-fg-secondary">
            <HardDrives size={13} weight="duotone" className="text-purple-400" />
            <span>
              {targetPool.length} {searchScope === 'all' ? 'total records across all domains' : `Cloudflare records in ${domain.name}`}
            </span>
          </span>
        </div>

        <div className="flex items-center gap-1.5 text-fg-muted">
          <ShieldCheck size={13} weight="duotone" className="text-amber-400" />
          <span>
            {searchScope === 'all'
              ? `Cloudflare Edge Active for ${allDomains.length} domains`
              : `Cloudflare Edge Active for ${domain.name}`}
          </span>
        </div>
      </div>
      </div>
    </div>
  );
};
