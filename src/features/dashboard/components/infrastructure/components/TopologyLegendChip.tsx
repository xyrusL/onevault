import React from 'react';
import {
  Broadcast,
  CaretDown,
  CaretUp,
  Cloud,
  Cpu,
  Database,
  HardDrives,
  Monitor,
} from '@phosphor-icons/react';
import { STATUS_CSS } from '../topology.utils';

interface TopologyLegendChipProps {
  open: boolean;
  onToggle: () => void;
}

const CornerBrackets: React.FC = () => (
  <>
    <span className="pointer-events-none absolute top-0 left-0 w-2 h-2 border-t border-l border-cyan-400/70" />
    <span className="pointer-events-none absolute top-0 right-0 w-2 h-2 border-t border-r border-cyan-400/70" />
    <span className="pointer-events-none absolute bottom-0 left-0 w-2 h-2 border-b border-l border-cyan-400/70" />
    <span className="pointer-events-none absolute bottom-0 right-0 w-2 h-2 border-b border-r border-cyan-400/70" />
  </>
);

export const TopologyLegendChip: React.FC<TopologyLegendChipProps> = ({ open, onToggle }) => {
  if (!open) {
    return (
      <button
        type="button"
        onClick={onToggle}
        title="Toggle legend (L)"
        aria-expanded={false}
        className="pointer-events-auto absolute bottom-2.5 left-2.5 z-20 inline-flex items-center gap-1.5 bg-[#04070d]/85 backdrop-blur-md border border-cyan-400/25 px-2.5 py-1 font-mono text-[11px] uppercase tracking-wider text-cyan-200 hover:text-white hover:border-cyan-400/50 cursor-pointer"
      >
        <CornerBrackets />
        <span>Legend</span>
        <CaretUp size={11} weight="bold" className="text-cyan-400" />
      </button>
    );
  }

  return (
    <div className="pointer-events-auto absolute inset-x-2.5 bottom-2.5 z-20 bg-[#04070d]/90 backdrop-blur-md border border-cyan-400/25 px-3 py-2 shadow-2xl">
      <CornerBrackets />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 font-mono text-[11px] uppercase tracking-wider text-slate-300">
        {/* Collapse chip */}
        <button
          type="button"
          onClick={onToggle}
          title="Collapse legend (L)"
          aria-expanded={true}
          className="inline-flex items-center gap-1 text-cyan-300 hover:text-white cursor-pointer whitespace-nowrap shrink-0 pr-2 border-r border-cyan-400/20"
        >
          <span>Legend</span>
          <CaretDown size={11} weight="bold" />
        </button>

        {/* Group 1: HEALTH */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-cyan-400/80 whitespace-nowrap">Health:</span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="h-2 w-2 rounded-full shrink-0" style={{ background: STATUS_CSS.ok }} />
            OK &lt;100ms
          </span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="h-2 w-2 rounded-full shrink-0" style={{ background: STATUS_CSS.degraded }} />
            Warn 100-300ms
          </span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="h-2 w-2 rounded-full shrink-0" style={{ background: STATUS_CSS.down }} />
            Slow &gt;300ms/5xx
          </span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="h-2 w-2 rounded-full shrink-0" style={{ background: STATUS_CSS.threat }} />
            Threat
          </span>
        </div>

        <span className="hidden md:inline-block h-3.5 w-px bg-cyan-400/20" />

        {/* Group 2: NODE TYPES */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-cyan-400/80 whitespace-nowrap">Nodes:</span>
          <span className="inline-flex items-center gap-1 whitespace-nowrap">
            <Monitor size={12} weight="duotone" className="text-cyan-300 shrink-0" />
            Client
          </span>
          <span className="inline-flex items-center gap-1 whitespace-nowrap">
            <Broadcast size={12} weight="duotone" className="text-cyan-300 shrink-0" />
            Edge POP
          </span>
          <span className="inline-flex items-center gap-1 whitespace-nowrap">
            <Cpu size={12} weight="duotone" className="text-cyan-300 shrink-0" />
            Worker
          </span>
          <span className="inline-flex items-center gap-1 whitespace-nowrap">
            <HardDrives size={12} weight="duotone" className="text-cyan-300 shrink-0" />
            API
          </span>
          <span className="inline-flex items-center gap-1 whitespace-nowrap">
            <Database size={12} weight="duotone" className="text-cyan-300 shrink-0" />
            Database
          </span>
          <span className="inline-flex items-center gap-1 whitespace-nowrap">
            <Cloud size={12} weight="duotone" className="text-cyan-300 shrink-0" />
            External
          </span>
        </div>

        <span className="hidden md:inline-block h-3.5 w-px bg-cyan-400/20" />

        {/* Group 3: FLOW */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-400">
          <span className="text-cyan-400/80 whitespace-nowrap">Flow:</span>
          <span className="whitespace-nowrap">Thickness = Vol</span>
          <span className="whitespace-nowrap">Dashed = Probe/Err</span>
          <span className="whitespace-nowrap">Speed = 1/Latency</span>
        </div>
      </div>
    </div>
  );
};
