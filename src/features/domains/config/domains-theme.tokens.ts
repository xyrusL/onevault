import type React from 'react';
import type { MailCheckStatus } from '../types/domains.types';

/**
 * Single vibrancy knob for the entire Domains page.
 * Adjust saturation (0.5 - 1.5) and lightness (0.7 - 1.3) to tune all hues from one place.
 */
export const DOMAINS_VIBRANCY = {
  saturation: 1,
  lightness: 1,
} as const;

function hexToHsl(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
  }
  return [h * 360, s * 100, l * 100];
}

function hslToHex(h: number, s: number, l: number): string {
  const sn = Math.max(0, Math.min(100, s)) / 100;
  const ln = Math.max(0, Math.min(100, l)) / 100;
  const a = sn * Math.min(ln, 1 - ln);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const color = ln - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    return Math.round(255 * color)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

export function tuneHex(hex: string, vibrancy = DOMAINS_VIBRANCY): string {
  if (vibrancy.saturation === 1 && vibrancy.lightness === 1) return hex;
  const [h, s, l] = hexToHsl(hex);
  return hslToHex(h, s * vibrancy.saturation, l * vibrancy.lightness);
}

export const DOMAINS_BASE_TOKENS = {
  bgCanvas: '#0D1117',
  bgPanel: '#12171F',
  bgSurface: '#161C26',
  bgHover: '#1C2430',
  bgControl: '#1A2029',
  bgControlHover: '#252E3B',
  borderSubtle: '#222A36',
  borderDefault: '#2B3544',
  textPrimary: '#E8EAED',
  textSecondary: '#A0A7B1',
  accent: '#22D3EE',
  proxiedDot: '#F97316',
  dnsOnlyDot: '#6B7280',
  managedBg: '#3B210B',
  managedText: '#FB923C',
  status: {
    good: '#22C55E',
    info: '#38BDF8',
    needs_attention: '#F59E0B',
    missing: '#EF4444',
    managed: '#94A3B8',
  } as Record<MailCheckStatus, string>,
  recordTypes: {
    A: { bg: '#0F2D46', text: '#7DD3FC' },
    AAAA: { bg: '#162B45', text: '#93C5FD' },
    CNAME: { bg: '#0F3834', text: '#5EEAD4' },
    MX: { bg: '#0E3B2B', text: '#6EE7B7' },
    TXT: { bg: '#3D2810', text: '#FCD34D' },
    NS: { bg: '#222933', text: '#CBD5E1' },
    SRV: { bg: '#1B313B', text: '#99F6E4' },
    CAA: { bg: '#1A3429', text: '#86EFAC' },
    OTHER: { bg: '#222933', text: '#CBD5E1' },
  } as Record<string, { bg: string; text: string }>,
};

export function getRecordTypeColors(type: string): { bg: string; text: string } {
  const key = (type || '').toUpperCase().trim();
  const base = DOMAINS_BASE_TOKENS.recordTypes[key] ?? DOMAINS_BASE_TOKENS.recordTypes.OTHER;
  return {
    bg: tuneHex(base.bg),
    text: tuneHex(base.text),
  };
}

export function getStatusColor(status: MailCheckStatus): string {
  return tuneHex(DOMAINS_BASE_TOKENS.status[status] ?? DOMAINS_BASE_TOKENS.status.info);
}

export function getDomainsThemeVars(): React.CSSProperties {
  return {
    '--dom-canvas': 'var(--surface-lowest)',
    '--dom-panel': 'var(--surface-low)',
    '--dom-surface': 'var(--surface-container)',
    '--dom-hover': 'var(--surface-high)',
    '--dom-control': 'var(--surface-container)',
    '--dom-control-hover': 'var(--surface-high)',
    '--dom-border-subtle': 'var(--border-subtle)',
    '--dom-border': 'var(--border-default)',
    '--dom-text-primary': 'var(--fg-primary)',
    '--dom-text-secondary': 'var(--fg-secondary)',
    '--dom-accent': 'var(--primary)',
    '--dom-proxied': tuneHex(DOMAINS_BASE_TOKENS.proxiedDot),
    '--dom-dns-only': DOMAINS_BASE_TOKENS.dnsOnlyDot,
    '--dom-managed-bg': tuneHex(DOMAINS_BASE_TOKENS.managedBg),
    '--dom-managed-text': tuneHex(DOMAINS_BASE_TOKENS.managedText),
    '--dom-status-good': getStatusColor('good'),
    '--dom-status-info': getStatusColor('info'),
    '--dom-status-attention': getStatusColor('needs_attention'),
    '--dom-status-missing': getStatusColor('missing'),
    '--dom-status-managed': getStatusColor('managed'),
  } as React.CSSProperties;
}
