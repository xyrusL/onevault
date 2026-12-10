import React from 'react';
import {
  Gauge,
  Lightning,
  ShieldSlash,
  ShieldWarning,
  Users,
  X,
} from '@phosphor-icons/react';
import type { MapGeoCountryStats } from '../../types/dashboard.types';
import { countryCodeToFlag, MAP_FLOW_VISUALS } from '../../utils/map-hud.utils';

interface MapPinnedCountryStripProps {
  country: MapGeoCountryStats;
  onClose: () => void;
}

export const MapPinnedCountryStrip: React.FC<MapPinnedCountryStripProps> = ({
  country,
  onClose,
}) => {
  const flag = countryCodeToFlag(country.code);
  const total = Math.max(1, country.requests);

  const bars = [
    {
      label: 'Access',
      value: country.accessRequests,
      color: MAP_FLOW_VISUALS.access.color,
      icon: <Users size={11} />,
    },
    {
      label: 'API',
      value: country.apiCalls,
      color: MAP_FLOW_VISUALS.api.color,
      icon: <Lightning size={11} />,
    },
    {
      label: 'Blocked',
      value: country.blocked,
      color: MAP_FLOW_VISUALS.blocked.color,
      icon: <ShieldSlash size={11} />,
    },
    {
      label: 'Challenged',
      value: country.challenged,
      color: MAP_FLOW_VISUALS.challenged.color,
      icon: <ShieldWarning size={11} />,
    },
    {
      label: 'Rate Limit',
      value: country.rateLimited,
      color: MAP_FLOW_VISUALS.challenged.color,
      icon: <Gauge size={11} />,
    },
  ];

  return (
    <div className="rounded-lg border border-cyan-500/35 bg-[#070b0a]/95 p-3 font-mono text-xs space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-sans text-sm font-semibold text-fg-primary truncate">
            {flag ? `${flag} ` : ''}
            {country.name}
          </span>
          <span className="text-[11px] text-fg-muted">{country.code}</span>
          <span className="text-[10px] text-cyan-300 border border-cyan-500/30 bg-cyan-950/40 rounded px-1.5 py-0.5">
            {country.requests.toLocaleString()} total · last seen{' '}
            {new Date(country.lastSeenAt).toLocaleTimeString()}
          </span>
        </div>

        <button
          type="button"
          onClick={onClose}
          title="Clear pinned country (Esc)"
          aria-label="Clear pinned country"
          className="inline-flex items-center justify-center w-6 h-6 rounded border border-white/10 bg-white/5 text-fg-muted hover:text-fg-primary cursor-pointer"
        >
          <X size={12} />
        </button>
      </div>

      {/* Category bars */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {bars.map((b) => {
          const pct = Math.min(100, Math.round((b.value / total) * 100));
          return (
            <div
              key={b.label}
              className="rounded border border-white/10 bg-white/[0.02] px-2 py-1.5 space-y-1"
            >
              <div className="flex items-center justify-between text-[10px] text-fg-secondary">
                <span className="inline-flex items-center gap-1" style={{ color: b.color }}>
                  {b.icon}
                  <span>{b.label}</span>
                </span>
                <span className="font-semibold text-fg-primary tabular-nums">{b.value}</span>
              </div>
              <div className="h-1 w-full rounded-full bg-white/5 overflow-hidden">
                <div
                  className="h-full"
                  style={{ width: `${b.value > 0 ? Math.max(6, pct) : 0}%`, backgroundColor: b.color }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Last 5 firewall events from this country (sanitized, no raw IPs) */}
      <div className="space-y-1">
        <div className="text-[10px] uppercase tracking-wider text-fg-muted">
          Recent Events from {country.name} ({country.recentEvents.length})
        </div>
        {country.recentEvents.length === 0 ? (
          <div className="text-[11px] text-fg-muted py-1">
            No firewall events recorded for this country in the selected range.
          </div>
        ) : (
          <div className="divide-y divide-white/5 rounded border border-white/10 bg-black/30 overflow-hidden">
            {country.recentEvents.slice(0, 5).map((ev) => (
              <div
                key={ev.id}
                className="px-2.5 py-1 flex items-center justify-between gap-2 text-[11px]"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="h-1.5 w-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: MAP_FLOW_VISUALS[ev.category].color }}
                  />
                  <span className="uppercase font-semibold text-fg-primary shrink-0">
                    {ev.action}
                  </span>
                  <span className="text-fg-secondary truncate">
                    {ev.host || 'edge'}
                    {ev.path ? ev.path : ''}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[10px] text-fg-muted shrink-0">
                  <span className="hidden sm:inline">{ev.source}</span>
                  <span>{new Date(ev.datetime).toLocaleTimeString()}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
