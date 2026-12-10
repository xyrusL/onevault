import type {
  PassphraseGeneratorOptions,
  PasswordCredential,
  PasswordGeneratorOptions,
  PasswordStrengthInfo,
  VaultHealthSummary,
} from '../types/passwords.types';

const UPPERCASE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const LOWERCASE_CHARS = 'abcdefghijkmnopqrstuvwxyz';
const NUMBER_CHARS = '23456789';
const SYMBOL_CHARS = '!@#$%^&*()-_=+[]{}';

const PASSPHRASE_WORDS = [
  'amber', 'atlas', 'aurora', 'beacon', 'breeze', 'canyon', 'cedar', 'cipher',
  'cobalt', 'comet', 'coral', 'cosmos', 'crimson', 'crystal', 'delta', 'dolphin',
  'dragon', 'drift', 'eagle', 'echo', 'ember', 'emerald', 'falcon', 'fjord',
  'flame', 'forest', 'frost', 'galaxy', 'glacier', 'granite', 'harbor', 'haven',
  'hawk', 'horizon', 'indigo', 'island', 'ivory', 'jade', 'jaguar', 'jasper',
  'juniper', 'karma', 'kestrel', 'kinetic', 'lagoon', 'lantern', 'laurel', 'legend',
  'lemon', 'lotus', 'lunar', 'lynx', 'magnet', 'mango', 'maple', 'marble',
  'meadow', 'mercury', 'meteor', 'mirage', 'monarch', 'monkey', 'nebula', 'nectar',
  'nimbus', 'noble', 'nomad', 'nova', 'oasis', 'obsidian', 'ocean', 'olive',
  'onyx', 'opal', 'orbit', 'orchid', 'osprey', 'otter', 'panther', 'papaya',
  'pebble', 'pegasus', 'pelican', 'pepper', 'phantom', 'phoenix', 'pine', 'pixel',
  'planet', 'plasma', 'plume', 'polar', 'prism', 'pulse', 'quartz', 'quiver',
  'raven', 'redwood', 'reef', 'ripple', 'river', 'rocket', 'ruby', 'sable',
  'safari', 'saffron', 'sage', 'sapphire', 'saturn', 'scarlet', 'sequoia', 'shadow',
  'sierra', 'silver', 'skyline', 'solar', 'solstice', 'sonic', 'spark', 'sparrow',
  'spectrum', 'sphinx', 'spruce', 'starlight', 'stellar', 'storm', 'summit', 'sunrise',
  'sunset', 'swift', 'tempest', 'terra', 'thistle', 'thunder', 'tiger', 'timber',
  'topaz', 'tornado', 'trident', 'tundra', 'turbo', 'twilight', 'typhoon', 'valkyrie',
  'valley', 'vanguard', 'velvet', 'vertex', 'vesper', 'violet', 'viper', 'vista',
  'vortex', 'voyager', 'walnut', 'wander', 'whisper', 'wildfire', 'willow', 'winter',
  'zenith', 'zephyr', 'zodiac',
];

function secureRandomIndex(max: number): number {
  const array = new Uint32Array(1);
  const limit = Math.floor(0xffffffff / max) * max;
  let value = 0;
  do {
    crypto.getRandomValues(array);
    value = array[0];
  } while (value >= limit);
  return value % max;
}

/**
 * Generates a cryptographically secure random password with guaranteed
 * character-set inclusion for every enabled option.
 */
export function generateSecurePassword(options: PasswordGeneratorOptions): string {
  const pools: string[] = [];
  if (options.uppercase) pools.push(UPPERCASE_CHARS);
  if (options.lowercase) pools.push(LOWERCASE_CHARS);
  if (options.numbers) pools.push(NUMBER_CHARS);
  if (options.symbols) pools.push(SYMBOL_CHARS);

  if (pools.length === 0) {
    pools.push(LOWERCASE_CHARS, NUMBER_CHARS);
  }

  const length = Math.max(8, Math.min(64, Math.round(options.length)));
  const combinedPool = pools.join('');
  const chars: string[] = [];

  for (const pool of pools) {
    if (chars.length < length) {
      chars.push(pool.charAt(secureRandomIndex(pool.length)));
    }
  }

  while (chars.length < length) {
    chars.push(combinedPool.charAt(secureRandomIndex(combinedPool.length)));
  }

  // Fisher-Yates shuffle
  for (let i = chars.length - 1; i > 0; i--) {
    const j = secureRandomIndex(i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }

  return chars.join('');
}

/**
 * Generates a memorable, cryptographically random word-based passphrase
 * (e.g. `Cedar@Falcon@842@River`) with optional capitalization, separator, and number.
 */
export function generateSecurePassphrase(
  options: PassphraseGeneratorOptions
): string {
  const count = Math.max(3, Math.min(6, Math.round(options.wordCount)));
  const picked: string[] = [];
  const used = new Set<number>();

  while (picked.length < count) {
    const idx = secureRandomIndex(PASSPHRASE_WORDS.length);
    if (used.has(idx) && used.size < PASSPHRASE_WORDS.length) continue;
    used.add(idx);
    const word = PASSPHRASE_WORDS[idx];
    picked.push(
      options.capitalize
        ? word.charAt(0).toUpperCase() + word.slice(1)
        : word
    );
  }

  if (options.includeNumber) {
    const num = String(100 + secureRandomIndex(900));
    // Place number before the last word so it reads naturally like MonkeyLuff@129River
    const insertAt = Math.max(1, picked.length - 1);
    picked.splice(insertAt, 0, num);
  }

  return picked.join(options.separator);
}

export function calculatePassphraseEntropyBits(
  options: PassphraseGeneratorOptions
): number {
  const count = Math.max(3, Math.min(6, Math.round(options.wordCount)));
  const wordBits = count * Math.log2(PASSPHRASE_WORDS.length);
  const numBits = options.includeNumber ? Math.log2(900) : 0;
  return Math.round(wordBits + numBits);
}

export function calculateCharsetSize(options: PasswordGeneratorOptions): number {
  let size = 0;
  if (options.uppercase) size += UPPERCASE_CHARS.length;
  if (options.lowercase) size += LOWERCASE_CHARS.length;
  if (options.numbers) size += NUMBER_CHARS.length;
  if (options.symbols) size += SYMBOL_CHARS.length;
  return size || LOWERCASE_CHARS.length + NUMBER_CHARS.length;
}

export function calculateEntropyBits(password: string, explicitCharsetSize?: number): number {
  if (!password) return 0;
  if (explicitCharsetSize && explicitCharsetSize > 1) {
    return Math.round(password.length * Math.log2(explicitCharsetSize));
  }

  let pool = 0;
  if (/[a-z]/.test(password)) pool += 26;
  if (/[A-Z]/.test(password)) pool += 26;
  if (/[0-9]/.test(password)) pool += 10;
  if (/[^a-zA-Z0-9]/.test(password)) pool += 32;
  if (pool <= 1) pool = 26;

  return Math.round(password.length * Math.log2(pool));
}

export function buildPasswordCountMap(
  credentials: PasswordCredential[]
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const cred of credentials) {
    if (!cred.password) continue;
    counts.set(cred.password, (counts.get(cred.password) ?? 0) + 1);
  }
  return counts;
}

export function evaluatePasswordStrength(
  password: string,
  passwordCounts?: Map<string, number>
): PasswordStrengthInfo {
  const entropyBits = calculateEntropyBits(password);
  const reuseCount = password ? passwordCounts?.get(password) ?? 1 : 0;

  const missingClasses: string[] = [];
  if (!/[A-Z]/.test(password)) missingClasses.push('no uppercase');
  if (!/[0-9]/.test(password)) missingClasses.push('no numbers');
  if (!/[^a-zA-Z0-9]/.test(password)) missingClasses.push('no symbols');

  const isWeak =
    password.length < 12 ||
    entropyBits < 50 ||
    (password.length < 16 && missingClasses.length >= 2);

  if (isWeak) {
    const details = [
      `${password.length} chars`,
      ...missingClasses.slice(0, 2),
    ].join(', ');
    return {
      level: 'weak',
      label: 'Weak',
      reason: details,
      entropyBits,
      reuseCount,
    };
  }

  if (reuseCount > 1) {
    return {
      level: 'reused',
      label: 'Reused',
      reason: `Reused across ${reuseCount} services`,
      entropyBits,
      reuseCount,
    };
  }

  return {
    level: 'strong',
    label: 'Strong',
    reason: `${entropyBits}-bit entropy`,
    entropyBits,
    reuseCount,
  };
}

export function computeVaultHealth(
  credentials: PasswordCredential[]
): VaultHealthSummary {
  const total = credentials.length;
  if (total === 0) {
    return {
      total: 0,
      strong: 0,
      reused: 0,
      weak: 0,
      healthPercent: 100,
      actionableCount: 0,
    };
  }

  const counts = buildPasswordCountMap(credentials);
  let strong = 0;
  let reused = 0;
  let weak = 0;

  for (const cred of credentials) {
    const info = evaluatePasswordStrength(cred.password, counts);
    if (info.level === 'weak') weak++;
    else if (info.level === 'reused') reused++;
    else strong++;
  }

  const actionableCount = reused + weak;
  const healthPercent = Math.max(
    0,
    Math.min(100, Math.round((strong / total) * 100))
  );

  return {
    total,
    strong,
    reused,
    weak,
    healthPercent,
    actionableCount,
  };
}

export function extractHostname(url: string): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return '';
  try {
    const normalized = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
    return new URL(normalized).hostname.replace(/^www\./i, '');
  } catch {
    return trimmed.replace(/^https?:\/\//i, '').split('/')[0];
  }
}

export function formatUpdatedDate(iso: string): string {
  if (!iso) return '—';
  const normalized =
    !iso.includes('T') && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(iso)
      ? `${iso.replace(' ', 'T')}Z`
      : iso;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  });
}

function parseIsoDate(iso: string): Date | null {
  if (!iso) return null;
  const normalized =
    !iso.includes('T') && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(iso)
      ? `${iso.replace(' ', 'T')}Z`
      : iso;
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function formatRelativeTime(iso: string, nowMs = Date.now()): string {
  const parsed = parseIsoDate(iso);
  if (!parsed) return '—';
  const diffSec = Math.max(0, Math.floor((nowMs - parsed.getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return '1 day ago';
  if (diffDays < 7) return `${diffDays} days ago`;
  const diffWeeks = Math.floor(diffDays / 7);
  if (diffWeeks === 1) return '1 week ago';
  if (diffDays < 30) return `${diffWeeks} weeks ago`;
  const diffMonths = Math.floor(diffDays / 30);
  if (diffMonths === 1) return '1 month ago';
  if (diffMonths < 12) return `${diffMonths} months ago`;
  const diffYears = Math.floor(diffDays / 365);
  return diffYears === 1 ? '1 year ago' : `${diffYears} years ago`;
}

export function getCalendarDayKey(iso: string): string {
  const parsed = parseIsoDate(iso);
  if (!parsed) return '';
  const y = parsed.getFullYear();
  const m = String(parsed.getMonth() + 1).padStart(2, '0');
  const d = String(parsed.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function normalizeDomainForCompare(value: string): string {
  return (value || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .split('/')[0];
}

export function getAvatarLetter(siteName: string, websiteUrl = ''): string {
  const raw = (siteName || '').trim() || extractHostname(websiteUrl) || 'V';
  const stripped = raw
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^(www|account|accounts|login|auth|app|my|mail)\./, '');
  const match = stripped.match(/[a-z0-9]/i);
  if (match) return match[0].toUpperCase();
  const fallbackMatch = raw.match(/[a-z0-9]/i);
  return fallbackMatch ? fallbackMatch[0].toUpperCase() : 'V';
}

export interface PasswordHistoryEntry {
  rotatedAt: string;
  length: number;
}

const HISTORY_STORAGE_KEY = 'onevault.passwords.history.v1';

export function recordPasswordRotation(
  credentialId: string,
  previousPassword: string
): void {
  if (!credentialId) return;
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    const map: Record<string, PasswordHistoryEntry[]> = raw
      ? (JSON.parse(raw) as Record<string, PasswordHistoryEntry[]>)
      : {};
    const existing = map[credentialId] ?? [];
    map[credentialId] = [
      { rotatedAt: new Date().toISOString(), length: previousPassword.length },
      ...existing,
    ].slice(0, 5);
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage errors
  }
}

export function getPasswordHistory(credentialId: string): PasswordHistoryEntry[] {
  if (!credentialId) return [];
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const map = JSON.parse(raw) as Record<string, PasswordHistoryEntry[]>;
    return map[credentialId] ?? [];
  } catch {
    return [];
  }
}
