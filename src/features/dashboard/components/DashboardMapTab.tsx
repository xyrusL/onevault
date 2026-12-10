import React, { useMemo, useState } from 'react';
import {
  Broadcast,
  Globe,
  Lightning,
  MapTrifold,
  ShieldCheck,
  ShieldSlash,
  ShieldWarning,
  Users,
} from '@phosphor-icons/react';
import { useMapGeoTelemetry } from '../hooks/useMapGeoTelemetry';
import type {
  CustomDateRange,
  DashboardStats,
  DashboardTimeRange,
  MapGeoPopNode,
  MapGeoTelemetry,
} from '../types/dashboard.types';
import {
  MAP_POP_COLORS,
  type MapHudLayerFilter,
} from '../utils/map-hud.utils';
import { MapProtectionBadge, WorldMapHudStage } from './maps';

interface DashboardMapTabProps {
  stats: DashboardStats;
  timeRange: DashboardTimeRange;
  customRange?: CustomDateRange;
  onOpenSecurity?: () => void;
}

export const DashboardMapTab: React.FC<DashboardMapTabProps> = ({
  stats,
  timeRange,
  customRange,
  onOpenSecurity,
}) => {
  const [mapMode, setMapMode] = useState<'globe' | 'flat'>('globe');
  const [layer, setLayer] = useState<MapHudLayerFilter>('all');
  const [focusedPop, setFocusedPop] = useState<MapGeoPopNode | null>(null);

  const {
    geo: liveGeo,
    loading,
    error,
    connectionMode,
    liveBlockPulseNonce,
    rollingLog,
    newAttackCountryCode,
    refresh,
  } = useMapGeoTelemetry(timeRange, customRange);

  const edge = stats.globalEdge;

  const effectiveGeo: MapGeoTelemetry = useMemo(() => {
    if (liveGeo) return liveGeo;
    return {
      range: timeRange,
      from: Date.now() - 5 * 60_000,
      to: Date.now(),
      generatedAt: Date.now(),
      viewerPop: {
        colo: edge?.viewerColo || 'MNL',
        city: edge?.viewerCity || 'Local',
        countryCode: edge?.viewerCountry || 'PH',
        lat: edge?.viewerLat ?? 14.5995,
        lng: edge?.viewerLng ?? 120.9842,
        rttMs: edge?.clientTcpRttMs ?? null,
      },
      totals: {
        requests: 0,
        apiCalls: 0,
        accessRequests: 0,
        threats: 0,
        activeCountries: 0,
        activePops: 0,
      },
      activeCountries: [],
      flows: [],
      pops: [
        {
          colo: edge?.viewerColo || 'MNL',
          city: edge?.viewerCity || 'Local',
          countryCode: edge?.viewerCountry || 'PH',
          lat: edge?.viewerLat ?? 14.5995,
          lng: edge?.viewerLng ?? 120.9842,
          requests: 0,
          threats: 0,
          avgLatencyMs: edge?.clientTcpRttMs ?? null,
          status: 'normal',
          isViewerPop: true,
        },
      ],
      protection: {
        state: 'active',
        reason: 'Loading real firewall telemetry...',
        totalThreats: 0,
        blocked: 0,
        challenged: 0,
        rateLimited: 0,
        suspicious: 0,
        reachedOriginCount: null,
        lastFirewallEventAt: null,
        topAttackingCountries: [],
        topTargetedHost: null,
        recentEvents: [],
      },
    };
  }, [liveGeo, timeRange, edge]);

  const prot = effectiveGeo.protection;

  return (
    <div className="space-y-2.5">
      {/* Compact 2x2 (mobile) / 4x1 (desktop) Edge & Security KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-2.5 font-mono">
        <div className="rounded-lg border border-default bg-surface-low px-3 py-2">
          <div className="text-[10px] uppercase text-fg-muted">Edge Signals</div>
          <div className="text-base font-semibold text-fg-primary tabular-nums mt-0.5">
            {effectiveGeo.totals.requests.toLocaleString()}
          </div>
          <div className="text-[10px] text-fg-secondary truncate">
            {effectiveGeo.totals.activeCountries} active countries ·{' '}
            {effectiveGeo.totals.activePops} POPs
          </div>
        </div>

        {/* Upgraded DDoS & Threats Stat Card */}
        <div className="rounded-lg border border-default bg-surface-low px-3 py-2 space-y-1">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[10px] uppercase text-fg-muted">DDoS &amp; Threats</span>
            <MapProtectionBadge
              protection={prot}
              pulseNonce={liveBlockPulseNonce}
              onOpenSecurity={onOpenSecurity}
            />
          </div>

          <div className="flex items-baseline justify-between gap-2">
            <span className="text-base font-semibold text-error tabular-nums">
              {prot.totalThreats.toLocaleString()}
            </span>
            <span className="text-[10px] text-fg-secondary truncate">
              <span className="inline-flex items-center gap-0.5 text-error">
                <ShieldSlash size={10} />
                {prot.blocked}
              </span>
              {' · '}
              <span className="text-tertiary">{prot.challenged} chg</span>
              {' · '}
              <span>{prot.rateLimited} rl</span>
            </span>
          </div>

          <div className="text-[9.5px] text-fg-muted truncate">
            {prot.reachedOriginCount !== null
              ? `${prot.reachedOriginCount} reached origin`
              : 'No unmitigated attack events recorded'}
          </div>

          <div className="text-[9.5px] text-fg-secondary truncate">
            {prot.topAttackingCountries.length > 0
              ? `Top: ${prot.topAttackingCountries
                  .map((c) => `${c.code} (${c.threats})`)
                  .join(', ')}`
              : 'Top sources: None'}
            {prot.topTargetedHost ? ` · ${prot.topTargetedHost.host}` : ''}
          </div>
        </div>

        <div className="rounded-lg border border-default bg-surface-low px-3 py-2">
          <div className="text-[10px] uppercase text-primary flex items-center justify-between">
            <span>Your POP</span>
            <ShieldCheck size={12} />
          </div>
          <div className="text-base font-semibold text-fg-primary tabular-nums mt-0.5 truncate">
            {effectiveGeo.viewerPop.colo} · {effectiveGeo.viewerPop.city}
          </div>
          <div className="text-[10px] text-fg-secondary truncate">
            {effectiveGeo.viewerPop.rttMs !== null
              ? `${effectiveGeo.viewerPop.rttMs}ms RTT`
              : 'RTT not recorded'}
          </div>
        </div>

        <div className="rounded-lg border border-default bg-surface-low px-3 py-2">
          <div className="text-[10px] uppercase text-fg-muted">Transport</div>
          <div className="text-base font-semibold text-secondary tabular-nums mt-0.5 truncate">
            {edge?.httpProtocol || 'HTTP/3'} · {edge?.tlsVersion || 'TLSv1.3'}
          </div>
          <div className="text-[10px] text-fg-secondary truncate">
            {stats.apiHealth?.endpoints.length ?? 6} APIs live
          </div>
        </div>
      </div>

      {/* Interactive Layer Switcher + Projection Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-default bg-surface-low px-3 py-2">
        <div
          role="tablist"
          aria-label="Map telemetry layer"
          className="inline-flex items-center gap-0.5 rounded bg-surface-lowest border border-default p-0.5"
        >
          {(
            [
              { id: 'all', label: 'All', icon: <Globe size={12} /> },
              { id: 'threats', label: 'DDoS', icon: <ShieldWarning size={12} /> },
              { id: 'api', label: 'API', icon: <Lightning size={12} /> },
              { id: 'access', label: 'Access', icon: <Users size={12} /> },
            ] as const
          ).map((item) => {
            const active = layer === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setLayer(item.id)}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-sm text-[11px] font-semibold cursor-pointer ${
                  active
                    ? 'bg-fg-primary text-canvas'
                    : 'text-fg-secondary hover:text-fg-primary'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <div
          role="tablist"
          aria-label="Map projection"
          className="inline-flex items-center gap-0.5 rounded bg-surface-lowest border border-default p-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mapMode === 'globe'}
            onClick={() => setMapMode('globe')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-sm text-[11px] font-semibold cursor-pointer ${
              mapMode === 'globe'
                ? 'bg-fg-primary text-canvas'
                : 'text-fg-secondary hover:text-fg-primary'
            }`}
          >
            <Globe size={13} />
            <span>3D</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mapMode === 'flat'}
            onClick={() => setMapMode('flat')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-sm text-[11px] font-semibold cursor-pointer ${
              mapMode === 'flat'
                ? 'bg-fg-primary text-canvas'
                : 'text-fg-secondary hover:text-fg-primary'
            }`}
          >
            <MapTrifold size={13} />
            <span>2D</span>
          </button>
        </div>
      </div>

      {/* Real-Data Sci-Fi HUD World Map Card */}
      <WorldMapHudStage
        mode={mapMode}
        geo={effectiveGeo}
        layer={layer}
        loading={loading}
        error={error}
        connectionMode={connectionMode}
        liveBlockPulseNonce={liveBlockPulseNonce}
        rollingLog={rollingLog}
        newAttackCountryCode={newAttackCountryCode}
        focusedPop={focusedPop}
        onOpenSecurity={onOpenSecurity}
        onRetry={refresh}
      />

      {/* POP Chips Row: clickable to focus POP, shows load indicator + current RTT */}
      {effectiveGeo.pops.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {effectiveGeo.pops.slice(0, 10).map((pop) => {
            const isFocused = focusedPop?.colo === pop.colo;
            const isBusy = pop.status === 'busy';
            const ringColor = pop.isViewerPop
              ? MAP_POP_COLORS.viewerAccent
              : isBusy
                ? MAP_POP_COLORS.busyRing
                : MAP_POP_COLORS.normalRing;
            const loadBars =
              pop.requests > 400 ? 3 : pop.requests > 40 ? 2 : pop.requests > 0 ? 1 : 0;

            return (
              <button
                key={`pop-chip-${pop.colo}`}
                type="button"
                onClick={() => setFocusedPop({ ...pop })}
                title={`${pop.city} (${pop.colo}) · ${pop.requests} reqs · ${pop.status}`}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono text-[11px] transition-colors cursor-pointer ${
                  isFocused
                    ? 'border-cyan-400/70 bg-cyan-950/50 text-fg-primary'
                    : isBusy
                      ? 'border-amber-500/40 bg-surface-low text-fg-primary hover:bg-surface-container'
                      : 'border-default bg-surface-low text-fg-secondary hover:text-fg-primary hover:bg-surface-container'
                }`}
              >
                <Broadcast size={11} style={{ color: ringColor }} />
                <span className="font-semibold text-fg-primary">{pop.colo}</span>
                <span className="text-fg-muted">{pop.countryCode}</span>

                {/* Mini load indicator */}
                <span className="inline-flex items-end gap-[1.5px] h-2.5" aria-hidden="true">
                  {[1, 2, 3].map((lvl) => (
                    <span
                      key={lvl}
                      className="w-[2px] rounded-xs"
                      style={{
                        height: `${lvl * 3 + 1}px`,
                        backgroundColor:
                          lvl <= loadBars ? ringColor : 'rgba(148, 163, 184, 0.25)',
                      }}
                    />
                  ))}
                </span>

                {pop.avgLatencyMs !== null && (
                  <span className="text-[10px] text-fg-muted tabular-nums">
                    {pop.avgLatencyMs}ms
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
