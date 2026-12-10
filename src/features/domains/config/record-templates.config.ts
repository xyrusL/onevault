import type { DnsRecordType } from '../types/domains.types';

export const RECORD_TYPE_DESCRIPTIONS: Record<string, string> = {
  A: 'Points a name to an IPv4 address.',
  AAAA: 'Points a name to an IPv6 address.',
  CNAME: 'Makes a name an alias of another name.',
  MX: 'Says which mail server receives email for a name.',
  TXT: 'Stores text, such as SPF, DMARC, DKIM or ownership checks.',
  NS: 'Hands a name over to other nameservers.',
  SRV: 'Points a service to a host and port.',
  CAA: 'Says which authorities may issue certificates.',
};

export interface RecordTemplate {
  id: 'website' | 'mx' | 'spf' | 'dmarc' | 'txt';
  label: string;
  type: DnsRecordType;
  subdomain: string;
  content: string;
  priority?: number;
  proxied: boolean;
  hint: string;
}

/**
 * Generic, vendor-neutral DNS record templates.
 */
export const RECORD_TEMPLATES: RecordTemplate[] = [
  {
    id: 'website',
    label: 'Website',
    type: 'A',
    subdomain: '@',
    content: '',
    proxied: true,
    hint: 'Enter your web server IPv4 address.',
  },
  {
    id: 'mx',
    label: 'Receive mail (MX)',
    type: 'MX',
    subdomain: '@',
    content: '',
    priority: 10,
    proxied: false,
    hint: 'Enter the mail server hostname (for example mail.example.com).',
  },
  {
    id: 'spf',
    label: 'SPF',
    type: 'TXT',
    subdomain: '@',
    content: 'v=spf1 mx ~all',
    proxied: false,
    hint: 'Authorize sending servers with a single v=spf1 record.',
  },
  {
    id: 'dmarc',
    label: 'DMARC',
    type: 'TXT',
    subdomain: '_dmarc',
    content: 'v=DMARC1; p=quarantine;',
    proxied: false,
    hint: 'Set policy for unauthenticated mail at _dmarc.',
  },
  {
    id: 'txt',
    label: 'Text record',
    type: 'TXT',
    subdomain: '@',
    content: '',
    proxied: false,
    hint: 'Enter verification or configuration text.',
  },
];
