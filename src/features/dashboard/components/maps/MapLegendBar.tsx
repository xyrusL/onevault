import React, { useEffect, useState } from 'react';
import {
  Broadcast,
  CaretDown,
  CaretUp,
} from '@phosphor-icons/react';
import type { MapFlowCategory } from '../../types/dashboard.types';
import {
  MAP_FLOW_VISUALS,
  MAP_POP_COLORS,
  type MapHudLayerFilter,
} from '../../utils/map-hud.utils';

const LEGEND_SEEN_STORAGE_KEY = 'onevault.map.legend.seen.v2';

interface MapLegendBarProps {
  layer: MapHudLayerFilter;
  onEmphasizeCategory?: (category: MapFlowCategory | null) => void;
}

export const MapLegendBar: React.FC<MapLegendBarProps> = ({
  layer,
  onEmphasizeCategory,
}) => {
  const [expanded, setExpanded] = useState<boolean>(() => {
    try {
      const seen = localStorage.getItem(LEGEND_SEEN_STORAGE_KEY);
      if (!seen) {
        localStorage.setItem(LEGEND_SEEN_STORAGE_KEY, '1');
        return true;
      }
      return false;
    } catch {
      return false;
    }
  });
  const [hoveredTip, setHoveredTip] = useState<MapFlowCategory | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'l' || e.key === 'L') {
        e.preventDefault();
        setExpanded((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const visibleFlowItems = Object.values(MAP_FLOW_VISUALS).filter((item) => {
    if (layer === 'all') return true;
    if (layer === 'threats') {
      return (
        item.category === 'blocked' ||
        item.category === 'challenged' ||
        item.category === 'suspicious'
      );
    }
    if (layer === 'api') return item.category === 'api';
    return item.category === 'access';
  });

  const handleItemEnter = (cat: MapFlowCategory) => {
    setHoveredTip(cat);
    onEmphasizeCategory?.(cat);
  };

  const handleItemLeave = () => {
    setHoveredTip(null);
    onEmphasizeCategory?.(null);
  };

  return (
    <div className="relative font-mono text-[11px] font-medium uppercase tracking-wider leading-none">
      {/* Expanded upward 3-column grid (dot, name, meaning) + Node types */}
      {expanded && (
        <div
          role="region"
          aria-label="Expanded map legend"
          className="absolute left-0 right-0 bottom-full mb-1.5 z-30 rounded-md border border-cyan-500/30 bg-[#080d0b] px-3 py-2.5 shadow-lg space-y-2.5"
        >
          <div>
            <div className="text-[10px] text-fg-muted tracking-wider mb-1.5">
              FLOWS
            </div>
            <div className="grid grid-cols-[12px_auto_1fr] items-center gap-x-2.5 gap-y-1">
              {visibleFlowItems.map((item) => (
                <React.Fragment key={item.category}>
                  <span
                    className="h-2 w-2 rounded-full justify-self-center"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="h-5 inline-flex items-center text-fg-primary whitespace-nowrap">
                    {item.shortLabel}
                  </span>
                  <span className="h-5 inline-flex items-center text-fg-secondary normal-case tracking-normal text-[11px] truncate">
                    {item.meaning}
                  </span>
                </React.Fragment>
              ))}
            </div>
          </div>

          <div className="pt-2 border-t border-white/10">
            <div className="text-[10px] text-fg-muted tracking-wider mb-1.5">
              NODES
            </div>
            <div className="grid grid-cols-[12px_auto_1fr] items-center gap-x-2.5 gap-y-1">
              <span
                className="h-2.5 w-2.5 rounded-full border-2 justify-self-center"
                style={{ borderColor: MAP_POP_COLORS.normalRing }}
              />
              <span className="h-5 inline-flex items-center text-fg-primary whitespace-nowrap">
                POP Normal
              </span>
              <span className="h-5 inline-flex items-center text-fg-secondary normal-case tracking-normal text-[11px] truncate">
                Standard edge point of presence
              </span>

              <span
                className="h-2.5 w-2.5 rounded-full border-2 justify-self-center"
                style={{ borderColor: MAP_POP_COLORS.busyRing }}
              />
              <span className="h-5 inline-flex items-center text-fg-primary whitespace-nowrap">
                POP Busy
              </span>
              <span className="h-5 inline-flex items-center text-fg-secondary normal-case tracking-normal text-[11px] truncate">
                Elevated request volume or latency
              </span>

              <Broadcast
                size={11}
                className="justify-self-center"
                style={{ color: MAP_POP_COLORS.viewerAccent }}
              />
              <span className="h-5 inline-flex items-center text-fg-primary whitespace-nowrap">
                Your POP
              </span>
              <span className="h-5 inline-flex items-center text-fg-secondary normal-case tracking-normal text-[11px] truncate">
                Active edge POP serving your session
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Single compact strip docked inside bottom of map frame */}
      <div className="rounded-md border border-cyan-500/25 bg-[#0a0f0d] px-2.5 py-1.5 flex items-center justify-start gap-2.5">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          title="Toggle full legend (L)"
          className="inline-flex items-center gap-1.5 h-5 text-fg-secondary hover:text-fg-primary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-cyan-400 rounded-sm px-1 -ml-1 cursor-pointer whitespace-nowrap shrink-0"
        >
          <span>Legend</span>
          {expanded ? (
            <CaretDown size={11} className="text-cyan-400 shrink-0" />
          ) : (
            <CaretUp size={11} className="text-cyan-400 shrink-0" />
          )}
        </button>

        <span aria-hidden="true" className="h-3.5 w-px bg-white/15 shrink-0" />

        {/* Single-row aligned flow items on sm+, neat equal-column grid on narrow widths */}
        <div className="grid grid-cols-3 sm:flex sm:flex-nowrap items-center gap-x-3 gap-y-1 min-w-0">
          {visibleFlowItems.map((item) => {
            const isTipVisible = hoveredTip === item.category;
            return (
              <div key={item.category} className="relative inline-flex items-center">
                <button
                  type="button"
                  onMouseEnter={() => handleItemEnter(item.category)}
                  onMouseLeave={handleItemLeave}
                  onFocus={() => handleItemEnter(item.category)}
                  onBlur={handleItemLeave}
                  title={item.meaning}
                  aria-label={`${item.shortLabel}: ${item.meaning}`}
                  className="inline-flex items-center gap-1.5 h-5 text-fg-secondary hover:text-fg-primary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-cyan-400 rounded-sm px-1 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: item.color }}
                  />
                  <span>{item.shortLabel}</span>
                </button>

                {isTipVisible && !expanded && (
                  <div
                    role="tooltip"
                    className="pointer-events-none absolute left-0 bottom-full mb-1.5 z-40 rounded border border-cyan-500/35 bg-[#060908] px-2 py-1 text-[10px] font-mono normal-case tracking-normal text-fg-primary whitespace-nowrap shadow-md"
                  >
                    {item.meaning}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
