import type { PasswordCredential } from '../../passwords/types/passwords.types';
import type { MailActivityItem } from '../types/mail-inbox.types';
import {
  isVaultDestination,
  type ForwardTarget,
  type MailAccountItem,
  type MailAliasControl,
} from '../types/mail.types';

export type MailActivityCategory =
  | 'login-code'
  | 'security-alert'
  | 'order'
  | 'marketing'
  | 'general';

export interface MailActivityClassification {
  category: MailActivityCategory;
  label: string;
  otpCode?: string;
}

export interface GroupedMailActivity {
  key: string;
  primary: MailActivityItem;
  duplicateCount: number;
  allIds: string[];
  hasUnread: boolean;
  classification: MailActivityClassification;
}

export type AliasLifecycleStatus = 'active' | 'paused' | 'dormant';

export interface DomainAccent {
  isSubdomain: boolean;
  dot: string;
  border: string;
  text: string;
  pill: string;
}

const DOMAIN_COLOR_PALETTE: ReadonlyArray<Omit<DomainAccent, 'isSubdomain'>> = [
  {
    dot: 'bg-emerald-400',
    border: 'border-l-emerald-400',
    text: 'text-emerald-400',
    pill: 'bg-emerald-500/12 border-emerald-500/30 text-emerald-300',
  },
  {
    dot: 'bg-cyan-400',
    border: 'border-l-cyan-400',
    text: 'text-cyan-400',
    pill: 'bg-cyan-500/12 border-cyan-500/30 text-cyan-300',
  },
  {
    dot: 'bg-violet-400',
    border: 'border-l-violet-400',
    text: 'text-violet-400',
    pill: 'bg-violet-500/12 border-violet-500/30 text-violet-300',
  },
  {
    dot: 'bg-pink-400',
    border: 'border-l-pink-400',
    text: 'text-pink-400',
    pill: 'bg-pink-500/12 border-pink-500/30 text-pink-300',
  },
  {
    dot: 'bg-sky-400',
    border: 'border-l-sky-400',
    text: 'text-sky-400',
    pill: 'bg-sky-500/12 border-sky-500/30 text-sky-300',
  },
  {
    dot: 'bg-indigo-400',
    border: 'border-l-indigo-400',
    text: 'text-indigo-400',
    pill: 'bg-indigo-500/12 border-indigo-500/30 text-indigo-300',
  },
  {
    dot: 'bg-teal-400',
    border: 'border-l-teal-400',
    text: 'text-teal-400',
    pill: 'bg-teal-500/12 border-teal-500/30 text-teal-300',
  },
  {
    dot: 'bg-fuchsia-400',
    border: 'border-l-fuchsia-400',
    text: 'text-fuchsia-400',
    pill: 'bg-fuchsia-500/12 border-fuchsia-500/30 text-fuchsia-300',
  },
  {
    dot: 'bg-blue-400',
    border: 'border-l-blue-400',
    text: 'text-blue-400',
    pill: 'bg-blue-500/12 border-blue-500/30 text-blue-300',
  },
  {
    dot: 'bg-purple-400',
    border: 'border-l-purple-400',
    text: 'text-purple-400',
    pill: 'bg-purple-500/12 border-purple-500/30 text-purple-300',
  },
  {
    dot: 'bg-rose-400',
    border: 'border-l-rose-400',
    text: 'text-rose-400',
    pill: 'bg-rose-500/12 border-rose-500/30 text-rose-300',
  },
];

function fnv1aHash(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function hashPaletteIndex(domain: string): number {
  const hash = fnv1aHash(domain);
  const ratio = ((hash * 0.618033988749895) % 1 + 1) % 1;
  return Math.floor(ratio * DOMAIN_COLOR_PALETTE.length) % DOMAIN_COLOR_PALETTE.length;
}

/**
 * Deterministic auto-color label resolver for root domains and subdomains.
 * Ensures subdomains never collide with their parent root domain's color.
 */
export function getDomainAccent(domain: string): DomainAccent {
  const normalized = domain.toLowerCase().trim();
  const parts = normalized.split('.').filter(Boolean);
  const isSubdomain = parts.length > 2;
  const rootDomain = isSubdomain ? parts.slice(-2).join('.') : normalized;

  let idx = hashPaletteIndex(normalized);
  if (isSubdomain) {
    const rootIdx = hashPaletteIndex(rootDomain);
    if (idx === rootIdx) {
      idx = (idx + 3) % DOMAIN_COLOR_PALETTE.length;
    }
  }

  return {
    isSubdomain,
    ...DOMAIN_COLOR_PALETTE[idx],
  };
}

/**
 * Zero-knowledge client-side email classification based strictly on subject & sender metadata.
 */
export function classifyMailActivity(
  item: MailActivityItem
): MailActivityClassification {
  const subject = item.subject || '';
  const lower = subject.toLowerCase();
  const senderLower = `${item.senderName} ${item.sender}`.toLowerCase();

  // Extract 4-8 digit OTP/verification code if present in subject/snippet
  const combinedForCode = `${subject} ${item.snippet || ''}`;
  const codeMatch = combinedForCode.match(/\b(\d{4,8})\b/);
  const looksLikeOtp =
    /code|otp|verify|verification|passcode|pin|2fa|two-factor|login|sign[- ]?in|confirm/i.test(
      combinedForCode
    );

  if (
    /security alert|suspicious|new sign-in|new login|password changed|unauthorized|breach|unusual activity|verify your identity/i.test(
      lower
    )
  ) {
    return { category: 'security-alert', label: 'Security alert' };
  }

  if (looksLikeOtp) {
    return {
      category: 'login-code',
      label: 'Login code',
      otpCode: codeMatch?.[1],
    };
  }

  if (
    /order|receipt|invoice|shipped|shipment|tracking|delivery|payment|billing|subscription|refund/i.test(
      lower
    )
  ) {
    return { category: 'order', label: 'Order' };
  }

  if (
    /promo|sale|discount|offer|off\b|newsletter|digest|deals|weekly|marketing|unsubscribe|welcome to/i.test(
      lower
    ) ||
    /newsletter|promo|marketing/i.test(senderLower)
  ) {
    return { category: 'marketing', label: 'Marketing' };
  }

  return { category: 'general', label: 'Message' };
}

/**
 * Groups duplicate activity items (same recipient + normalized subject within 24h).
 */
export function groupMailActivities(
  items: MailActivityItem[]
): GroupedMailActivity[] {
  const sorted = [...items].sort(
    (a, b) => new Date(b.receivedAt).getTime() - new Date(a.receivedAt).getTime()
  );

  const groups: GroupedMailActivity[] = [];
  const indexByKey = new Map<string, number>();

  for (const item of sorted) {
    const dayKey = (item.receivedAt || '').slice(0, 10);
    const normSubj = (item.subject || '').trim().toLowerCase();
    const key = `${item.recipientEmail.toLowerCase()}::${normSubj}::${dayKey}`;

    const existingIdx = indexByKey.get(key);
    if (existingIdx !== undefined) {
      const grp = groups[existingIdx];
      grp.duplicateCount += 1;
      grp.allIds.push(item.id);
      if (!item.isRead) grp.hasUnread = true;
    } else {
      indexByKey.set(key, groups.length);
      groups.push({
        key,
        primary: item,
        duplicateCount: 1,
        allIds: [item.id],
        hasUnread: !item.isRead,
        classification: classifyMailActivity(item),
      });
    }
  }

  return groups;
}

/**
 * Computes a 10-bucket (3 days per bucket) 30-day activity sparkline from real timestamps.
 */
export function build30DaySparkline(items: MailActivityItem[]): number[] {
  const buckets = new Array<number>(10).fill(0);
  const now = Date.now();
  const thirtyDaysMs = 30 * 86400 * 1000;

  for (const item of items) {
    const ts = new Date(item.receivedAt).getTime();
    if (Number.isNaN(ts)) continue;
    const age = now - ts;
    if (age < 0 || age > thirtyDaysMs) continue;
    const idx = Math.min(9, Math.max(0, 9 - Math.floor((age / thirtyDaysMs) * 10)));
    buckets[idx] += 1;
  }

  return buckets;
}

/**
 * Finds the dominant non-Vault forwarding destination across aliases.
 */
export function getDefaultForwardTarget(
  accounts: MailAccountItem[],
  forwardTargets: ForwardTarget[]
): string | null {
  const counts = new Map<string, number>();
  for (const acc of accounts) {
    if (!isVaultDestination(acc.forwardTo)) {
      counts.set(acc.forwardTo, (counts.get(acc.forwardTo) ?? 0) + 1);
    }
  }
  if (counts.size > 0) {
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1])[0][0];
  }
  return forwardTargets[0]?.email ?? null;
}

const ADJECTIVES = [
  'amber', 'brisk', 'cedar', 'clear', 'crisp', 'delta', 'ember', 'frost',
  'harbor', 'ivory', 'linen', 'maple', 'noble', 'olive', 'polar', 'quiet',
  'river', 'slate', 'solar', 'swift', 'terra', 'vivid',
];

const NOUNS = [
  'anchor', 'beacon', 'brook', 'canyon', 'cloud', 'comet', 'coral', 'crest',
  'falcon', 'field', 'flint', 'grove', 'haven', 'meadow', 'orbit', 'pebble',
  'ridge', 'signal', 'spark', 'summit', 'trail', 'vault',
];

export function generateRandomAliasLocalPart(): string {
  const adj = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
  const noun = NOUNS[Math.floor(Math.random() * NOUNS.length)];
  const suffix = Math.floor(10 + Math.random() * 89);
  return `${adj}.${noun}${suffix}`;
}

const ALIAS_CONTROLS_KEY = 'onevault.mail.alias-controls.v1';

export function loadAliasControls(): Record<string, MailAliasControl> {
  try {
    const raw = localStorage.getItem(ALIAS_CONTROLS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, MailAliasControl>) : {};
  } catch {
    return {};
  }
}

export function saveAliasControl(
  accountId: string,
  patch: Partial<MailAliasControl>
): Record<string, MailAliasControl> {
  const all = loadAliasControls();
  const prev = all[accountId] ?? { paused: false, blockedSenders: [], expiresAt: null };
  const next: Record<string, MailAliasControl> = {
    ...all,
    [accountId]: { ...prev, ...patch },
  };
  try {
    localStorage.setItem(ALIAS_CONTROLS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}

export function getAliasLifecycleStatus(
  activityCount: number,
  lastActivityIso?: string,
  control?: MailAliasControl
): AliasLifecycleStatus {
  if (control?.paused) return 'paused';
  if (activityCount === 0) return 'dormant';
  if (lastActivityIso) {
    const age = Date.now() - new Date(lastActivityIso).getTime();
    if (!Number.isNaN(age) && age > 30 * 86400 * 1000) return 'dormant';
  }
  return 'active';
}

export function findLinkedCredentials(
  account: MailAccountItem,
  credentials: PasswordCredential[]
): PasswordCredential[] {
  const emailLower = account.email.toLowerCase();
  const localLower = account.localPart.toLowerCase();
  return credentials.filter((c) => {
    const u = (c.username || '').toLowerCase();
    const site = (c.siteName || '').toLowerCase();
    return u === emailLower || u.includes(emailLower) || (localLower.length >= 4 && site.includes(localLower));
  });
}

export function findCredentialForSecurityAlert(
  item: MailActivityItem,
  credentials: PasswordCredential[]
): PasswordCredential | null {
  const recipientLower = item.recipientEmail.toLowerCase();
  const senderLower = `${item.senderName} ${item.sender}`.toLowerCase();
  const subjLower = (item.subject || '').toLowerCase();

  // Direct email match first
  const byEmail = credentials.find(
    (c) => (c.username || '').toLowerCase() === recipientLower
  );
  if (byEmail) return byEmail;

  // Match by sender/subject service name
  return (
    credentials.find((c) => {
      const site = (c.siteName || '').toLowerCase().replace(/\.(com|org|net|io)$/, '');
      return (
        site.length >= 3 &&
        (senderLower.includes(site) || subjLower.includes(site))
      );
    }) ?? null
  );
}

export function formatRelativeMailTime(iso?: string): string {
  if (!iso) return 'No mail yet';
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return 'No mail yet';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  return `${months}mo ago`;
}

export function formatExactMailTimestamp(iso?: string): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function generateStrongPassword(length = 20): string {
  const chars =
    'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*-_';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}
