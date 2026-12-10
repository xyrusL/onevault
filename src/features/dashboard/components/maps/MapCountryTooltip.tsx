import { forwardRef } from 'react';
import { ShieldSlash, ShieldWarning } from '@phosphor-icons/react';
import { countryCodeToFlag } from '../../utils/map-hud.utils';
import { getDominantFlowColor } from '../../utils/map-target-lock.utils';
import type { HoveredCountryPayload } from './GlobeHudView';

interface MapCountryTooltipProps {
  hovered: HoveredCountryPayload | null;
  containerWidth: number;
}

export const MapCountryTooltip = forwardRef<HTMLDivElement, MapCountryTooltipProps>(
  ({ hovered, containerWidth }, ref) => {
    if (!hovered) return null;

    const flag = countryCodeToFlag(hovered.code);
    const s = hovered.stats;
    const accentColor = getDominantFlowColor(s);
    const cardW = s ? 224 : 204;
    const left = Math.min(Math.max(12, hovered.x + 24), Math.max(12, containerWidth - cardW - 12));
    const top = Math.max(14, hovered.y - (s ? 62 : 28));

    return (
      <div
        ref={ref}
        style={{
          transform: `translate3d(${left}px, ${top}px, 0)`,
          borderColor: `${accentColor}5c`,
        }}
        className={`pointer-events-none absolute top-0 left-0 z-30 ${
          s ? 'w-56' : 'w-auto max-w-[220px]'
        } rounded-md border bg-[#060908]/95 px-2.5 py-2 font-mono text-[10px]`}
      >
        {/* Subtle matte FUI corner ticks */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-0 h-2 w-2 border-t border-l"
          style={{ borderColor: accentColor }}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-0 right-0 h-2 w-2 border-t border-r"
          style={{ borderColor: accentColor }}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-0 h-2 w-2 border-b border-l"
          style={{ borderColor: accentColor }}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-0 bottom-0 h-2 w-2 border-r border-b"
          style={{ borderColor: accentColor }}
        />

        <div className="flex items-center justify-between gap-2 pb-1 border-b border-white/10">
          <span className="font-sans text-xs font-semibold text-fg-primary truncate">
            {flag ? `${flag} ` : ''}
            {hovered.name}
          </span>
          <span className="text-fg-muted shrink-0">{hovered.code}</span>
        </div>

        {!s ? (
          <div className="pt-1 text-fg-muted whitespace-nowrap">No traffic in range</div>
        ) : (
          <div className="pt-1.5 space-y-1 text-fg-secondary tabular-nums">
            <div className="grid grid-cols-3 gap-1">
              <div>
                <span className="text-fg-muted">REQ </span>
                <span className="text-fg-primary font-semibold">{s.requests}</span>
              </div>
              <div>
                <span className="text-fg-muted">API </span>
                <span className="text-primary font-semibold">{s.apiCalls}</span>
              </div>
              <div>
                <span className="text-fg-muted">ACC </span>
                <span className="text-secondary font-semibold">{s.accessRequests}</span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-1">
              <div>
                <span className="text-fg-muted">THR </span>
                <span className={s.threats > 0 ? 'text-error font-semibold' : 'text-fg-primary'}>
                  {s.threats}
                </span>
              </div>
              <div className="inline-flex items-center gap-0.5">
                <ShieldSlash size={10} className="text-error shrink-0" />
                <span>{s.blocked}</span>
              </div>
              <div className="inline-flex items-center gap-0.5">
                <ShieldWarning size={10} className="text-tertiary shrink-0" />
                <span>{s.challenged}</span>
              </div>
            </div>

            <div className="text-[9.5px] text-fg-muted pt-0.5 border-t border-white/5">
              Last seen: {new Date(s.lastSeenAt).toLocaleTimeString()}
            </div>
          </div>
        )}
      </div>
    );
  }
);

MapCountryTooltip.displayName = 'MapCountryTooltip';
