import React from 'react';
import { List, X } from '@phosphor-icons/react';
import type { MapGeoCountryStats } from '../../types/dashboard.types';
import { countryCodeToFlag, MAP_FLOW_VISUALS } from '../../utils/map-hud.utils';

interface MapActiveCountriesPanelProps {
  countries: MapGeoCountryStats[];
  selectedCountryCode: string | null;
  hoveredCountryCode: string | null;
  isOpen: boolean;
  onToggle: () => void;
  onSelectCountry: (country: MapGeoCountryStats) => void;
  onHoverCountryCode: (code: string | null) => void;
}

export const MapActiveCountriesPanel: React.FC<MapActiveCountriesPanelProps> = ({
  countries,
  selectedCountryCode,
  hoveredCountryCode,
  isOpen,
  onToggle,
  onSelectCountry,
  onHoverCountryCode,
}) => {
  const normalizedHover = hoveredCountryCode?.toUpperCase() ?? null;

  return (
    <div className="relative flex flex-col items-start">
      <button
        type="button"
        onClick={() => {
          if (isOpen) onHoverCountryCode(null);
          onToggle();
        }}
        aria-expanded={isOpen}
        className={`inline-flex items-center gap-1.5 rounded border px-2 py-1 font-mono text-[10px] uppercase tracking-wider cursor-pointer transition-colors ${
          isOpen
            ? 'border-cyan-400/60 bg-cyan-950/60 text-cyan-200'
            : 'border-white/15 bg-[#0a0f0d]/85 text-fg-secondary hover:text-fg-primary hover:border-cyan-400/40'
        }`}
      >
        <List size={12} />
        <span>Active countries ({countries.length})</span>
      </button>

      {isOpen && (
        <aside
          aria-label="Active countries ranked by activity"
          className="mt-1.5 w-64 max-h-64 flex flex-col rounded-lg border border-cyan-500/25 bg-[#070b0a]/95 overflow-hidden"
        >
          <div className="px-2.5 py-1.5 border-b border-white/10 flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-wider text-cyan-300 font-semibold">
              Active Countries ({countries.length})
            </span>
            <button
              type="button"
              onClick={() => {
                onHoverCountryCode(null);
                onToggle();
              }}
              aria-label="Close active countries panel"
              className="text-fg-muted hover:text-fg-primary cursor-pointer"
            >
              <X size={12} />
            </button>
          </div>

          {countries.length === 0 ? (
            <div className="p-3 text-center font-mono text-[10px] text-fg-muted">
              No active countries in this range.
            </div>
          ) : (
            <div className="divide-y divide-white/5 overflow-y-auto">
              {countries.map((c) => {
                const total = Math.max(1, c.requests);
                const accPct = (c.accessRequests / total) * 100;
                const apiPct = (c.apiCalls / total) * 100;
                const blkPct = (c.blocked / total) * 100;
                const chlPct = (c.challenged / total) * 100;
                const susPct = (c.suspicious / total) * 100;
                const isSelected = selectedCountryCode === c.code;
                const isHovered = normalizedHover === c.code.toUpperCase();
                const flag = countryCodeToFlag(c.code);

                return (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => onSelectCountry(c)}
                    onMouseEnter={() => onHoverCountryCode(c.code)}
                    onMouseLeave={() => onHoverCountryCode(null)}
                    onFocus={() => onHoverCountryCode(c.code)}
                    onBlur={() => onHoverCountryCode(null)}
                    className={`w-full px-2.5 py-1.5 text-left transition-colors cursor-pointer space-y-1 ${
                      isSelected
                        ? 'bg-cyan-950/50 border-l-2 border-l-cyan-400'
                        : isHovered
                          ? 'bg-cyan-950/30 border-l-2 border-l-cyan-400/70'
                          : 'hover:bg-white/[0.04] border-l-2 border-l-transparent'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5 font-mono text-[11px]">
                      <span className="truncate text-fg-primary font-medium">
                        {flag ? `${flag} ` : ''}
                        {c.name}{' '}
                        <span className="text-fg-muted text-[10px]">{c.code}</span>
                      </span>
                      <span
                        className={`shrink-0 text-[10px] tabular-nums font-semibold ${
                          c.threats > 0 ? 'text-error' : 'text-fg-secondary'
                        }`}
                      >
                        {c.threats > 0 ? `${c.threats} thr` : `${c.requests} req`}
                      </span>
                    </div>

                    {/* Category stacked bar */}
                    <div className="h-1 w-full rounded-full bg-white/5 overflow-hidden flex">
                      {accPct > 0 && (
                        <div
                          style={{
                            width: `${accPct}%`,
                            backgroundColor: MAP_FLOW_VISUALS.access.color,
                          }}
                        />
                      )}
                      {apiPct > 0 && (
                        <div
                          style={{
                            width: `${apiPct}%`,
                            backgroundColor: MAP_FLOW_VISUALS.api.color,
                          }}
                        />
                      )}
                      {blkPct > 0 && (
                        <div
                          style={{
                            width: `${blkPct}%`,
                            backgroundColor: MAP_FLOW_VISUALS.blocked.color,
                          }}
                        />
                      )}
                      {chlPct > 0 && (
                        <div
                          style={{
                            width: `${chlPct}%`,
                            backgroundColor: MAP_FLOW_VISUALS.challenged.color,
                          }}
                        />
                      )}
                      {susPct > 0 && (
                        <div
                          style={{
                            width: `${susPct}%`,
                            backgroundColor: MAP_FLOW_VISUALS.suspicious.color,
                          }}
                        />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </aside>
      )}
    </div>
  );
};
