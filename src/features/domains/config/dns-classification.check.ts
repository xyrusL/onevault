import {
  classifyDnsRecord,
  computeCategoryCounts,
  verifyCategoryCountsInvariant,
} from './dns-classification.config.ts';

const SAMPLE_RECORDS = [
  { name: 'example.com', subdomain: '@', type: 'A', content: '203.0.113.10' },
  { name: 'www.example.com', subdomain: 'www', type: 'CNAME', content: 'example.com' },
  { name: 'api.example.com', subdomain: 'api', type: 'AAAA', content: '2001:db8::1' },
  { name: 'example.com', subdomain: '@', type: 'MX', content: 'mail.example.com' },
  { name: 'example.com', subdomain: '@', type: 'TXT', content: 'v=spf1 mx ~all' },
  { name: '_dmarc.example.com', subdomain: '_dmarc', type: 'TXT', content: 'v=DMARC1; p=quarantine;' },
  { name: 's1._domainkey.example.com', subdomain: 's1._domainkey', type: 'CNAME', content: 's1.dkim.example.net' },
  { name: 's2._domainkey.example.com', subdomain: 's2._domainkey', type: 'TXT', content: 'v=DKIM1; k=rsa; p=MIIBIjAN' },
  { name: 'example.com', subdomain: '@', type: 'TXT', content: 'site-verification=abc123' },
  { name: 'example.com', subdomain: '@', type: 'CAA', content: '0 issue "letsencrypt.org"' },
  { name: '_sip._tls.example.com', subdomain: '_sip._tls', type: 'SRV', content: '100 1 443 sip.example.com' },
  { name: 'sub.example.com', subdomain: 'sub', type: 'NS', content: 'ns1.example.net' },
];

const counts = computeCategoryCounts(SAMPLE_RECORDS);
const invariant = verifyCategoryCountsInvariant(SAMPLE_RECORDS, counts);

if (!invariant.ok) {
  throw new Error(`Invariant failed: ${invariant.reason}`);
}

const expected = { websites: 3, mail: 5, other: 4, total: 12 };
if (
  counts.websites !== expected.websites ||
  counts.mail !== expected.mail ||
  counts.other !== expected.other ||
  counts.total !== expected.total
) {
  throw new Error(
    `Unexpected counts: got ${JSON.stringify(counts)}, expected ${JSON.stringify(expected)}`
  );
}

for (const rec of SAMPLE_RECORDS) {
  const cat = classifyDnsRecord(rec);
  if (cat !== 'websites' && cat !== 'mail' && cat !== 'other') {
    throw new Error(`Invalid category ${cat} for ${rec.name}`);
  }
}

console.log('DNS classification invariant check passed:', counts);
