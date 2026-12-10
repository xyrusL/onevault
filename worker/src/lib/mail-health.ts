import {
  classifyDnsRecord,
  isDkimRecord,
  isDmarcRecord,
  isSpfRecord,
} from './dns-classification';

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

export interface MailHealthRecordInput {
  id: string;
  name: string;
  subdomain: string;
  type: string;
  content: string;
  priority?: number;
  locked?: boolean;
}

const IPV4_REGEX =
  /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
const IPV6_REGEX = /^([0-9a-fA-F]{0,4}:){2,7}[0-9a-fA-F]{0,4}$/;

function isIpAddress(value: string): boolean {
  const v = value.trim();
  return IPV4_REGEX.test(v) || IPV6_REGEX.test(v);
}

function mergeSpfRecords(contents: string[]): string {
  const seen = new Set<string>();
  const mechanisms: string[] = [];
  let qualifier = '~all';

  for (const raw of contents) {
    const tokens = raw.trim().split(/\s+/);
    for (const tok of tokens) {
      const lower = tok.toLowerCase();
      if (!tok || lower === 'v=spf1') continue;
      if (lower === '-all' || lower === '~all' || lower === '?all' || lower === '+all') {
        qualifier = lower;
        continue;
      }
      if (!seen.has(lower)) {
        seen.add(lower);
        mechanisms.push(tok);
      }
    }
  }

  return ['v=spf1', ...mechanisms, qualifier].join(' ');
}

export function computeMailHealth(
  domainName: string,
  records: ReadonlyArray<MailHealthRecordInput>
): MailHealthSummary {
  const zoneLower = domainName.toLowerCase();
  const mailRecords = records.filter((r) => classifyDnsRecord(r) === 'mail');
  const mailHosts = new Set(mailRecords.map((r) => r.name.toLowerCase()));

  const cnameNames = new Set(
    records
      .filter((r) => r.type.toUpperCase() === 'CNAME')
      .map((r) => r.name.toLowerCase())
  );

  // 1. Receiving (MX) — per-hostname validation; equal priorities are valid (load sharing)
  const mxRecords = records.filter((r) => r.type.toUpperCase() === 'MX');
  const mxHosts = new Set(mxRecords.map((r) => r.name.toLowerCase()));
  let receiving: MailCheckItem;

  if (mxRecords.length === 0) {
    receiving = {
      key: 'receiving',
      label: 'Receiving (MX)',
      status: 'missing',
      summary: 'No MX records found.',
      action: 'Add',
      recordIds: [],
    };
  } else if (mxRecords.every((r) => Boolean(r.locked))) {
    receiving = {
      key: 'receiving',
      label: 'Receiving (MX)',
      status: 'managed',
      summary: `${mxHosts.size} mail host${mxHosts.size > 1 ? 's' : ''}, ${mxRecords.length} MX record${mxRecords.length > 1 ? 's' : ''} managed by Cloudflare.`,
      action: 'View',
      recordIds: mxRecords.map((r) => r.id),
    };
  } else {
    const problemHosts = new Set<string>();
    const problemIds: string[] = [];
    const seenPerHost = new Map<string, Set<string>>();
    let problemReason = '';

    for (const mx of mxRecords) {
      const host = mx.name.toLowerCase();
      const target = mx.content.trim().replace(/\.$/, '').toLowerCase();
      const sig = `${target}::${mx.priority ?? 10}`;
      const hostSet = seenPerHost.get(host) ?? new Set<string>();

      const isDup = hostSet.has(sig);
      hostSet.add(sig);
      seenPerHost.set(host, hostSet);

      const isIp = isIpAddress(target);
      const isCname = cnameNames.has(target);

      if (!mx.locked && (isDup || isIp || isCname)) {
        problemHosts.add(mx.name);
        problemIds.push(mx.id);
        if (!problemReason) {
          problemReason = isDup
            ? `Duplicate identical MX record on ${mx.name}.`
            : isIp
              ? `MX target on ${mx.name} must be a hostname, not an IP address.`
              : `MX target on ${mx.name} points to a CNAME.`;
        }
      }
    }

    if (problemHosts.size > 0) {
      receiving = {
        key: 'receiving',
        label: 'Receiving (MX)',
        status: 'needs_attention',
        summary: problemReason,
        action: 'Fix',
        recordIds: problemIds,
        affectedHostnames: Array.from(problemHosts),
      };
    } else {
      receiving = {
        key: 'receiving',
        label: 'Receiving (MX)',
        status: 'good',
        summary: `${mxHosts.size} mail host${mxHosts.size > 1 ? 's' : ''}, ${mxRecords.length} MX record${mxRecords.length > 1 ? 's' : ''} configured.`,
        action: 'View',
        recordIds: mxRecords.map((r) => r.id),
      };
    }
  }

  // 2. SPF — evaluated per hostname; multiple hostnames each with 1 SPF is valid
  const spfRecords = records.filter((r) => isSpfRecord(r));
  const spfByHost = new Map<string, MailHealthRecordInput[]>();
  for (const r of spfRecords) {
    const key = r.name.toLowerCase();
    const list = spfByHost.get(key) || [];
    list.push(r);
    spfByHost.set(key, list);
  }

  let spf: MailCheckItem;
  if (spfRecords.length === 0) {
    spf = {
      key: 'spf',
      label: 'SPF',
      status: 'missing',
      summary: 'No SPF record found.',
      action: 'Add',
      recordIds: [],
    };
  } else if (spfRecords.every((r) => Boolean(r.locked))) {
    spf = {
      key: 'spf',
      label: 'SPF',
      status: 'managed',
      summary: 'SPF policy managed by Cloudflare.',
      action: 'View',
      recordIds: spfRecords.map((r) => r.id),
    };
  } else {
    const duplicateHosts: string[] = [];
    const duplicateIds: string[] = [];
    let firstDupRecords: MailHealthRecordInput[] = [];

    for (const [, list] of spfByHost.entries()) {
      if (list.length > 1 && list.some((r) => !r.locked)) {
        duplicateHosts.push(list[0].name);
        duplicateIds.push(...list.map((r) => r.id));
        if (firstDupRecords.length === 0) {
          firstDupRecords = list;
        }
      }
    }

    if (duplicateHosts.length > 0) {
      const merged = mergeSpfRecords(firstDupRecords.map((r) => r.content));
      spf = {
        key: 'spf',
        label: 'SPF',
        status: 'needs_attention',
        summary: `Multiple SPF records on ${duplicateHosts.join(', ')}.`,
        action: 'Fix',
        recordIds: duplicateIds,
        affectedHostnames: duplicateHosts,
        suggestedFix: {
          subdomain: firstDupRecords[0].subdomain || '@',
          type: 'TXT',
          content: merged,
        },
      };
    } else {
      spf = {
        key: 'spf',
        label: 'SPF',
        status: 'good',
        summary: `${spfByHost.size} hostname${spfByHost.size > 1 ? 's have' : ' has'} a single valid SPF record.`,
        action: 'View',
        recordIds: spfRecords.map((r) => r.id),
      };
    }
  }

  // 3. DKIM — Good if at least one selector exists; Missing is Info (not warning)
  const dkimRecords = records.filter((r) => isDkimRecord(r));
  let dkim: MailCheckItem;
  if (dkimRecords.length === 0) {
    dkim = {
      key: 'dkim',
      label: 'DKIM',
      status: 'info',
      summary: 'No DKIM selectors found.',
      action: 'Add',
      recordIds: [],
    };
  } else if (dkimRecords.every((r) => Boolean(r.locked))) {
    dkim = {
      key: 'dkim',
      label: 'DKIM',
      status: 'managed',
      summary: `${dkimRecords.length} DKIM selector${dkimRecords.length > 1 ? 's' : ''} managed by Cloudflare.`,
      action: 'View',
      recordIds: dkimRecords.map((r) => r.id),
    };
  } else {
    dkim = {
      key: 'dkim',
      label: 'DKIM',
      status: 'good',
      summary: `${dkimRecords.length} DKIM selector${dkimRecords.length > 1 ? 's' : ''} configured.`,
      action: 'View',
      recordIds: dkimRecords.map((r) => r.id),
    };
  }

  // 4. DMARC — evaluated at zone root _dmarc.<domain>; subdomains inherit root policy
  const rootDmarcName = `_dmarc.${zoneLower}`;
  const dmarcRecords = records.filter(
    (r) => isDmarcRecord(r) && r.name.toLowerCase() === rootDmarcName
  );
  let dmarc: MailCheckItem;

  if (dmarcRecords.length === 0) {
    dmarc = {
      key: 'dmarc',
      label: 'DMARC',
      status: 'missing',
      summary: 'No _dmarc record at zone root.',
      action: 'Add',
      recordIds: [],
    };
  } else if (dmarcRecords.every((r) => Boolean(r.locked))) {
    dmarc = {
      key: 'dmarc',
      label: 'DMARC',
      status: 'managed',
      summary: 'DMARC policy managed by Cloudflare.',
      action: 'View',
      recordIds: dmarcRecords.map((r) => r.id),
    };
  } else {
    const primary = dmarcRecords[0];
    const policyMatch = primary.content.toLowerCase().match(/\bp\s*=\s*(none|quarantine|reject)\b/);
    const policy = policyMatch?.[1];
    if (policy === 'quarantine' || policy === 'reject') {
      dmarc = {
        key: 'dmarc',
        label: 'DMARC',
        status: 'good',
        summary: `Root DMARC policy active (p=${policy}).`,
        action: 'View',
        recordIds: dmarcRecords.map((r) => r.id),
      };
    } else if (policy === 'none') {
      dmarc = {
        key: 'dmarc',
        label: 'DMARC',
        status: 'info',
        summary: 'Monitoring only (p=none).',
        action: 'Fix',
        recordIds: dmarcRecords.map((r) => r.id),
        suggestedFix: {
          subdomain: '_dmarc',
          type: 'TXT',
          content: primary.content.replace(/\bp\s*=\s*none\b/i, 'p=quarantine'),
        },
      };
    } else {
      dmarc = {
        key: 'dmarc',
        label: 'DMARC',
        status: 'needs_attention',
        summary: 'DMARC record is missing a valid p= policy.',
        action: 'Fix',
        recordIds: dmarcRecords.map((r) => r.id),
      };
    }
  }

  const statuses = [receiving.status, spf.status, dkim.status, dmarc.status];
  let overallStatus: MailCheckStatus = 'good';
  if (statuses.includes('missing')) overallStatus = 'missing';
  else if (statuses.includes('needs_attention')) overallStatus = 'needs_attention';
  else if (statuses.includes('info')) overallStatus = 'info';
  else if (statuses.every((s) => s === 'managed')) overallStatus = 'managed';

  return {
    domainName,
    hostCount: mailHosts.size,
    recordCount: mailRecords.length,
    checks: { receiving, spf, dkim, dmarc },
    overallStatus,
  };
}
