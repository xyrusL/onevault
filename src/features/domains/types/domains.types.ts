import type { CategoryCounts, DnsRecordCategory } from '../config/dns-classification.config';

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

export interface DomainItem {
  id: string;
  name: string;
  status: string;
  nameServers: string[];
  recordCount: number;
  subdomainCount: number;
  counts?: CategoryCounts;
  fetchedAt?: string | null;
  dnssecStatus?: string | null;
  source: 'cloudflare' | 'local';
  createdAt?: string;
}

export interface DomainRecordItem {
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
  category?: DnsRecordCategory;
  locked?: boolean;
  lockReason?: string | null;
  comment?: string | null;
  cfRecordId?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export type MailCheckStatus = 'good' | 'info' | 'needs_attention' | 'missing' | 'managed';

export interface MailCheckSuggestedFix {
  subdomain: string;
  type: string;
  content: string;
  priority?: number;
}

export interface MailCheckItem {
  key: 'receiving' | 'spf' | 'dkim' | 'dmarc';
  label: string;
  status: MailCheckStatus;
  summary: string;
  action: 'View' | 'Fix' | 'Add' | null;
  recordIds: string[];
  affectedHostnames?: string[];
  suggestedFix?: MailCheckSuggestedFix;
}

export interface MailHealthSummary {
  domainName: string;
  hostCount: number;
  recordCount: number;
  checks: {
    receiving: MailCheckItem;
    spf: MailCheckItem;
    dkim: MailCheckItem;
    dmarc: MailCheckItem;
  };
  overallStatus: MailCheckStatus;
}

export interface DomainRecordsResponse {
  records: DomainRecordItem[];
  counts: CategoryCounts;
  fetchedAt: string;
  mailHealth: MailHealthSummary;
  stale: boolean;
}

export interface DnsAuditEntry {
  id: string;
  createdAt: string;
  zoneName: string;
  recordId: string | null;
  recordName: string;
  recordType: string;
  action: 'create' | 'update' | 'delete';
  before: DomainRecordItem | null;
  after: DomainRecordItem | null;
  actor: string;
}

export interface CreateDomainPayload {
  name: string;
}

export interface CreateRecordPayload {
  subdomain: string;
  type: DnsRecordType;
  content: string;
  priority?: number;
  ttl?: number;
  proxied?: boolean;
  comment?: string;
}

export interface UpdateRecordPayload {
  subdomain?: string;
  type?: DnsRecordType;
  content?: string;
  priority?: number;
  ttl?: number;
  proxied?: boolean;
  comment?: string;
}
