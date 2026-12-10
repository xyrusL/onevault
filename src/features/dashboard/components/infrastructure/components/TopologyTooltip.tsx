import React from 'react';
import type { TopologyNode } from '../topology.types';
import {
  STATUS_CSS,
  STATUS_LABEL,
  fmtMs,
  fmtPct,
  fmtRate,
  renderNodeIcon,
} from '../topology.utils';

interface TopologyTooltipProps {
  node: TopologyNode;
  x: number;
  y: number;
}

export const TopologyTooltip: React.FC<TopologyTooltipProps> = ({ node, x, y }) => {
  const color = STATUS_CSS[node.status];
  return (
    <div
      className="pointer-events-none absolute z-30 w-60 bg-[#04070d]/92 backdrop-blur-md border border-cyan-400/30 p-2.5 shadow-2xl font-mono text-[11px] text-slate-200"
      style={{
        left: Math.max(10, x + 14),
        top: Math.max(10, y - 12),
      }}
    >
      <span className="absolute top-0 left-0 w-2 h-2 border-t border-l border-cyan-300" />
      <span className="absolute top-0 right-0 w-2 h-2 border-t border-r border-cyan-300" />
      <span className="absolute bottom-0 left-0 w-2 h-2 border-b border-l border-cyan-300" />
      <span className="absolute bottom-0 right-0 w-2 h-2 border-b border-r border-cyan-300" />

      <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-cyan-400/20">
        <span className="inline-flex items-center gap-1.5 font-semibold text-white uppercase tracking-wider min-w-0">
          <span style={{ color }}>{renderNodeIcon(node, 13)}</span>
          <span className="truncate">{node.label}</span>
        </span>
        <span
          className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wider shrink-0"
          style={{ color }}
        >
          <span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />
          {STATUS_LABEL[node.status]}
        </span>
      </div>

      <div className="mt-1.5 grid grid-cols-2 gap-x-2 gap-y-1 tabular-nums text-[10px] uppercase tracking-wider">
        <div className="text-slate-400">
          p50 <span className="text-slate-100">{fmtMs(node.metrics.p50)}</span>
        </div>
        <div className="text-slate-400">
          p95 <span className="text-slate-100">{fmtMs(node.metrics.p95)}</span>
        </div>
        <div className="text-slate-400">
          err <span className="text-slate-100">{fmtPct(node.metrics.errRate, 1)}</span>
        </div>
        <div className="text-slate-400">
          req/m <span className="text-slate-100">{fmtRate(node.metrics.reqPerMin)}</span>
        </div>
      </div>

      {node.probe && (
        <div className="mt-1.5 pt-1 border-t border-cyan-400/20 flex items-center justify-between text-[10px] uppercase tracking-wider text-cyan-300 tabular-nums">
          <span>probe</span>
          <span>
            {fmtMs(node.probe.latencyMs)} · {node.probe.uptimePct.toFixed(1)}%
          </span>
        </div>
      )}
    </div>
  );
};
