import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowSquareOut,
  ArrowsLeftRight,
  BracketsCurly,
  CaretDown,
  CaretRight,
  CaretUp,
  Check,
  ClockCounterClockwise,
  Copy,
  Funnel,
  Gauge,
  Globe,
  Info,
  Path,
  ShieldCheck,
  ShieldSlash,
  ShieldWarning,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import type {
  CloudflareFirewallEvent,
  CloudflareFirewallEventDetail,
} from '../types/dashboard.types';
import {
  buildFirewallEventSummarySentence,
  classifyFirewallAction,
  explainFirewallProtection,
  formatCountryWithFlag,
  formatFirewallSourceLabel,
  formatMinutesAgo,
  inferClientTypeFromUserAgent,
  type FirewallActionKind,
} from '../utils/firewall-event.utils';

interface FirewallEventDetailPanelProps {
  isOpen: boolean;
  detail: CloudflareFirewallEventDetail | null;
  loading: boolean;
  error: string | null;
  notFound: boolean;
  canGoPrev: boolean;
  canGoNext: boolean;
  activeIpFilter: string | null;
  onPrev: () => void;
  onNext: () => void;
  onSelectEvent: (id: string) => void;
  onToggleIpFilter: (ip: string) => void;
  onRetry: () => void;
  onClose: () => void;
}

function ActionBadgeIcon({ kind }: { kind: FirewallActionKind }) {
  switch (kind) {
    case 'block':
      return <ShieldSlash size={12} />;
    case 'link_maze':
      return <Path size={12} />;
    case 'rate_limit':
      return <Gauge size={12} />;
    case 'allow':
      return <ShieldCheck size={12} />;
    case 'managed_challenge':
    default:
      return <ShieldWarning size={12} />;
  }
}

const NOT_RECORDED = 'Not recorded';

function displayValue(val?: string | number | null): string {
  if (val === undefined || val === null) return NOT_RECORDED;
  const s = String(val).trim();
  return s.length > 0 ? s : NOT_RECORDED;
}

export const FirewallEventDetailPanel: React.FC<FirewallEventDetailPanelProps> = ({
  isOpen,
  detail,
  loading,
  error,
  notFound,
  canGoPrev,
  canGoNext,
  activeIpFilter,
  onPrev,
  onNext,
  onSelectEvent,
  onToggleIpFilter,
  onRetry,
  onClose,
}) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [rawExpanded, setRawExpanded] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  const event: CloudflareFirewallEvent | null = detail?.event ?? null;

  useEffect(() => {
    setRawExpanded(false);
  }, [event?.id]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowUp' && !isTyping && canGoPrev) {
        e.preventDefault();
        onPrev();
      } else if (e.key === 'ArrowDown' && !isTyping && canGoNext) {
        e.preventDefault();
        onNext();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose, onPrev, onNext, canGoPrev, canGoNext]);

  useEffect(() => {
    if (isOpen) {
      closeButtonRef.current?.focus();
    }
  }, [isOpen]);

  const handleCopy = useCallback(async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedKey((curr) => (curr === key ? null : curr));
      }, 2000);
    } catch {
      // Clipboard write unavailable
    }
  }, []);

  const actionMeta = useMemo(
    () => classifyFirewallAction(event?.action),
    [event?.action]
  );

  const countryInfo = useMemo(
    () => formatCountryWithFlag(event?.clientCountryName),
    [event?.clientCountryName]
  );

  const rawJsonString = useMemo(() => {
    if (!detail?.rawJson) return '';
    try {
      return JSON.stringify(detail.rawJson, null, 2);
    } catch {
      return '';
    }
  }, [detail?.rawJson]);

  const timelineMax = useMemo(() => {
    const buckets = detail?.relatedActivity.timelineBuckets24h ?? [];
    return Math.max(1, ...buckets.map((b) => b.count));
  }, [detail?.relatedActivity.timelineBuckets24h]);

  if (!isOpen) return null;

  const exactLocalTime = event?.datetime
    ? new Date(event.datetime).toLocaleString()
    : NOT_RECORDED;
  const minutesAgo = event?.datetime
    ? formatMinutesAgo(event.datetime)
    : NOT_RECORDED;

  const sourceLabel = formatFirewallSourceLabel(event?.source);
  const eventTitle = event
    ? `${actionMeta.label} · ${sourceLabel !== NOT_RECORDED ? sourceLabel : 'Cloudflare Edge'}`
    : 'Firewall Event Details';

  const asnDisplay = event
    ? event.clientAsn && event.clientAsnDescription
      ? `AS${event.clientAsn} · ${event.clientAsnDescription}`
      : event.clientAsn
        ? `AS${event.clientAsn}`
        : event.clientAsnDescription || NOT_RECORDED
    : NOT_RECORDED;

  const clientTypeDisplay = event
    ? inferClientTypeFromUserAgent(event.userAgent)
    : NOT_RECORDED;

  const queryDisplay = event
    ? event.hasQuery
      ? `Present (${event.queryMasked || '***'})`
      : event.path !== undefined
        ? 'None'
        : NOT_RECORDED
    : NOT_RECORDED;

  const summarySentence = event ? buildFirewallEventSummarySentence(event) : '';
  const summaryCopyText = event
    ? [
        summarySentence,
        `Action: ${actionMeta.label} (${event.action})`,
        `Source: ${sourceLabel}`,
        `IP: ${event.clientIP}`,
        `Country: ${countryInfo.label}`,
        `Host: ${displayValue(event.host)}`,
        `Path: ${displayValue(event.path)}`,
        `Ray ID: ${displayValue(event.rayId)}`,
        `Rule ID: ${displayValue(event.ruleId)}`,
        `Time: ${exactLocalTime} (${minutesAgo})`,
      ].join('\n')
    : '';

  const isIpFiltered = Boolean(event?.clientIP && activeIpFilter === event.clientIP);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Firewall event details"
      className="fixed inset-0 z-[9999] flex items-end md:items-stretch md:justify-end"
    >
      {/* Backdrop */}
      <div
        onClick={onClose}
        aria-hidden="true"
        className="ov-fw-backdrop fixed inset-0 bg-black/55 backdrop-blur-[2px]"
      />

      {/* Slide-in Side Panel (desktop) / Bottom Sheet (mobile) */}
      <aside
        style={{
          backgroundColor: 'var(--glass-panel-bg)',
          borderColor: 'var(--glass-panel-border)',
        }}
        className="ov-fw-drawer relative z-10 w-full max-h-[88dvh] md:max-h-none md:my-3 md:mr-3 md:w-[460px] md:max-w-[calc(100vw-2rem)] rounded-t-2xl md:rounded-xl border backdrop-blur-xl shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Mobile drag handle */}
        <div className="md:hidden flex justify-center pt-2 pb-0.5 shrink-0">
          <span className="h-1 w-9 rounded-full bg-fg-muted/35" />
        </div>

        {/* Header */}
        <header
          style={{ borderColor: 'var(--glass-panel-border)' }}
          className="px-4 py-3 border-b flex items-start justify-between gap-2.5 shrink-0"
        >
          <div className="min-w-0 flex-1 space-y-1">
            {loading ? (
              <div className="space-y-2 animate-pulse">
                <div className="h-4 w-28 rounded bg-surface-high" />
                <div className="h-4 w-52 rounded bg-surface-high" />
                <div className="h-3 w-40 rounded bg-surface-high" />
              </div>
            ) : (
              <>
                <div className="flex items-center gap-2 flex-wrap">
                  {event && (
                    <span
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm text-[10px] font-mono font-semibold uppercase border ${actionMeta.badgeClasses}`}
                    >
                      <ActionBadgeIcon kind={actionMeta.kind} />
                      {event.action}
                    </span>
                  )}
                  <span className="font-mono text-[10px] text-fg-muted truncate">
                    {event?.id ?? ''}
                  </span>
                </div>
                <h2 className="font-sans text-sm font-semibold text-fg-primary truncate">
                  {eventTitle}
                </h2>
                {event && (
                  <p className="font-mono text-[11px] text-fg-muted truncate">
                    <span>{exactLocalTime}</span>
                    <span className="mx-1.5">·</span>
                    <span>{minutesAgo}</span>
                  </p>
                )}
              </>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onPrev}
              disabled={!canGoPrev}
              title="Previous event (Up arrow)"
              aria-label="Previous event"
              className="inline-flex items-center justify-center w-7 h-7 rounded-md border border-default bg-surface-container/70 text-fg-secondary hover:text-fg-primary hover:bg-surface-high disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
            >
              <CaretUp size={13} />
            </button>
            <button
              type="button"
              onClick={onNext}
              disabled={!canGoNext}
              title="Next event (Down arrow)"
              aria-label="Next event"
              className="inline-flex items-center justify-center w-7 h-7 rounded-md border border-default bg-surface-container/70 text-fg-secondary hover:text-fg-primary hover:bg-surface-high disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
            >
              <CaretDown size={13} />
            </button>
            <button
              ref={closeButtonRef}
              type="button"
              onClick={onClose}
              title="Close (Esc)"
              aria-label="Close event details"
              className="inline-flex items-center justify-center w-7 h-7 rounded-md border border-default bg-surface-container/70 text-fg-secondary hover:text-fg-primary hover:bg-surface-high cursor-pointer"
            >
              <X size={13} />
            </button>
          </div>
        </header>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {loading ? (
            <div className="space-y-2.5 animate-pulse" aria-busy="true" aria-label="Loading event details">
              {Array.from({ length: 5 }).map((_, i) => (
                <div
                  key={i}
                  style={{
                    backgroundColor: 'var(--glass-panel-card-bg)',
                    borderColor: 'var(--glass-panel-border)',
                  }}
                  className="rounded-lg border p-3 space-y-2"
                >
                  <div className="h-3.5 w-24 rounded bg-surface-high" />
                  <div className="h-3 w-full rounded bg-surface-high" />
                  <div className="h-3 w-2/3 rounded bg-surface-high" />
                </div>
              ))}
            </div>
          ) : notFound ? (
            <div
              style={{
                backgroundColor: 'var(--glass-panel-card-bg)',
                borderColor: 'var(--glass-panel-border)',
              }}
              className="rounded-lg border p-5 text-center space-y-2"
            >
              <WarningCircle size={22} className="mx-auto text-fg-muted" />
              <div className="font-sans text-sm font-semibold text-fg-primary">
                Event no longer available
              </div>
              <p className="text-xs text-fg-muted">
                This firewall event is outside the current retention window or has not been archived.
              </p>
            </div>
          ) : error ? (
            <div
              role="alert"
              style={{
                backgroundColor: 'var(--glass-panel-card-bg)',
                borderColor: 'var(--glass-panel-border)',
              }}
              className="rounded-lg border p-4 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2 text-xs text-error min-w-0">
                <WarningCircle size={16} className="shrink-0" />
                <span className="truncate">{error}</span>
              </div>
              <button
                type="button"
                onClick={onRetry}
                className="px-2.5 py-1 rounded-md border border-default bg-surface-high text-xs font-semibold text-fg-primary hover:bg-surface-highest cursor-pointer shrink-0"
              >
                Retry
              </button>
            </div>
          ) : event && detail ? (
            <>
              {/* 1. Summary */}
              <section
                style={{
                  backgroundColor: 'var(--glass-panel-card-bg)',
                  borderColor: 'var(--glass-panel-border)',
                }}
                className="rounded-lg border p-3 space-y-2"
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold text-fg-primary">
                  <Info size={14} className="text-secondary" />
                  <span>Summary</span>
                </div>
                <p className="text-xs text-fg-secondary leading-relaxed">
                  {summarySentence}
                </p>
                <div className="grid grid-cols-[minmax(0,0.85fr)_minmax(0,1.4fr)_minmax(0,0.75fr)] gap-1.5 pt-1 font-mono text-[11px]">
                  <div className="rounded bg-surface-lowest/70 border border-subtle px-2 py-1.5">
                    <div className="font-sans text-[10px] text-fg-muted">Action</div>
                    <div className="text-fg-primary font-semibold truncate">
                      {actionMeta.label}
                    </div>
                  </div>
                  <div className="rounded bg-surface-lowest/70 border border-subtle px-2 py-1.5">
                    <div className="font-sans text-[10px] text-fg-muted">Service</div>
                    <div className="text-fg-primary font-semibold truncate">
                      {sourceLabel}
                    </div>
                  </div>
                  <div className="rounded bg-surface-lowest/70 border border-subtle px-2 py-1.5">
                    <div className="font-sans text-[10px] text-fg-muted">Severity</div>
                    <div
                      className={`font-semibold ${
                        actionMeta.severity === 'High'
                          ? 'text-error'
                          : actionMeta.severity === 'Medium'
                            ? 'text-tertiary'
                            : 'text-primary'
                      }`}
                    >
                      {actionMeta.severity}
                    </div>
                  </div>
                </div>
              </section>

              {/* 2. Visitor */}
              <section
                style={{
                  backgroundColor: 'var(--glass-panel-card-bg)',
                  borderColor: 'var(--glass-panel-border)',
                }}
                className="rounded-lg border p-3 space-y-2"
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold text-fg-primary">
                  <Globe size={14} className="text-secondary" />
                  <span>Visitor</span>
                </div>
                <dl className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-fg-muted shrink-0">IP address</dt>
                    <dd className="flex items-center gap-1.5 min-w-0">
                      <span className="font-mono text-fg-primary font-semibold truncate">
                        {displayValue(event.clientIP)}
                      </span>
                      {event.clientIP && (
                        <button
                          type="button"
                          onClick={() => void handleCopy('ip', event.clientIP)}
                          aria-label="Copy visitor IP"
                          title="Copy IP"
                          className="inline-flex items-center justify-center w-6 h-6 rounded border border-subtle bg-surface-lowest/70 text-fg-muted hover:text-fg-primary cursor-pointer shrink-0"
                        >
                          {copiedKey === 'ip' ? (
                            <Check size={12} className="text-primary" />
                          ) : (
                            <Copy size={12} />
                          )}
                        </button>
                      )}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-fg-muted shrink-0">Country</dt>
                    <dd className="text-fg-primary truncate">
                      {countryInfo.flag ? `${countryInfo.flag} ` : ''}
                      {countryInfo.label}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-fg-muted shrink-0">Network / ASN</dt>
                    <dd className="font-mono text-[11px] text-fg-secondary truncate">
                      {asnDisplay}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-fg-muted shrink-0">Client type</dt>
                    <dd className="text-fg-secondary truncate">{clientTypeDisplay}</dd>
                  </div>
                  <div className="pt-1 border-t border-subtle/60 space-y-0.5">
                    <dt className="text-fg-muted text-[11px]">User agent</dt>
                    <dd className="font-mono text-[11px] text-fg-secondary break-all leading-snug">
                      {displayValue(event.userAgent)}
                    </dd>
                  </div>
                </dl>
              </section>

              {/* 3. Request */}
              <section
                style={{
                  backgroundColor: 'var(--glass-panel-card-bg)',
                  borderColor: 'var(--glass-panel-border)',
                }}
                className="rounded-lg border p-3 space-y-2"
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold text-fg-primary">
                  <ArrowsLeftRight size={14} className="text-secondary" />
                  <span>Request</span>
                </div>
                <dl className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-fg-muted shrink-0">Host</dt>
                    <dd className="font-mono text-[11px] text-fg-primary truncate">
                      {displayValue(event.host)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-fg-muted shrink-0">Path</dt>
                    <dd className="font-mono text-[11px] text-fg-primary truncate">
                      {displayValue(event.path)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-fg-muted shrink-0">Method</dt>
                    <dd className="font-mono text-[11px] text-fg-primary">
                      {displayValue(event.httpMethod)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-fg-muted shrink-0">Query string</dt>
                    <dd className="font-mono text-[11px] text-fg-secondary truncate">
                      {queryDisplay}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-fg-muted shrink-0">Ray ID</dt>
                    <dd className="flex items-center gap-1.5 min-w-0">
                      <span className="font-mono text-[11px] text-fg-primary truncate">
                        {displayValue(event.rayId)}
                      </span>
                      {event.rayId && (
                        <button
                          type="button"
                          onClick={() => void handleCopy('ray', event.rayId!)}
                          aria-label="Copy Ray ID"
                          title="Copy Ray ID"
                          className="inline-flex items-center justify-center w-6 h-6 rounded border border-subtle bg-surface-lowest/70 text-fg-muted hover:text-fg-primary cursor-pointer shrink-0"
                        >
                          {copiedKey === 'ray' ? (
                            <Check size={12} className="text-primary" />
                          ) : (
                            <Copy size={12} />
                          )}
                        </button>
                      )}
                    </dd>
                  </div>
                </dl>
              </section>

              {/* 4. Rule */}
              <section
                style={{
                  backgroundColor: 'var(--glass-panel-card-bg)',
                  borderColor: 'var(--glass-panel-border)',
                }}
                className="rounded-lg border p-3 space-y-2"
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold text-fg-primary">
                  <ShieldCheck size={14} className="text-primary" />
                  <span>Rule</span>
                </div>
                <dl className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-fg-muted shrink-0">Protection</dt>
                    <dd className="text-fg-primary font-medium truncate">
                      {displayValue(
                        event.ruleName || event.description || (sourceLabel !== NOT_RECORDED ? sourceLabel : '')
                      )}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-fg-muted shrink-0">Rule ID</dt>
                    <dd className="font-mono text-[11px] text-fg-secondary truncate">
                      {displayValue(event.ruleId)}
                    </dd>
                  </div>
                </dl>
                <p className="text-[11px] text-fg-muted leading-relaxed pt-1 border-t border-subtle/60">
                  {explainFirewallProtection(event.source, event.action)}
                </p>
              </section>

              {/* 5. Related activity */}
              <section
                style={{
                  backgroundColor: 'var(--glass-panel-card-bg)',
                  borderColor: 'var(--glass-panel-border)',
                }}
                className="rounded-lg border p-3 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-fg-primary">
                    <ClockCounterClockwise size={14} className="text-secondary" />
                    <span>Related activity</span>
                  </div>
                  <span className="font-mono text-[10px] text-fg-muted">24h window</span>
                </div>

                <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
                  <div className="rounded bg-surface-lowest/70 border border-subtle px-2.5 py-1.5">
                    <div className="font-sans text-[10px] text-fg-muted">Same IP (24h)</div>
                    <div className="text-sm font-semibold text-fg-primary tabular-nums">
                      {detail.relatedActivity.sameIpCount24h}
                    </div>
                  </div>
                  <div className="rounded bg-surface-lowest/70 border border-subtle px-2.5 py-1.5">
                    <div className="font-sans text-[10px] text-fg-muted">Same host (24h)</div>
                    <div className="text-sm font-semibold text-fg-primary tabular-nums">
                      {detail.relatedActivity.sameHostCount24h}
                    </div>
                  </div>
                </div>

                {/* Mini 24h timeline strip */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10px] text-fg-muted font-mono">
                    <span>24h IP timeline</span>
                    <span>Now</span>
                  </div>
                  <div
                    className="h-7 flex items-end gap-0.5 rounded bg-surface-lowest/70 border border-subtle px-1.5 py-1"
                    aria-label="24-hour IP activity timeline"
                  >
                    {detail.relatedActivity.timelineBuckets24h.map((bucket) => {
                      const heightPct =
                        bucket.count === 0
                          ? 12
                          : Math.max(24, Math.round((bucket.count / timelineMax) * 100));
                      return (
                        <div
                          key={bucket.hourIso}
                          title={`${bucket.label}: ${bucket.count} event${bucket.count === 1 ? '' : 's'}`}
                          style={{ height: `${heightPct}%` }}
                          className={`flex-1 rounded-[1px] transition-opacity ${
                            bucket.count > 0 ? 'bg-tertiary' : 'bg-surface-high/60'
                          }`}
                        />
                      );
                    })}
                  </div>
                </div>

                {/* Last 5 events from this IP */}
                {detail.relatedActivity.recentSameIpEvents.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[10px] text-fg-muted font-sans">
                      Last {detail.relatedActivity.recentSameIpEvents.length} from this IP
                    </div>
                    <div className="divide-y divide-subtle/60 rounded border border-subtle bg-surface-lowest/60 overflow-hidden">
                      {detail.relatedActivity.recentSameIpEvents.map((rel) => {
                        const relMeta = classifyFirewallAction(rel.action);
                        const isCurrent = rel.id === event.id;
                        return (
                          <button
                            key={rel.id}
                            type="button"
                            onClick={() => onSelectEvent(rel.id)}
                            className={`w-full px-2 py-1.5 flex items-center justify-between gap-2 text-left font-mono text-[11px] cursor-pointer transition-colors ${
                              isCurrent
                                ? 'bg-surface-high text-fg-primary'
                                : 'hover:bg-surface-high/60 text-fg-secondary'
                            }`}
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className={`px-1 py-0.5 rounded-sm text-[9px] font-semibold uppercase border shrink-0 ${relMeta.badgeClasses}`}
                              >
                                {rel.action}
                              </span>
                              <span className="truncate">
                                {rel.path || rel.host || NOT_RECORDED}
                              </span>
                            </div>
                            <span className="text-[10px] text-fg-muted shrink-0">
                              {new Date(rel.datetime).toLocaleTimeString()}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </section>

              {/* 6. Raw data (collapsed by default) */}
              <section
                style={{
                  backgroundColor: 'var(--glass-panel-card-bg)',
                  borderColor: 'var(--glass-panel-border)',
                }}
                className="rounded-lg border overflow-hidden"
              >
                <div className="flex items-center justify-between px-3 py-2">
                  <button
                    type="button"
                    onClick={() => setRawExpanded((v) => !v)}
                    aria-expanded={rawExpanded}
                    className="flex items-center gap-1.5 text-xs font-semibold text-fg-primary hover:text-secondary cursor-pointer flex-1 text-left"
                  >
                    {rawExpanded ? (
                      <CaretDown size={12} />
                    ) : (
                      <CaretRight size={12} />
                    )}
                    <BracketsCurly size={14} className="text-secondary" />
                    <span>Raw data</span>
                  </button>
                  {rawJsonString && (
                    <button
                      type="button"
                      onClick={() => void handleCopy('raw', rawJsonString)}
                      aria-label="Copy raw JSON"
                      title="Copy raw JSON"
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-subtle bg-surface-lowest/70 text-[10px] font-mono text-fg-muted hover:text-fg-primary cursor-pointer"
                    >
                      {copiedKey === 'raw' ? (
                        <>
                          <Check size={11} className="text-primary" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy size={11} />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
                {rawExpanded && (
                  <div className="px-3 pb-3 border-t border-subtle/60 pt-2">
                    <pre className="max-h-56 overflow-auto rounded bg-surface-lowest p-2.5 font-mono text-[10px] text-fg-secondary leading-relaxed">
                      {rawJsonString || NOT_RECORDED}
                    </pre>
                  </div>
                )}
              </section>
            </>
          ) : null}
        </div>

        {/* Footer actions */}
        {event && !loading && !notFound && !error && (
          <footer
            style={{ borderColor: 'var(--glass-panel-border)' }}
            className="px-3 py-2 border-t flex items-center gap-1.5 flex-nowrap overflow-x-auto no-scrollbar shrink-0 bg-surface-lowest/70"
          >
            <button
              type="button"
              onClick={() => void handleCopy('summary', summaryCopyText)}
              title="Copy event summary"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-default bg-surface-container hover:bg-surface-high text-[11px] font-medium text-fg-primary whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedKey === 'summary' ? (
                <Check size={12} className="text-primary" />
              ) : (
                <Copy size={12} />
              )}
              <span>{copiedKey === 'summary' ? 'Copied' : 'Summary'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleCopy('footer-ip', event.clientIP)}
              title="Copy visitor IP"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-default bg-surface-container hover:bg-surface-high text-[11px] font-medium text-fg-primary whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedKey === 'footer-ip' ? (
                <Check size={12} className="text-primary" />
              ) : (
                <Copy size={12} />
              )}
              <span>{copiedKey === 'footer-ip' ? 'Copied' : 'Copy IP'}</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleIpFilter(event.clientIP)}
              aria-pressed={isIpFiltered}
              title="Show only events from this IP"
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                isIpFiltered
                  ? 'border-primary/50 bg-on-primary/50 text-primary'
                  : 'border-default bg-surface-container hover:bg-surface-high text-fg-primary'
              }`}
            >
              <Funnel size={12} />
              <span>{isIpFiltered ? 'Filtered' : 'Filter IP'}</span>
            </button>

            {detail?.cloudflareDashboardUrl && (
              <a
                href={detail.cloudflareDashboardUrl}
                target="_blank"
                rel="noopener noreferrer"
                title="Open in Cloudflare Dashboard"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-default bg-surface-container hover:bg-surface-high text-[11px] font-medium text-fg-primary whitespace-nowrap shrink-0 ml-auto"
              >
                <span>Cloudflare</span>
                <ArrowSquareOut size={12} />
              </a>
            )}
          </footer>
        )}
      </aside>
    </div>,
    document.body
  );
};
