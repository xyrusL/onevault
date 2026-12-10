import type { CategoryCounts, DnsRecordCategory } from '../lib/dns-classification';
import type { MailHealthSummary } from '../lib/mail-health';

export type DnsRecordType =
  | 'A'
  | 'AAAA'
  | 'CAA'
  | 'CERT'
  | 'CNAME'
  | 'DNSKEY'
  | 'DS'
  | 'HTTPS'
  | 'LOC'
  | 'MX'
  | 'NAPTR'
  | 'NS'
  | 'OPENPGPKEY'
  | 'PTR'
  | 'SMIMEA'
  | 'SRV'
  | 'SSHFP'
  | 'SVCB'
  | 'TLSA'
  | 'TXT'
  | 'URI'
  | (string & {});

export interface DomainSummaryDto {
  id: string;
  name: string;
  status: string;
  nameServers: string[];
  recordCount: number;
  subdomainCount: number;
  counts?: CategoryCounts;
  fetchedAt?: string | null;
  source: 'cloudflare' | 'local';
  createdAt?: string;
}

export interface DomainRecordDto {
  id: string;
  domainName: string;
  zoneId?: string;
  subdomain: string;
  name: string;
  type: DnsRecordType;
  content: string;
  priority?: number;
  ttl: number;
  proxied: boolean;
  category: DnsRecordCategory;
  locked: boolean;
  lockReason?: string | null;
  comment?: string | null;
  cfRecordId?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface DomainRecordsResponseDto {
  records: DomainRecordDto[];
  counts: CategoryCounts;
  fetchedAt: string;
  mailHealth: MailHealthSummary;
  stale: boolean;
}

export interface DnsAuditEntryDto {
  id: string;
  createdAt: string;
  zoneName: string;
  recordId: string | null;
  recordName: string;
  recordType: string;
  action: 'create' | 'update' | 'delete';
  before: DomainRecordDto | null;
  after: DomainRecordDto | null;
  actor: string;
}

export interface CreateDomainInput {
  name: string;
}

export interface CreateRecordInput {
  subdomain: string;
  type: DnsRecordType;
  content: string;
  priority?: number;
  ttl?: number;
  proxied?: boolean;
  comment?: string;
}

export interface UpdateRecordInput {
  subdomain?: string;
  type?: DnsRecordType;
  content?: string;
  priority?: number;
  ttl?: number;
  proxied?: boolean;
  comment?: string;
}
