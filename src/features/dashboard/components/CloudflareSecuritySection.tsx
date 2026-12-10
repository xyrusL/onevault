import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CloudCheck,
  Funnel,
  Globe,
  ShieldCheck,
  ShieldWarning,
  WarningOctagon,
  X,
} from '@phosphor-icons/react';
import { useFirewallEventDetail } from '../hooks/useFirewallEventDetail';
import type {
  CloudflareSecurityTelemetry,
  DashboardTimeRange,
  DdosDefenseTelemetry,
} from '../types/dashboard.types';
import { classifyFirewallAction } from '../utils/firewall-event.utils';
import { FirewallEventDetailPanel } from './FirewallEventDetailPanel';

interface CloudflareSecuritySectionProps {
  securityTelemetry?: CloudflareSecurityTelemetry;
  ddosDefense?: DdosDefenseTelemetry;
  timeRange: DashboardTimeRange;
  searchQuery?: string;
}

export const CloudflareSecuritySection: React.FC<CloudflareSecuritySectionProps> = ({
  securityTelemetry,
  ddosDefense,
  timeRange,
  searchQuery = '',
}) => {
  const hasLive = Boolean(securityTelemetry?.hasLiveCloudflareData);
  const liveAttacks = securityTelemetry?.liveAttackCount ?? 0;
  const totalRequests = securityTelemetry?.totalRequests7d ?? 0;
  const totalThreats = securityTelemetry?.totalThreats7d ?? 0;
  const totalFwEvents = securityTelemetry?.totalFirewallEvents ?? 0;

  const dailyData = useMemo(
    () =>
      (securityTelemetry?.dailyMetrics ?? []).map((d) => ({
        date: d.date.slice(5),
        requests: d.requests,
        threats: d.threats,
      })),
    [securityTelemetry?.dailyMetrics]
  );

  const mitigations = useMemo(() => {
    const map = securityTelemetry?.mitigationsByAction ?? {};
    const entries = Object.entries(map).sort((a, b) => b[1] - a[1]);
    const total = entries.reduce((sum, [, v]) => sum + v, 0) || 1;
    return entries.map(([action, count]) => ({
      action,
      count,
      pct: Math.round((count / total) * 100),
    }));
  }, [securityTelemetry?.mitigationsByAction]);

  const topCountries = useMemo(() => {
    const list = securityTelemetry?.topThreatCountries ?? [];
    const max = list[0]?.threats || 1;
    return list.slice(0, 6).map((c) => ({
      ...c,
      pct: Math.round((c.threats / max) * 100),
    }));
  }, [securityTelemetry?.topThreatCountries]);

  const [ipFilter, setIpFilter] = useState<string | null>(null);
  const {
    selectedEventId,
    detail,
    loading: detailLoading,
    error: detailError,
    notFound: detailNotFound,
    openEvent,
    navigateToEvent,
    closeEvent,
    retry: retryDetail,
  } = useFirewallEventDetail();

  const rowRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const lastTriggerIdRef = useRef<string | null>(null);
  const wasPanelOpenRef = useRef(false);

  useEffect(() => {
    const isOpen = Boolean(selectedEventId);
    if (wasPanelOpenRef.current && !isOpen && lastTriggerIdRef.current) {
      const targetBtn = rowRefs.current.get(lastTriggerIdRef.current);
      targetBtn?.focus();
    }
    wasPanelOpenRef.current = isOpen;
  }, [selectedEventId]);

  const filteredEvents = useMemo(() => {
    const events = securityTelemetry?.recentFirewallEvents ?? [];
    const q = searchQuery.trim().toLowerCase();
    return events
      .filter((evt) => {
        if (ipFilter && evt.clientIP !== ipFilter) return false;
        if (!q) return true;
        return (
          evt.host.toLowerCase().includes(q) ||
          evt.clientIP.toLowerCase().includes(q) ||
          evt.clientCountryName.toLowerCase().includes(q) ||
          evt.action.toLowerCase().includes(q) ||
          evt.source.toLowerCase().includes(q)
        );
      })
      .slice(0, 12);
  }, [securityTelemetry?.recentFirewallEvents, searchQuery, ipFilter]);

  const selectedIndex = useMemo(
    () =>
      selectedEventId
        ? filteredEvents.findIndex((evt) => evt.id === selectedEventId)
        : -1,
    [filteredEvents, selectedEventId]
  );

  const canGoPrev = selectedIndex > 0;
  const canGoNext =
    selectedIndex >= 0 && selectedIndex < filteredEvents.length - 1;

  const handleRowOpen = useCallback(
    (id: string) => {
      lastTriggerIdRef.current = id;
      openEvent(id);
    },
    [openEvent]
  );

  const handlePrevEvent = useCallback(() => {
    if (selectedIndex > 0) {
      const target = filteredEvents[selectedIndex - 1];
      if (target) {
        lastTriggerIdRef.current = target.id;
        navigateToEvent(target.id);
      }
    }
  }, [filteredEvents, selectedIndex, navigateToEvent]);

  const handleNextEvent = useCallback(() => {
    if (selectedIndex >= 0 && selectedIndex < filteredEvents.length - 1) {
      const target = filteredEvents[selectedIndex + 1];
      if (target) {
        lastTriggerIdRef.current = target.id;
        navigateToEvent(target.id);
      }
    }
  }, [filteredEvents, selectedIndex, navigateToEvent]);

  const handleToggleIpFilter = useCallback((ip: string) => {
    setIpFilter((curr) => (curr === ip ? null : ip));
  }, []);

  const rangeLabel = timeRange === '30d' ? '30d' : '7d';

  return (
    <section className="space-y-3 rounded-lg border border-default bg-surface-low p-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 flex-wrap">
          <CloudCheck size={18} weight="duotone" className="text-secondary" />
          <h2 className="font-sans text-sm font-semibold text-fg-primary">
            Cloudflare Domain &amp; Edge Security
          </h2>
          {liveAttacks > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-sm bg-error-container/60 border border-error/40 px-2 py-0.5 font-mono text-[11px] font-semibold text-error">
              <span className="h-1.5 w-1.5 rounded-full bg-error animate-pulse" />
              {liveAttacks} Active Attacks (15m)
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-sm bg-on-primary/60 border border-primary/30 px-2 py-0.5 font-mono text-[11px] font-semibold text-primary">
              <span className="h-1.5 w-1.5 rounded-full bg-primary" />
              {hasLive ? 'Edge Clear' : 'Standby'}
            </span>
          )}
        </div>

        {ddosDefense && (
          <span className="font-mono text-[11px] text-fg-muted">
            {ddosDefense.cloudflareSource} · POP {ddosDefense.edgeColo}
          </span>
        )}
      </div>

      {/* 4 Cloudflare Domain Security KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 font-mono">
        <div className="rounded-md border border-default bg-surface-lowest p-3">
          <div className="flex items-center justify-between text-[11px] text-fg-secondary uppercase">
            <span>Edge Requests ({rangeLabel})</span>
            <Globe size={13} className="text-secondary" />
          </div>
          <div className="text-xl font-semibold text-fg-primary tabular-nums mt-1">
            {totalRequests.toLocaleString()}
          </div>
          <div className="text-[11px] text-fg-muted mt-0.5">
            {hasLive ? 'Cloudflare GraphQL' : 'Awaiting CF token'}
          </div>
        </div>

        <div className="rounded-md border border-default bg-surface-lowest p-3">
          <div className="flex items-center justify-between text-[11px] text-error uppercase">
            <span>Threats Mitigated ({rangeLabel})</span>
            <WarningOctagon size={13} className="text-error" />
          </div>
          <div className="text-xl font-semibold text-error tabular-nums mt-1">
            {totalThreats.toLocaleString()}
          </div>
          <div className="text-[11px] text-fg-muted mt-0.5">
            {totalRequests > 0
              ? `${((totalThreats / totalRequests) * 100).toFixed(2)}% of traffic`
              : '0.00% of traffic'}
          </div>
        </div>

        <div className="rounded-md border border-default bg-surface-lowest p-3">
          <div className="flex items-center justify-between text-[11px] text-tertiary uppercase">
            <span>Firewall Events</span>
            <ShieldWarning size={13} className="text-tertiary" />
          </div>
          <div className="text-xl font-semibold text-tertiary tabular-nums mt-1">
            {totalFwEvents.toLocaleString()}
          </div>
          <div className="text-[11px] text-fg-muted mt-0.5">
            {Object.keys(securityTelemetry?.mitigationsByAction ?? {}).length} mitigation actions
          </div>
        </div>

        <div className="rounded-md border border-default bg-surface-lowest p-3">
          <div className="flex items-center justify-between text-[11px] text-primary uppercase">
            <span>Active Attacks (15m)</span>
            <ShieldCheck size={13} className="text-primary" />
          </div>
          <div
            className={`text-xl font-semibold tabular-nums mt-1 ${
              liveAttacks > 0 ? 'text-error' : 'text-primary'
            }`}
          >
            {liveAttacks}
          </div>
          <div className="text-[11px] text-fg-muted mt-0.5">
            {securityTelemetry?.liveThreatCountries?.length ?? 0} source regions
          </div>
        </div>
      </div>

      {/* Daily Traffic vs Threats Chart + Mitigations & Threat Countries */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <div className="lg:col-span-2 rounded-md border border-default bg-surface-lowest p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-sans text-xs font-semibold text-fg-primary">
              Daily Edge Requests vs. Threats
            </span>
            <span className="font-mono text-[11px] text-fg-muted">
              {dailyData.length} days
            </span>
          </div>

          {dailyData.length === 0 ? (
            <div className="h-44 flex items-center justify-center text-xs text-fg-muted">
              No Cloudflare daily metrics returned for this window.
            </div>
          ) : (
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={dailyData}
                  margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="cfSecReqGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#7BD0FF" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#7BD0FF" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--surface-high)" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 10, fill: 'var(--fg-muted)', fontFamily: 'Roboto Mono, monospace' }}
                    axisLine={{ stroke: 'var(--border-default)' }}
                    tickLine={false}
                  />
                  <YAxis
                    yAxisId="left"
                    tick={{ fontSize: 10, fill: 'var(--fg-muted)', fontFamily: 'Roboto Mono, monospace' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis yAxisId="right" orientation="right" hide />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--surface-low)',
                      border: '1px solid var(--border-default)',
                      borderRadius: '8px',
                      fontSize: '11px',
                      fontFamily: 'Roboto Mono, monospace',
                    }}
                  />
                  <Area
                    yAxisId="left"
                    type="monotone"
                    dataKey="requests"
                    name="Requests"
                    stroke="#7BD0FF"
                    strokeWidth={2}
                    fill="url(#cfSecReqGrad)"
                    isAnimationActive={false}
                  />
                  <Bar
                    yAxisId="right"
                    dataKey="threats"
                    name="Threats"
                    fill="#EF4444"
                    radius={[3, 3, 0, 0]}
                    barSize={10}
                    isAnimationActive={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Mitigations & Top Threat Countries */}
        <div className="rounded-md border border-default bg-surface-lowest p-3 space-y-3">
          <div className="space-y-1.5">
            <div className="font-sans text-xs font-semibold text-fg-primary">
              Mitigations by Action
            </div>
            {mitigations.length === 0 ? (
              <div className="text-[11px] text-fg-muted">No firewall mitigations recorded</div>
            ) : (
              <div className="space-y-1.5">
                {mitigations.slice(0, 4).map((m) => (
                  <div key={m.action} className="space-y-0.5 font-mono text-[11px]">
                    <div className="flex justify-between text-fg-secondary">
                      <span className="uppercase">{m.action}</span>
                      <span className="tabular-nums text-fg-primary font-semibold">
                        {m.count} ({m.pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-surface-container overflow-hidden">
                      <div
                        className="h-full bg-secondary"
                        style={{ width: `${m.pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-2 border-t border-subtle space-y-1.5">
            <div className="font-sans text-xs font-semibold text-fg-primary">
              Top Threat Countries
            </div>
            {topCountries.length === 0 ? (
              <div className="text-[11px] text-fg-muted">No threat origins recorded</div>
            ) : (
              <div className="space-y-1.5">
                {topCountries.slice(0, 4).map((c) => (
                  <div key={c.countryCode} className="space-y-0.5 font-mono text-[11px]">
                    <div className="flex justify-between text-fg-secondary">
                      <span className="truncate">
                        {c.countryName} ({c.countryCode})
                      </span>
                      <span className="tabular-nums text-error font-semibold">
                        {c.threats}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-surface-container overflow-hidden">
                      <div
                        className="h-full bg-error"
                        style={{ width: `${c.pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Edge Defense Shield Layers */}
      {ddosDefense && ddosDefense.defenseLayers.length > 0 && (
        <div className="space-y-1.5 pt-1">
          <div className="font-sans text-[11px] font-semibold text-fg-secondary">
            Edge Shield Layers
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-2">
            {ddosDefense.defenseLayers.map((layer) => (
              <div
                key={layer.id}
                title={layer.description}
                className={`flex items-center gap-2 rounded-md border px-2.5 py-1.5 font-mono text-[11px] min-w-0 ${
                  layer.enabled
                    ? 'bg-on-primary/40 border-primary/30 text-primary'
                    : 'bg-surface-container border-default text-fg-muted'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                    layer.enabled ? 'bg-primary' : 'bg-fg-muted'
                  }`}
                />
                <span className="truncate">{layer.name}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recent Cloudflare Firewall Events */}
      <div className="rounded-md border border-default bg-surface-lowest overflow-hidden">
        <div className="px-3 py-2 border-b border-subtle flex items-center justify-between gap-2">
          <span className="font-sans text-xs font-semibold text-fg-primary truncate">
            Recent Cloudflare Firewall Events ({filteredEvents.length})
          </span>
          <span className="font-mono text-[11px] text-fg-muted shrink-0">
            WAF · Rate Limit · Bot Fight
          </span>
        </div>

        {ipFilter && (
          <div className="px-3 py-1.5 border-b border-subtle bg-surface-container/60 flex items-center justify-between gap-2 text-[11px] font-mono">
            <span className="inline-flex items-center gap-1.5 text-fg-secondary truncate">
              <Funnel size={12} className="text-primary shrink-0" />
              <span>Filtered IP:</span>
              <span className="text-fg-primary font-semibold">{ipFilter}</span>
            </span>
            <button
              type="button"
              onClick={() => setIpFilter(null)}
              aria-label="Clear IP filter"
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-default bg-surface-low hover:bg-surface-high text-fg-secondary hover:text-fg-primary cursor-pointer shrink-0"
            >
              <X size={11} />
              <span>Clear</span>
            </button>
          </div>
        )}

        {filteredEvents.length === 0 ? (
          <div className="py-6 text-center text-xs text-fg-muted">
            {ipFilter
              ? `No recent firewall events from IP ${ipFilter}.`
              : searchQuery
                ? `No firewall events matching "${searchQuery}".`
                : 'No recent Cloudflare firewall events.'}
          </div>
        ) : (
          <div className="divide-y divide-subtle max-h-60 overflow-y-auto">
            {filteredEvents.map((evt) => {
              const actionMeta = classifyFirewallAction(evt.action);
              const isSelected = selectedEventId === evt.id;

              return (
                <button
                  key={evt.id}
                  ref={(el) => {
                    if (el) {
                      rowRefs.current.set(evt.id, el);
                    } else {
                      rowRefs.current.delete(evt.id);
                    }
                  }}
                  type="button"
                  onClick={() => handleRowOpen(evt.id)}
                  aria-current={isSelected ? 'true' : undefined}
                  className={`w-full text-left px-3 py-2 flex items-center justify-between gap-3 text-xs font-mono border-l-2 transition-colors cursor-pointer active:!transform-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus ${
                    isSelected
                      ? `bg-surface-high ${actionMeta.selectedBorderClass}`
                      : `border-l-transparent hover:bg-surface-high/60 ${actionMeta.hoverBorderClass} focus-visible:bg-surface-high/60`
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <span
                      className={`px-1.5 py-0.5 rounded-sm text-[10px] font-semibold uppercase border shrink-0 ${actionMeta.badgeClasses}`}
                    >
                      {evt.action}
                    </span>
                    <span className="text-fg-primary font-semibold shrink-0">
                      {evt.clientIP}
                    </span>
                    <span className="text-fg-muted shrink-0">
                      ({evt.clientCountryName})
                    </span>
                    <span className="text-fg-secondary truncate min-w-0">
                      {evt.host}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-fg-muted shrink-0">
                    <span className="hidden sm:inline">{evt.source}</span>
                    <span className="hidden sm:inline">·</span>
                    <span>{new Date(evt.datetime).toLocaleTimeString()}</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <FirewallEventDetailPanel
        isOpen={Boolean(selectedEventId)}
        detail={detail}
        loading={detailLoading}
        error={detailError}
        notFound={detailNotFound}
        canGoPrev={canGoPrev}
        canGoNext={canGoNext}
        activeIpFilter={ipFilter}
        onPrev={handlePrevEvent}
        onNext={handleNextEvent}
        onSelectEvent={(id) => navigateToEvent(id)}
        onToggleIpFilter={handleToggleIpFilter}
        onRetry={retryDetail}
        onClose={closeEvent}
      />
    </section>
  );
};
