import type { CloudflareFirewallEvent } from '../types/dashboard.types';
import { resolveCountryGeo } from './flat-map-geo.utils';

export type FirewallActionKind =
  | 'block'
  | 'managed_challenge'
  | 'link_maze'
  | 'rate_limit'
  | 'allow';

export interface FirewallActionMeta {
  kind: FirewallActionKind;
  label: string;
  severity: 'High' | 'Medium' | 'Low';
  badgeClasses: string;
  hoverBorderClass: string;
  selectedBorderClass: string;
}

export function classifyFirewallAction(action?: string): FirewallActionMeta {
  const norm = (action || '').trim().toLowerCase();

  if (norm === 'block' || norm === 'drop' || norm === 'connection_close') {
    return {
      kind: 'block',
      label: norm === 'block' ? 'Blocked' : norm.replace(/_/g, ' '),
      severity: 'High',
      badgeClasses: 'bg-error-container/60 border-error/40 text-error',
      hoverBorderClass: 'hover:border-l-error',
      selectedBorderClass: 'border-l-error',
    };
  }

  if (norm.includes('maze')) {
    return {
      kind: 'link_maze',
      label: 'Link Maze',
      severity: 'Medium',
      badgeClasses: 'bg-on-secondary/50 border-secondary/40 text-secondary',
      hoverBorderClass: 'hover:border-l-secondary',
      selectedBorderClass: 'border-l-secondary',
    };
  }

  if (norm.includes('rate') || norm === 'ratelimit') {
    return {
      kind: 'rate_limit',
      label: 'Rate Limit',
      severity: 'Medium',
      badgeClasses: 'bg-on-tertiary/50 border-tertiary/40 text-tertiary',
      hoverBorderClass: 'hover:border-l-tertiary',
      selectedBorderClass: 'border-l-tertiary',
    };
  }

  if (
    norm === 'allow' ||
    norm === 'log' ||
    norm === 'skip' ||
    norm === 'bypass' ||
    norm === 'simulate'
  ) {
    return {
      kind: 'allow',
      label: norm.charAt(0).toUpperCase() + norm.slice(1),
      severity: 'Low',
      badgeClasses: 'bg-on-primary/50 border-primary/40 text-primary',
      hoverBorderClass: 'hover:border-l-primary',
      selectedBorderClass: 'border-l-primary',
    };
  }

  const formatted = norm
    ? norm
        .split(/[_-]+/)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ')
    : 'Challenge';

  return {
    kind: 'managed_challenge',
    label: formatted,
    severity: 'Medium',
    badgeClasses: 'bg-on-tertiary/50 border-tertiary/40 text-tertiary',
    hoverBorderClass: 'hover:border-l-tertiary',
    selectedBorderClass: 'border-l-tertiary',
  };
}

export function formatFirewallSourceLabel(source?: string): string {
  const s = (source || '').trim();
  if (!s) return 'Not recorded';
  const map: Record<string, string> = {
    waf: 'WAF',
    firewallManaged: 'WAF Managed Rules',
    firewallCustom: 'WAF Custom Rules',
    firewallrules: 'Firewall Rules',
    rateLimit: 'Rate Limit',
    ratelimit: 'Rate Limit',
    botFight: 'Bot Fight',
    bic: 'Browser Integrity',
    securitylevel: 'Security Level',
    uaBlock: 'User-Agent Block',
    ip: 'IP Access Rule',
    zoneLockdown: 'Zone Lockdown',
    l7ddos: 'L7 DDoS Shield',
    sanctions: 'Sanctions',
    apiShield: 'API Shield',
    mTLS: 'mTLS',
    linkMaze: 'AI Labyrinth',
  };
  if (map[s]) return map[s];
  return s
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function explainFirewallProtection(
  source?: string,
  action?: string
): string {
  const s = (source || '').trim().toLowerCase();
  if (s.includes('bot') || s.includes('bic')) {
    return 'Checks client headers and browser signals to stop automated or non-browser requests at the edge.';
  }
  if (s.includes('rate')) {
    return 'Limits repeated requests from a single client IP or fingerprint when traffic exceeds the rule threshold.';
  }
  if (s.includes('maze')) {
    return 'Redirects suspected scrapers into decoy link paths to slow down automated crawling without affecting real visitors.';
  }
  if (s.includes('ddos')) {
    return 'Absorbs volumetric and application-layer traffic spikes at the Cloudflare edge.';
  }
  if (s.includes('waf') || s.includes('firewall')) {
    return 'Inspects request paths, headers, and payloads against WAF and custom firewall rules.';
  }
  if (s === 'ip' || s.includes('lockdown')) {
    return 'Enforces IP, ASN, or country access rules before traffic reaches the origin.';
  }
  if (s.includes('uablock')) {
    return 'Blocks requests whose User-Agent matches a restricted client signature.';
  }
  const actNorm = (action || '').toLowerCase();
  if (actNorm.includes('challenge')) {
    return 'Verifies that the visitor is a real browser via an edge challenge before allowing access.';
  }
  return 'Evaluated incoming request telemetry at the Cloudflare edge and applied this security action.';
}

export function buildFirewallEventSummarySentence(
  evt: CloudflareFirewallEvent
): string {
  const actNorm = (evt.action || '').trim().toLowerCase();
  const sourceLabel = formatFirewallSourceLabel(evt.source);
  const hostPart = evt.host ? ` on ${evt.host}` : '';
  const pathPart = evt.path ? ` (${evt.path})` : '';

  let verbPhrase = `applied "${evt.action || 'mitigation'}" to this request`;
  if (actNorm === 'block' || actNorm === 'drop') {
    verbPhrase = 'blocked this request';
  } else if (actNorm === 'managed_challenge' || actNorm === 'managedchallenge') {
    verbPhrase = 'issued a managed challenge';
  } else if (actNorm === 'js_challenge' || actNorm === 'jschallenge') {
    verbPhrase = 'issued a JS challenge';
  } else if (actNorm.includes('challenge')) {
    verbPhrase = 'challenged this visitor';
  } else if (actNorm.includes('maze')) {
    verbPhrase = 'routed this crawler';
  } else if (actNorm === 'log' || actNorm === 'simulate') {
    verbPhrase = 'logged this request';
  } else if (actNorm === 'allow' || actNorm === 'skip' || actNorm === 'bypass') {
    verbPhrase = 'allowed this request';
  }

  const viaPart =
    sourceLabel !== 'Not recorded'
      ? actNorm.includes('maze')
        ? ` into ${sourceLabel}`
        : ` via ${sourceLabel}`
      : '';

  return `Cloudflare ${verbPhrase}${viaPart}${hostPart}${pathPart}.`;
}

export function formatMinutesAgo(isoDate: string): string {
  const t = new Date(isoDate).getTime();
  if (Number.isNaN(t)) return 'Not recorded';
  const diffSec = Math.max(0, Math.floor((Date.now() - t) / 1000));
  if (diffSec < 60) return 'just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins} ${mins === 1 ? 'minute' : 'minutes'} ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`;
  const days = Math.floor(hours / 24);
  return `${days} ${days === 1 ? 'day' : 'days'} ago`;
}

export function formatCountryWithFlag(countryCode?: string): {
  flag: string;
  label: string;
} {
  const code = (countryCode || '').trim().toUpperCase();
  if (!code || code === 'XX' || !/^[A-Z]{2}$/.test(code)) {
    return { flag: '', label: 'Not recorded' };
  }

  const flag = String.fromCodePoint(
    code.charCodeAt(0) + 127397,
    code.charCodeAt(1) + 127397
  );

  let name = '';
  try {
    const display = new Intl.DisplayNames(['en'], { type: 'region' });
    name = display.of(code) || '';
  } catch {
    name = '';
  }
  if (!name) {
    const geo = resolveCountryGeo(code);
    name = geo.name !== code ? geo.name : '';
  }

  return {
    flag,
    label: name ? `${name} (${code})` : code,
  };
}

export function inferClientTypeFromUserAgent(userAgent?: string): string {
  const ua = (userAgent || '').trim();
  if (!ua) return 'Not recorded';
  const lower = ua.toLowerCase();
  if (
    lower.includes('bot') ||
    lower.includes('crawler') ||
    lower.includes('spider') ||
    lower.includes('slurp') ||
    lower.includes('headless') ||
    lower.includes('playwright') ||
    lower.includes('puppeteer')
  ) {
    return 'Bot / Automated Crawler';
  }
  if (
    lower.includes('curl/') ||
    lower.includes('wget') ||
    lower.includes('python') ||
    lower.includes('go-http-client') ||
    lower.includes('axios') ||
    lower.includes('node-fetch') ||
    lower.includes('okhttp') ||
    lower.includes('postman')
  ) {
    return 'CLI / Script Client';
  }
  if (
    lower.includes('iphone') ||
    lower.includes('ipad') ||
    lower.includes('android') ||
    lower.includes('mobile')
  ) {
    return 'Mobile Browser';
  }
  if (
    lower.includes('mozilla/') ||
    lower.includes('chrome/') ||
    lower.includes('safari/') ||
    lower.includes('firefox/') ||
    lower.includes('edg/')
  ) {
    return 'Desktop Browser';
  }
  return 'HTTP Client';
}
