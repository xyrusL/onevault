import React from 'react';
import { X } from '@phosphor-icons/react';
import type { TopologyNode, TopologyNodeDetail } from '../topology.types';
import {
  STATUS_CSS,
  STATUS_LABEL,
  fmtClock,
  fmtMs,
  fmtPct,
  fmtRate,
  renderNodeIcon,
} from '../topology.utils';

interface TopologyDetailStripProps {
  node: TopologyNode;
  detail: TopologyNodeDetail | null;
  loading: boolean;
  onClose: () => void;
}

const Sparkline: React.FC<{ values: number[]; color: string }> = ({ values, color }) => {
  if (values.length === 0) {
    return (
      <div className="h-10 flex items-center justify-center border border-cyan-400/20 bg-black/50 font-mono text-[10px] uppercase tracking-wider text-slate-500">
        No latency history
      </div>
    );
  }
  const w = 180;
  const h = 40;
  const pad = 3;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(1, max - min);
  const pts = values.map((v, i) => {
    const x = values.length === 1 ? w / 2 : pad + (i / (values.length - 1)) * (w - pad * 2);
    const y = h - pad - ((v - min) / span) * (h - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const area = `${pad},${h - pad} ${pts.join(' ')} ${w - pad},${h - pad}`;

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      className="w-full h-10 border border-cyan-400/20 bg-black/50"
    >
      <polygon points={area} fill={color} fillOpacity={0.14} />
      <polyline
        fill="none"
        stroke={color}
        strokeWidth={1.5}
        strokeLinejoin="round"
        points={pts.join(' ')}
      />
    </svg>
  );
};

export const TopologyDetailStrip: React.FC<TopologyDetailStripProps> = ({
  node,
  detail,
  loading,
  onClose,
}) => {
  const color = STATUS_CSS[node.status];
  const historyVals =
    node.meta?.source === 'probe'
      ? (detail?.probes ?? []).map((p) => p.latencyMs)
      : (detail?.history ?? []).filter((b) => b.count > 0).map((b) => b.avgMs);
  const last5 = (detail?.recent ?? []).slice(0, 5);

  return (
    <div className="pointer-events-auto absolute inset-x-2.5 bottom-2.5 z-30 bg-[#04070d]/92 backdrop-blur-md border border-cyan-400/30 p-2.5 shadow-2xl">
      <span className="pointer-events-none absolute top-0 left-0 w-2 h-2 border-t border-l border-cyan-300" />
      <span className="pointer-events-none absolute top-0 right-0 w-2 h-2 border-t border-r border-cyan-300" />
      <span className="pointer-events-none absolute bottom-0 left-0 w-2 h-2 border-b border-l border-cyan-300" />
      <span className="pointer-events-none absolute bottom-0 right-0 w-2 h-2 border-b border-r border-cyan-300" />

      <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-cyan-400/20">
        <div className="flex items-center gap-2 min-w-0">
          <span style={{ color }}>{renderNodeIcon(node, 14)}</span>
          <span className="font-mono text-xs font-semibold text-white uppercase tracking-wider truncate">
            {node.label}
          </span>
          <span
            className="inline-flex items-center gap-1 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider border shrink-0"
            style={{ color, borderColor: `${color}55`, backgroundColor: `${color}15` }}
          >
            {STATUS_LABEL[node.status]}
          </span>
          <span className="hidden sm:inline font-mono text-[10px] uppercase tracking-wider text-slate-400 tabular-nums">
            p50 {fmtMs(node.metrics.p50)} · p95 {fmtMs(node.metrics.p95)} · err{' '}
            {fmtPct(node.metrics.errRate)} · {fmtRate(node.metrics.reqPerMin)}/m
          </span>
        </div>

        <button
          type="button"
          onClick={onClose}
          title="Clear selection (Esc)"
          aria-label="Close node detail"
          className="inline-flex items-center justify-center w-6 h-6 bg-white/5 border border-cyan-400/25 text-slate-400 hover:text-white cursor-pointer shrink-0"
        >
          <X size={12} weight="bold" />
        </button>
      </div>

      <div className="mt-2 grid grid-cols-1 md:grid-cols-12 gap-2.5 items-start">
        <div className="md:col-span-4 space-y-1">
          <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-cyan-300/80">
            <span>{node.meta?.source === 'probe' ? 'Probe Latency' : 'Latency Sparkline'}</span>
            {loading && <span className="text-cyan-300">Loading...</span>}
          </div>
          <Sparkline
            values={historyVals}
            color={node.meta?.source === 'probe' ? '#7df9ff' : color}
          />
        </div>

        <div className="md:col-span-8 space-y-1">
          <div className="font-mono text-[10px] uppercase tracking-wider text-cyan-300/80">
            Last 5 Requests
          </div>
          {last5.length === 0 ? (
            <div className="h-10 flex items-center px-2.5 border border-cyan-400/20 bg-black/50 font-mono text-[10px] uppercase tracking-wider text-slate-500">
              {loading ? 'Loading recent requests...' : 'No request rows in range'}
            </div>
          ) : (
            <div className="border border-cyan-400/20 bg-black/50 divide-y divide-white/5 font-mono text-[10px] tabular-nums">
              {last5.map((r) => (
                <div key={r.id} className="flex items-center justify-between gap-2 px-2 py-0.5">
                  <div className="min-w-0 flex items-center gap-1.5">
                    <span className="text-slate-500">{fmtClock(r.ts)}</span>
                    <span
                      className={
                        r.threat
                          ? 'text-fuchsia-400'
                          : r.status >= 500
                            ? 'text-rose-400'
                            : r.status >= 400
                              ? 'text-amber-300'
                              : 'text-emerald-300'
                      }
                    >
                      {r.status}
                    </span>
                    <span className="text-slate-300">{r.method}</span>
                    <span className="text-slate-400 truncate">{r.route}</span>
                  </div>
                  <div className="shrink-0 flex items-center gap-2 text-slate-300">
                    <span>{fmtMs(r.ms)}</span>
                    <span className="text-slate-500">{r.pop}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
