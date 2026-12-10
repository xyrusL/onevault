import type { DomainRecordItem } from '../types/domains.types';

export type DnsRecordCategory = 'websites' | 'mail' | 'other';

export interface ClassifiableRecord {
  name: string;
  subdomain?: string;
  type: string;
  content: string;
}

/**
 * Standards-based SPF recognizer: TXT whose value starts with `v=spf1`.
 */
export function isSpfRecord(record: ClassifiableRecord): boolean {
  const type = (record.type || '').toUpperCase().trim();
  if (type !== 'TXT') return false;
  return (record.content || '').trim().toLowerCase().startsWith('v=spf1');
}

/**
 * Standards-based DMARC recognizer: TXT at `_dmarc` whose value starts with `v=DMARC1`.
 */
export function isDmarcRecord(record: ClassifiableRecord): boolean {
  const type = (record.type || '').toUpperCase().trim();
  if (type !== 'TXT') return false;
  const name = (record.name || '').trim().toLowerCase();
  const sub = (record.subdomain || '').trim().toLowerCase();
  const isDmarcName =
    sub === '_dmarc' ||
    sub.startsWith('_dmarc.') ||
    name === '_dmarc' ||
    name.startsWith('_dmarc.');
  if (!isDmarcName) return false;
  return (record.content || '').trim().toLowerCase().startsWith('v=dmarc1');
}

/**
 * Standards-based DKIM recognizer: TXT or CNAME whose name contains `_domainkey`.
 */
export function isDkimRecord(record: ClassifiableRecord): boolean {
  const type = (record.type || '').toUpperCase().trim();
  if (type !== 'TXT' && type !== 'CNAME') return false;
  const name = (record.name || '').toLowerCase();
  const sub = (record.subdomain || '').toLowerCase();
  return name.includes('_domainkey') || sub.includes('_domainkey');
}

/**
 * Single source of truth for DNS record classification using DNS standards only:
 * - Mail: MX, SPF (TXT v=spf1), DMARC (TXT _dmarc v=DMARC1), DKIM (TXT/CNAME *_domainkey*)
 * - Websites: A, AAAA, and CNAME (excluding DKIM CNAMEs)
 * - Other: everything else (other TXT, NS, SRV, CAA, etc.)
 */
export function classifyDnsRecord(record: ClassifiableRecord): DnsRecordCategory {
  const type = (record.type || '').toUpperCase().trim();

  if (
    type === 'MX' ||
    isSpfRecord(record) ||
    isDmarcRecord(record) ||
    isDkimRecord(record)
  ) {
    return 'mail';
  }

  if (type === 'A' || type === 'AAAA' || type === 'CNAME') {
    return 'websites';
  }

  return 'other';
}

export interface CategoryCounts {
  websites: number;
  mail: number;
  other: number;
  total: number;
}

export function computeCategoryCounts(
  records: ReadonlyArray<Pick<DomainRecordItem, 'name' | 'subdomain' | 'type' | 'content'>>
): CategoryCounts {
  let websites = 0;
  let mail = 0;
  let other = 0;

  for (const r of records) {
    const cat = classifyDnsRecord(r);
    if (cat === 'websites') websites += 1;
    else if (cat === 'mail') mail += 1;
    else other += 1;
  }

  return {
    websites,
    mail,
    other,
    total: records.length,
  };
}

export function verifyCategoryCountsInvariant(
  records: ReadonlyArray<Pick<DomainRecordItem, 'name' | 'subdomain' | 'type' | 'content'>>,
  counts: CategoryCounts
): { ok: boolean; reason?: string } {
  const sum = counts.websites + counts.mail + counts.other;
  if (sum !== counts.total) {
    return {
      ok: false,
      reason: `Category sum (${counts.websites} + ${counts.mail} + ${counts.other} = ${sum}) does not equal total (${counts.total}).`,
    };
  }
  if (counts.total !== records.length) {
    return {
      ok: false,
      reason: `Counts total (${counts.total}) does not equal record list length (${records.length}).`,
    };
  }
  return { ok: true };
}
