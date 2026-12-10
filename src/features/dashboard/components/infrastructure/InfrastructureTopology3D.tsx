import React, { useEffect, useRef, useState } from 'react';
import { ArrowsClockwise, CornersOut } from '@phosphor-icons/react';
import type {
  ApiEndpointHealth,
  CustomDateRange,
  DashboardGlobalEdgeStats,
  DashboardTimeRange,
} from '../../types/dashboard.types';
import { TopologyDetailStrip } from './components/TopologyDetailStrip';
import { TopologyLegendChip } from './components/TopologyLegendChip';
import { TopologyTooltip } from './components/TopologyTooltip';
import {
  TopologySceneEngine,
  type TopologyHoverEvent,
} from './engine/TopologySceneEngine';
import { useTopologyTelemetry } from './hooks/useTopologyTelemetry';
import type {
  TopologyLayer,
  TopologyNode,
  TopologyNodeDetail,
} from './topology.types';

interface InfrastructureTopology3DProps {
  endpoints?: ApiEndpointHealth[];
  overallStatus?: 'operational' | 'degraded' | 'down';
  globalEdge?: DashboardGlobalEdgeStats;
  d1Connected?: boolean;
  timeRange?: DashboardTimeRange;
  customRange?: CustomDateRange;
  onSelectEndpoint?: (ep: ApiEndpointHealth) => void;
}

const LAYER_OPTIONS: { id: TopologyLayer; label: string }[] = [
  { id: 'all', label: 'All Layers' },
  { id: 'traffic', label: 'Traffic Flow' },
  { id: 'health', label: 'Health Status' },
];

export const InfrastructureTopology3D: React.FC<InfrastructureTopology3DProps> = ({
  timeRange = 'live',
  customRange,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const labelCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<TopologySceneEngine | null>(null);

  const [layer, setLayer] = useState<TopologyLayer>('all');
  const [autoOrbit, setAutoOrbit] = useState(true);
  const [legendOpen, setLegendOpen] = useState(false);
  const [hover, setHover] = useState<TopologyHoverEvent | null>(null);
  const [selectedNode, setSelectedNode] = useState<TopologyNode | null>(null);
  const [nodeDetail, setNodeDetail] = useState<TopologyNodeDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const { graph, loading, error, connection, subscribeBatches, fetchNodeDetail } =
    useTopologyTelemetry(timeRange, customRange);

  const fetchNodeDetailRef = useRef(fetchNodeDetail);
  fetchNodeDetailRef.current = fetchNodeDetail;

  useEffect(() => {
    const container = containerRef.current;
    const labelCanvas = labelCanvasRef.current;
    if (!container || !labelCanvas) return;

    const engine = new TopologySceneEngine(container, labelCanvas, {
      onHover: (ev) => setHover(ev),
      onSelect: (node) => {
        setSelectedNode(node);
        setNodeDetail(null);
        if (node) {
          setDetailLoading(true);
          void fetchNodeDetailRef.current(node.id).then((detail) => {
            setNodeDetail(detail);
            setDetailLoading(false);
          });
        }
      },
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (graph && engineRef.current) {
      engineRef.current.setGraph(graph);
    }
  }, [graph]);

  useEffect(() => {
    if (!selectedNode) return;
    setDetailLoading(true);
    void fetchNodeDetail(selectedNode.id).then((detail) => {
      setNodeDetail(detail);
      setDetailLoading(false);
    });
  }, [selectedNode?.id, fetchNodeDetail]);

  useEffect(() => {
    return subscribeBatches((batch) => {
      engineRef.current?.ingestBatch(batch);
    });
  }, [subscribeBatches]);

  useEffect(() => {
    engineRef.current?.setLayer(layer);
  }, [layer]);

  useEffect(() => {
    engineRef.current?.setAutoOrbit(autoOrbit);
  }, [autoOrbit]);

  // Keyboard shortcuts inside map: Esc clears selection, F fits view, L toggles legend
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) {
        return;
      }
      if (e.key === 'Escape' && selectedNode) {
        setSelectedNode(null);
        setNodeDetail(null);
        engineRef.current?.setSelected(null);
      } else if ((e.key === 'f' || e.key === 'F') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        engineRef.current?.fitView();
      } else if ((e.key === 'l' || e.key === 'L') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        setLegendOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedNode]);

  const liveBadge =
    timeRange !== 'live'
      ? { label: `Replay · ${timeRange}`, dot: 'bg-cyan-400', cls: 'text-cyan-300 border-cyan-400/30' }
      : connection === 'sse'
        ? { label: 'Live SSE', dot: 'bg-emerald-400 animate-pulse', cls: 'text-emerald-300 border-emerald-400/30' }
        : connection === 'polling'
          ? { label: 'Polling 5s', dot: 'bg-amber-400', cls: 'text-amber-300 border-amber-400/30' }
          : connection === 'offline'
            ? { label: 'Offline', dot: 'bg-rose-400', cls: 'text-rose-300 border-rose-400/30' }
            : { label: 'Connecting', dot: 'bg-slate-400', cls: 'text-slate-300 border-cyan-400/20' };

  return (
    <section className="rounded-lg border border-default bg-surface-low p-4 space-y-3">
      {/* Card Header: preserves original title, subtitle, layer buttons & Auto-Orbit toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-sans text-sm font-semibold text-fg-primary">
            Interactive 3D Edge-to-D1 Topology
          </h2>
          <p className="text-xs text-fg-secondary">
            Real-time request paths, latency health, and route clusters across Edge POPs, Worker, APIs, and D1.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex items-center gap-0.5 rounded-md border border-default bg-surface-lowest p-0.5">
            {LAYER_OPTIONS.map((opt) => {
              const active = layer === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setLayer(opt.id)}
                  className={`px-2 py-1 rounded-sm text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-fg-primary text-canvas'
                      : 'text-fg-secondary hover:text-fg-primary hover:bg-surface-high'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setAutoOrbit((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
              autoOrbit
                ? 'border-primary/40 bg-on-primary/40 text-primary'
                : 'border-default bg-surface-container text-fg-secondary hover:text-fg-primary'
            }`}
          >
            <ArrowsClockwise size={13} weight="bold" className={autoOrbit ? 'animate-spin' : ''} />
            <span>Auto-Orbit</span>
          </button>
        </div>
      </div>

      {/* 3D FUI Holo Viewport Box */}
      <div
        ref={containerRef}
        className="relative w-full h-[460px] sm:h-[510px] rounded-lg border border-cyan-400/20 bg-[#04070d] overflow-hidden select-none"
      >
        <canvas
          ref={labelCanvasRef}
          className="pointer-events-none absolute inset-0 z-10 block w-full h-full"
        />

        {/* Subtle FUI vignette + micro scanlines */}
        <div
          className="pointer-events-none absolute inset-0 z-10"
          style={{
            background:
              'radial-gradient(circle at center, transparent 58%, rgba(2, 4, 10, 0.72) 100%)',
          }}
        />
        <div
          className="pointer-events-none absolute inset-0 z-10 opacity-[0.035]"
          style={{
            backgroundImage:
              'repeating-linear-gradient(0deg, rgba(125, 211, 252, 0.6) 0px, rgba(125, 211, 252, 0.6) 1px, transparent 1px, transparent 3px)',
          }}
        />

        {/* Four FUI corner brackets */}
        <span className="pointer-events-none absolute top-1.5 left-1.5 z-20 w-3.5 h-3.5 border-t border-l border-cyan-400/55" />
        <span className="pointer-events-none absolute top-1.5 right-1.5 z-20 w-3.5 h-3.5 border-t border-r border-cyan-400/55" />
        <span className="pointer-events-none absolute bottom-1.5 left-1.5 z-20 w-3.5 h-3.5 border-b border-l border-cyan-400/55" />
        <span className="pointer-events-none absolute bottom-1.5 right-1.5 z-20 w-3.5 h-3.5 border-b border-r border-cyan-400/55" />

        {/* Top-right compact Live SSE indicator + Fit View (F) */}
        <div className="pointer-events-auto absolute top-2.5 right-2.5 z-20 flex items-center gap-1.5">
          <span
            className={`inline-flex items-center gap-1.5 bg-[#04070d]/80 backdrop-blur-md border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider ${liveBadge.cls}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${liveBadge.dot}`} />
            {liveBadge.label}
          </span>

          <button
            type="button"
            onClick={() => engineRef.current?.fitView()}
            title="Fit view (F)"
            aria-label="Fit view"
            className="inline-flex items-center gap-1 bg-[#04070d]/80 backdrop-blur-md border border-cyan-400/25 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-cyan-200 hover:text-white hover:border-cyan-400/55 cursor-pointer"
          >
            <CornersOut size={11} weight="bold" />
            <span>Fit</span>
          </button>
        </div>

        {/* Loading / Error / Honest Empty State */}
        {loading && !graph && (
          <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
            <span className="bg-[#04070d]/85 border border-cyan-400/30 px-3 py-1.5 font-mono text-xs uppercase tracking-wider text-cyan-300">
              Initializing 3D holographic link...
            </span>
          </div>
        )}

        {error && !graph && (
          <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
            <span className="bg-[#04070d]/90 border border-rose-500/40 px-3 py-1.5 font-mono text-xs text-rose-300">
              {error}
            </span>
          </div>
        )}

        {graph && graph.empty && (
          <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
            <span className="bg-[#04070d]/80 border border-cyan-400/25 px-3 py-1.5 font-mono text-xs uppercase tracking-wider text-slate-300">
              No traffic in this range
            </span>
          </div>
        )}

        {/* Hover Tooltip */}
        {hover && selectedNode?.id !== hover.node.id && (
          <TopologyTooltip node={hover.node} x={hover.x} y={hover.y} />
        )}

        {/* Collapsible Horizontal Legend Strip (bottom edge, collapsed by default, L toggles) */}
        {!selectedNode && (
          <TopologyLegendChip
            open={legendOpen}
            onToggle={() => setLegendOpen((prev) => !prev)}
          />
        )}

        {/* Compact Detail Strip on Node Click */}
        {selectedNode && (
          <TopologyDetailStrip
            node={selectedNode}
            detail={nodeDetail}
            loading={detailLoading}
            onClose={() => {
              setSelectedNode(null);
              setNodeDetail(null);
              engineRef.current?.setSelected(null);
            }}
          />
        )}
      </div>
    </section>
  );
};
