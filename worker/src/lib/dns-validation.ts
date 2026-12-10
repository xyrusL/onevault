export interface DnsRecordValidationInput {
  domainName: string;
  subdomain: string;
  type: string;
  content: string;
  priority?: number;
  ttl?: number;
  proxied?: boolean;
  comment?: string | null;
  recordId?: string;
}

export interface ExistingRecordForValidation {
  id: string;
  name: string;
  subdomain: string;
  type: string;
  content: string;
  priority?: number;
}

export interface DnsValidationResult {
  valid: boolean;
  fieldErrors: Record<string, string>;
  warnings: string[];
  sanitizedComment: string | null;
  normalizedSubdomain: string;
  fullName: string;
}

const IPV4_REGEX =
  /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;

// Pragmatic IPv6 check (full, compressed ::, v4-mapped)
const IPV6_REGEX =
  /^(([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:)|::(ffff(:0{1,4}){0,1}:){0,1}((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9]))$/;

const HOSTNAME_LABEL_REGEX = /^[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?$/i;

export function isValidIpv4(value: string): boolean {
  return IPV4_REGEX.test(value.trim());
}

export function isValidIpv6(value: string): boolean {
  return IPV6_REGEX.test(value.trim());
}

export function isValidHostname(value: string, allowWildcard = false): boolean {
  const cleaned = value.trim().replace(/\.$/, '');
  if (!cleaned || cleaned.length > 253) return false;
  if (cleaned === '@') return false;
  const labels = cleaned.split('.');
  if (labels.length < 2 && !allowWildcard) return false;
  return labels.every((label, index) => {
    if (allowWildcard && index === 0 && label === '*') return true;
    return HOSTNAME_LABEL_REGEX.test(label);
  });
}

export function isValidSubdomainInput(subdomain: string): boolean {
  const s = subdomain.trim();
  if (!s || s === '@') return true;
  if (s.length > 253) return false;
  const labels = s.split('.');
  return labels.every((label, idx) => {
    if (idx === 0 && label === '*') return true;
    return HOSTNAME_LABEL_REGEX.test(label);
  });
}

export function sanitizeComment(comment?: string | null): string | null {
  if (!comment) return null;
  const cleaned = comment.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 200);
  return cleaned.length > 0 ? cleaned : null;
}

export function normalizeSubdomain(subdomain: string, domainName: string): string {
  const cleanDomain = domainName.trim().toLowerCase();
  let sub = (subdomain || '@').trim().toLowerCase();
  if (!sub || sub === '@' || sub === cleanDomain) return '@';
  if (sub.endsWith(`.${cleanDomain}`)) {
    sub = sub.slice(0, sub.length - cleanDomain.length - 1) || '@';
  }
  return sub;
}

export function validateDnsRecord(
  input: DnsRecordValidationInput,
  existingRecords: ExistingRecordForValidation[] = []
): DnsValidationResult {
  const fieldErrors: Record<string, string> = {};
  const warnings: string[] = [];

  const domainName = input.domainName.trim().toLowerCase();
  const normalizedSubdomain = normalizeSubdomain(input.subdomain, domainName);
  const fullName =
    normalizedSubdomain === '@' ? domainName : `${normalizedSubdomain}.${domainName}`;
  const type = (input.type || '').toUpperCase().trim();
  const content = (input.content || '').trim();
  const sanitizedComment = sanitizeComment(input.comment);

  if (!type) {
    fieldErrors.type = 'Record type is required.';
  }

  if (!isValidSubdomainInput(normalizedSubdomain)) {
    fieldErrors.subdomain = 'Enter a valid subdomain (letters, numbers, hyphens, underscores, or @ for root).';
  }

  if (!content) {
    fieldErrors.content =
      type === 'MX'
        ? 'Mail server is required.'
        : type === 'A' || type === 'AAAA'
          ? 'IP address is required.'
          : type === 'CNAME'
            ? 'Target hostname is required.'
            : 'Record value is required.';
  } else {
    if (type === 'A' && !isValidIpv4(content)) {
      fieldErrors.content = 'Enter a valid IPv4 address (for example 203.0.113.10).';
    } else if (type === 'AAAA' && !isValidIpv6(content)) {
      fieldErrors.content = 'Enter a valid IPv6 address (for example 2001:db8::1).';
    } else if (type === 'CNAME') {
      if (isValidIpv4(content) || isValidIpv6(content)) {
        fieldErrors.content = 'CNAME target must be a hostname, not an IP address.';
      } else if (!isValidHostname(content)) {
        fieldErrors.content = 'Enter a valid target hostname (for example app.example.com).';
      }
    } else if (type === 'MX') {
      if (isValidIpv4(content) || isValidIpv6(content)) {
        fieldErrors.content = 'Mail server must be a hostname, not an IP address.';
      } else if (!isValidHostname(content)) {
        fieldErrors.content = 'Enter a valid mail server hostname (for example mail.example.com).';
      } else {
        // Check if target points to a CNAME in the same zone
        const targetLower = content.replace(/\.$/, '').toLowerCase();
        const targetIsCname = existingRecords.some(
          (r) =>
            r.id !== input.recordId &&
            r.type.toUpperCase() === 'CNAME' &&
            r.name.toLowerCase() === targetLower
        );
        if (targetIsCname) {
          fieldErrors.content = 'MX target cannot point to a CNAME record.';
        }
      }
    } else if (type === 'TXT') {
      if (content.length > 2048) {
        fieldErrors.content = 'TXT record content exceeds the 2048-character limit.';
      }
    }
  }

  if (type === 'MX') {
    const p = input.priority;
    if (p === undefined || p === null || Number.isNaN(Number(p)) || !Number.isInteger(Number(p))) {
      fieldErrors.priority = 'Priority is required (whole number between 0 and 65535).';
    } else if (Number(p) < 0 || Number(p) > 65535) {
      fieldErrors.priority = 'Priority must be between 0 and 65535.';
    }
  }

  // CNAME conflicts: not allowed at root or next to other records of the same name
  const othersAtSameName = existingRecords.filter(
    (r) => r.id !== input.recordId && r.name.toLowerCase() === fullName
  );
  if (type === 'CNAME') {
    if (normalizedSubdomain === '@') {
      fieldErrors.subdomain = 'CNAME is not allowed at the root domain (@). Use A, AAAA, or another name.';
    } else if (othersAtSameName.length > 0) {
      fieldErrors.subdomain = `CNAME cannot share "${fullName}" with existing ${othersAtSameName[0].type} records.`;
    }
  } else if (othersAtSameName.some((r) => r.type.toUpperCase() === 'CNAME')) {
    fieldErrors.subdomain = `Cannot add ${type} at "${fullName}" because a CNAME record already exists there.`;
  }

  // Duplicate record detection
  const duplicate = existingRecords.find(
    (r) =>
      r.id !== input.recordId &&
      r.name.toLowerCase() === fullName &&
      r.type.toUpperCase() === type &&
      r.content.trim().toLowerCase() === content.toLowerCase() &&
      (type !== 'MX' || (r.priority ?? 10) === (input.priority ?? 10))
  );
  if (duplicate) {
    fieldErrors.content = 'An identical DNS record already exists for this name.';
  }

  // Non-blocking warnings
  if (
    type === 'TXT' &&
    content.toLowerCase().includes('v=spf1') &&
    othersAtSameName.some(
      (r) => r.type.toUpperCase() === 'TXT' && r.content.toLowerCase().includes('v=spf1')
    )
  ) {
    warnings.push(
      'Another SPF (v=spf1) record already exists for this name. Multiple SPF records can break email delivery.'
    );
  }

  if (input.ttl !== undefined && input.ttl !== 1 && input.ttl < 120) {
    warnings.push('Low TTL (< 2 min) increases DNS query volume.');
  }

  if ((type === 'A' || type === 'AAAA' || type === 'CNAME') && input.proxied === false) {
    warnings.push('DNS only exposes your origin IP directly instead of proxying through Cloudflare.');
  }

  return {
    valid: Object.keys(fieldErrors).length === 0,
    fieldErrors,
    warnings,
    sanitizedComment,
    normalizedSubdomain,
    fullName,
  };
}
