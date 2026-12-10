import type { PasswordCredential } from '../../passwords/types/passwords.types';
import type { MailActivityItem } from '../types/mail-inbox.types';
import type { MailAccountItem } from '../types/mail.types';

export const UNLABELED_SERVICE_KEY = '__unlabeled__';

export type ServiceConfidenceState =
  | 'confirmed'
  | 'detected'
  | 'guessed'
  | 'unknown';

export type ServiceResolutionSource =
  | 'user_rule'
  | 'linked_password'
  | 'sender_domain'
  | 'keyword'
  | 'fallback_domain';

export interface ResolvedServiceTag {
  name: string;
  domain?: string;
  state: ServiceConfidenceState;
  source: ServiceResolutionSource;
  senderDomain?: string;
}

export interface UserServiceRule {
  id: string;
  matchType: 'sender' | 'account';
  matchValue: string;
  serviceName: string;
  domain?: string;
}

export interface CustomServiceDef {
  name: string;
  domain: string;
}

export interface AliasServiceResolution {
  primary: ResolvedServiceTag | null;
  extras: ResolvedServiceTag[];
  allServices: ResolvedServiceTag[];
  isUnlabeled: boolean;
}

const SERVICE_RULES_KEY = 'onevault.mail.service-rules.v1';
const CUSTOM_SERVICES_KEY = 'onevault.mail.custom-services.v1';

/** Canonical merge list: Facebook = Meta, OpenAI = ChatGPT, X = Twitter, Google = Gmail */
const CANONICAL_SERVICE_MAP: Record<string, string> = {
  meta: 'Facebook',
  facebook: 'Facebook',
  fb: 'Facebook',
  chatgpt: 'OpenAI',
  openai: 'OpenAI',
  twitter: 'X',
  x: 'X',
  gmail: 'Google',
  google: 'Google',
  youtube: 'Google',
  aws: 'Amazon',
};

export function canonicalizeServiceName(name: string): string {
  const clean = name.trim();
  const lower = clean.toLowerCase();
  return CANONICAL_SERVICE_MAP[lower] ?? clean;
}

export const KNOWN_SENDER_DOMAINS: Array<{
  domain: string;
  service: string;
}> = [
  { domain: 'google.com', service: 'Google' },
  { domain: 'accounts.google.com', service: 'Google' },
  { domain: 'gmail.com', service: 'Google' },
  { domain: 'github.com', service: 'GitHub' },
  { domain: 'spotify.com', service: 'Spotify' },
  { domain: 'facebook.com', service: 'Facebook' },
  { domain: 'facebookmail.com', service: 'Facebook' },
  { domain: 'meta.com', service: 'Facebook' },
  { domain: 'instagram.com', service: 'Instagram' },
  { domain: 'openai.com', service: 'OpenAI' },
  { domain: 'chatgpt.com', service: 'OpenAI' },
  { domain: 'dribbble.com', service: 'Dribbble' },
  { domain: 'oracle.com', service: 'Oracle' },
  { domain: 'discord.com', service: 'Discord' },
  { domain: 'amazon.com', service: 'Amazon' },
  { domain: 'netflix.com', service: 'Netflix' },
  { domain: 'apple.com', service: 'Apple' },
  { domain: 'microsoft.com', service: 'Microsoft' },
  { domain: 'live.com', service: 'Microsoft' },
  { domain: 'x.com', service: 'X' },
  { domain: 'twitter.com', service: 'X' },
  { domain: 'cloudflare.com', service: 'Cloudflare' },
  { domain: 'stripe.com', service: 'Stripe' },
  { domain: 'figma.com', service: 'Figma' },
  { domain: 'notion.so', service: 'Notion' },
  { domain: 'linear.app', service: 'Linear' },
  { domain: 'vercel.com', service: 'Vercel' },
  { domain: 'twitch.tv', service: 'Twitch' },
  { domain: 'steampowered.com', service: 'Steam' },
  { domain: 'reddit.com', service: 'Reddit' },
  { domain: 'linkedin.com', service: 'LinkedIn' },
  { domain: 'paypal.com', service: 'PayPal' },
];

export function loadServiceRules(): UserServiceRule[] {
  try {
    const raw = localStorage.getItem(SERVICE_RULES_KEY);
    return raw ? (JSON.parse(raw) as UserServiceRule[]) : [];
  } catch {
    return [];
  }
}

export function saveServiceRule(rule: UserServiceRule): UserServiceRule[] {
  const existing = loadServiceRules().filter(
    (r) =>
      !(
        r.matchType === rule.matchType &&
        r.matchValue.toLowerCase() === rule.matchValue.toLowerCase()
      )
  );
  const next = [
    { ...rule, serviceName: canonicalizeServiceName(rule.serviceName) },
    ...existing,
  ];
  try {
    localStorage.setItem(SERVICE_RULES_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}

export function loadCustomServices(): CustomServiceDef[] {
  try {
    const raw = localStorage.getItem(CUSTOM_SERVICES_KEY);
    return raw ? (JSON.parse(raw) as CustomServiceDef[]) : [];
  } catch {
    return [];
  }
}

export function saveCustomService(def: CustomServiceDef): CustomServiceDef[] {
  const cleanName = canonicalizeServiceName(def.name);
  const cleanDomain = def.domain.trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0];
  const existing = loadCustomServices().filter(
    (c) => c.name.toLowerCase() !== cleanName.toLowerCase()
  );
  const next = [{ name: cleanName, domain: cleanDomain }, ...existing];
  try {
    localStorage.setItem(CUSTOM_SERVICES_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}

export function extractSenderDomain(sender: string): string {
  const clean = (sender || '').trim().toLowerCase();
  const atIdx = clean.lastIndexOf('@');
  const host = atIdx >= 0 ? clean.slice(atIdx + 1).replace(/[>\s]/g, '') : clean;
  if (!host) return '';
  const parts = host.split('.').filter(Boolean);
  if (parts.length <= 2) return host;
  return parts.slice(-2).join('.');
}

function siteNameFromDomain(domainOrHost: string): string {
  const clean = domainOrHost
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('/')[0];
  const parts = clean.split('.').filter(Boolean);
  const base = parts.length >= 2 ? parts[parts.length - 2] : parts[0] || clean;
  return canonicalizeServiceName(base.charAt(0).toUpperCase() + base.slice(1));
}

function matchDomainList(
  host: string,
  customServices: CustomServiceDef[]
): { service: string; domain: string; isCustom: boolean } | null {
  const lower = host.toLowerCase();
  for (const c of customServices) {
    if (c.domain && (lower === c.domain || lower.endsWith(`.${c.domain}`))) {
      return { service: canonicalizeServiceName(c.name), domain: c.domain, isCustom: true };
    }
  }
  for (const entry of KNOWN_SENDER_DOMAINS) {
    if (lower === entry.domain || lower.endsWith(`.${entry.domain}`)) {
      return {
        service: canonicalizeServiceName(entry.service),
        domain: entry.domain,
        isCustom: false,
      };
    }
  }
  return null;
}

/**
 * Resolves a single activity item's service using the 4-state priority chain:
 * 1. User's own rules (Confirmed)
 * 2. Linked password entry domain (Confirmed)
 * 3. Known sender-domain list (Detected)
 * 4. Keywords in sender name/subject (Guessed)
 * 5. Fallback to sender's main domain (Unknown)
 */
export function resolveActivityService(
  item: MailActivityItem,
  linkedCredentials: PasswordCredential[],
  rules: UserServiceRule[],
  customServices: CustomServiceDef[]
): ResolvedServiceTag {
  const senderLower = (item.sender || '').toLowerCase();
  const senderDomain = extractSenderDomain(senderLower);
  const recipientLower = (item.recipientEmail || '').toLowerCase();

  // 1. User's own rules
  const senderRule = rules.find(
    (r) =>
      (r.matchType === 'sender' &&
        (r.matchValue.toLowerCase() === senderLower ||
          (senderDomain && r.matchValue.toLowerCase() === senderDomain))) ||
      (r.matchType === 'account' && r.matchValue.toLowerCase() === recipientLower)
  );
  if (senderRule) {
    return {
      name: canonicalizeServiceName(senderRule.serviceName),
      domain: senderRule.domain || senderDomain,
      state: 'confirmed',
      source: 'user_rule',
      senderDomain,
    };
  }

  // 2. Linked password entry domain
  if (linkedCredentials.length > 0) {
    const cred = linkedCredentials[0];
    const credDomain = cred.websiteUrl || cred.siteName;
    const matched = credDomain ? matchDomainList(credDomain, customServices) : null;
    const name = matched
      ? matched.service
      : canonicalizeServiceName(cred.siteName || siteNameFromDomain(credDomain));
    return {
      name,
      domain: matched?.domain || senderDomain,
      state: 'confirmed',
      source: 'linked_password',
      senderDomain,
    };
  }

  // 3. Known sender-domain list (resolving subdomains like alerts.spotify.com)
  const fullSenderHost = senderLower.includes('@')
    ? senderLower.split('@')[1].replace(/[>\s]/g, '')
    : senderLower;
  const domainMatch = matchDomainList(fullSenderHost, customServices);
  if (domainMatch) {
    return {
      name: domainMatch.service,
      domain: domainMatch.domain,
      state: domainMatch.isCustom ? 'confirmed' : 'detected',
      source: 'sender_domain',
      senderDomain,
    };
  }

  // 4. Keyword match in sender name or subject -> Guessed
  const hay = `${item.senderName} ${item.subject}`.toLowerCase();
  for (const entry of KNOWN_SENDER_DOMAINS) {
    const kw = entry.service.toLowerCase();
    if (kw.length >= 3 && new RegExp(`\\b${kw}\\b`, 'i').test(hay)) {
      return {
        name: canonicalizeServiceName(entry.service),
        domain: entry.domain,
        state: 'guessed',
        source: 'keyword',
        senderDomain,
      };
    }
  }

  // 5. Fallback to sender's domain as Unknown (never a random service)
  return {
    name: senderDomain || 'unknown',
    domain: senderDomain,
    state: 'unknown',
    source: 'fallback_domain',
    senderDomain,
  };
}

/**
 * Resolves all services associated with an alias:
 * - User account rule -> Confirmed
 * - Linked password entries -> Confirmed (e.g. Oracle)
 * - Services seen in inbound mail -> Detected / Guessed / Unknown (e.g. Dribbble)
 * - Note / localPart keyword -> Guessed
 */
export function resolveAliasServices(
  account: MailAccountItem,
  aliasActivities: MailActivityItem[],
  linkedCredentials: PasswordCredential[],
  rules: UserServiceRule[],
  customServices: CustomServiceDef[]
): AliasServiceResolution {
  const all: ResolvedServiceTag[] = [];
  const seenNames = new Set<string>();

  const pushUnique = (tag: ResolvedServiceTag) => {
    const key = tag.name.toLowerCase();
    if (!seenNames.has(key)) {
      seenNames.add(key);
      all.push(tag);
    }
  };

  // 1. User rule for this alias
  const accRule = rules.find(
    (r) =>
      r.matchType === 'account' &&
      r.matchValue.toLowerCase() === account.email.toLowerCase()
  );
  if (accRule) {
    pushUnique({
      name: canonicalizeServiceName(accRule.serviceName),
      domain: accRule.domain,
      state: 'confirmed',
      source: 'user_rule',
    });
  }

  // 2. Linked password entries (strongest signal)
  for (const cred of linkedCredentials) {
    const rawHost = cred.websiteUrl || cred.siteName;
    const matched = rawHost ? matchDomainList(rawHost, customServices) : null;
    const name = matched
      ? matched.service
      : canonicalizeServiceName(siteNameFromDomain(cred.siteName || rawHost));
    pushUnique({
      name,
      domain: matched?.domain,
      state: 'confirmed',
      source: 'linked_password',
    });
  }

  // 3. Mail seen in inbox/activity
  for (const item of aliasActivities) {
    const resolved = resolveActivityService(item, [], rules, customServices);
    pushUnique(resolved);
  }

  // 4. Note or localPart hint if nothing else found
  if (all.length === 0) {
    const hintText = `${account.note} ${account.localPart}`.toLowerCase();
    for (const entry of KNOWN_SENDER_DOMAINS) {
      const kw = entry.service.toLowerCase();
      if (kw.length >= 3 && hintText.includes(kw)) {
        pushUnique({
          name: canonicalizeServiceName(entry.service),
          domain: entry.domain,
          state: 'guessed',
          source: 'keyword',
        });
        break;
      }
    }
  }

  const primary = all[0] ?? null;
  const extras = all.slice(1);
  const isUnlabeled = !primary || primary.state === 'unknown';

  return {
    primary,
    extras,
    allServices: all,
    isUnlabeled,
  };
}

export function getAllKnownServiceNames(
  customServices: CustomServiceDef[]
): string[] {
  const set = new Set<string>();
  for (const entry of KNOWN_SENDER_DOMAINS) {
    set.add(canonicalizeServiceName(entry.service));
  }
  for (const c of customServices) {
    set.add(canonicalizeServiceName(c.name));
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}
