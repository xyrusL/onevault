import React from 'react';
import { Lock } from '@phosphor-icons/react';
import { getRecordTypeColors, getStatusColor } from '../../config/domains-theme.tokens';
import { RECORD_TYPE_DESCRIPTIONS } from '../../config/record-templates.config';
import type { DomainRecordItem, MailCheckStatus } from '../../types/domains.types';

/**
 * Solid slate chip for Cloudflare-managed / locked records.
 */
export const ManagedBadge: React.FC<{ reason?: string | null }> = ({ reason }) => (
  <span
    title={reason || 'Managed by Cloudflare. Read only.'}
    aria-label={reason || 'Managed by Cloudflare. Read only.'}
    className="inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 font-mono text-[10px] font-medium shrink-0"
    style={{
      backgroundColor: 'var(--dom-managed-bg, #262E38)',
      color: 'var(--dom-managed-text, #CBD5E1)',
    }}
  >
    <Lock size={10} weight="bold" />
    <span>Managed</span>
  </span>
);

/**
 * Solid flat DNS record type chip (no border, no transparency) with hover description tooltip.
 */
export const RecordTypeBadge: React.FC<{ type: string }> = ({ type }) => {
  const upper = (type || '').toUpperCase().trim();
  const colors = getRecordTypeColors(upper);
  const desc = RECORD_TYPE_DESCRIPTIONS[upper];
  return (
    <span
      title={desc}
      className="inline-flex items-center justify-center rounded-sm px-1.5 py-0.5 font-mono text-[11px] font-semibold tracking-wide shrink-0"
      style={{
        backgroundColor: colors.bg,
        color: colors.text,
      }}
    >
      {upper}
    </span>
  );
};

export const STATUS_LABEL: Record<MailCheckStatus, string> = {
  good: 'Good',
  info: 'Info',
  needs_attention: 'Needs attention',
  missing: 'Missing',
  managed: 'Managed',
};

/**
 * Flat matte status chip: solid dot + neutral bright text (never color-only, no translucent tint).
 */
export const FlatStatusChip: React.FC<{
  status: MailCheckStatus;
  size?: 'sm' | 'xs';
}> = ({ status, size = 'sm' }) => {
  const dotColor = getStatusColor(status);
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-sm font-mono uppercase tracking-wider shrink-0 ${
        size === 'xs' ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]'
      }`}
      style={{
        backgroundColor: 'var(--dom-control, #1A2029)',
        color: 'var(--dom-text-primary, #E8EAED)',
      }}
    >
      <span
        aria-hidden="true"
        className="h-2 w-2 rounded-full shrink-0"
        style={{ backgroundColor: dotColor }}
      />
      <span>{STATUS_LABEL[status]}</span>
    </span>
  );
};

export function formatTtl(ttl: number): string {
  if (!ttl || ttl === 1) return 'Auto';
  if (ttl < 60) return `${ttl} sec`;
  if (ttl < 3600) {
    const mins = Math.round(ttl / 60);
    return `${mins} min`;
  }
  const hrs = Math.round(ttl / 3600);
  if (hrs === 1) return '1 hr';
  if (hrs < 24) return `${hrs} hrs`;
  const days = Math.round(hrs / 24);
  return days === 1 ? '1 day' : `${days} days`;
}

export function formatRelativeTime(iso: string | null | undefined, nowMs = Date.now()): string {
  if (!iso) return 'Not yet synced';
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return 'Recently';
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 5) return 'Updated just now';
  if (diffSec < 60) return `Updated ${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `Updated ${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `Updated ${diffHr}h ago`;
  return `Updated ${Math.floor(diffHr / 24)}d ago`;
}

/**
 * Proxied placeholder values like `100::` returned when proxied.
 */
export function isCloudflareProxyPlaceholder(
  record: Pick<DomainRecordItem, 'proxied' | 'content' | 'type'>
): boolean {
  if (!record.proxied) return false;
  const c = record.content.trim();
  return c === '100::' || (c === '192.0.2.1' && record.type === 'AAAA');
}
