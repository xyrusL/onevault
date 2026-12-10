import React, {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ArrowsClockwise,
  Check,
  FastForward,
  MagnifyingGlassMinus,
  MagnifyingGlassPlus,
  Pause,
  Play,
  ShieldSlash,
  ShieldWarning,
  SlidersHorizontal,
  Spinner,
} from '@phosphor-icons/react';
import type {
  MapGeoCountryStats,
  MapGeoPopNode,
  MapGeoTelemetry,
  MapSanitizedEvent,
} from '../../types/dashboard.types';
import {
  filterFlowsByLayer,
  MAP_FLOW_VISUALS,
  type MapHudLayerFilter,
} from '../../utils/map-hud.utils';
import {
  FrameQualityMonitor,
  getQualityConfig,
  readStoredQualityPreference,
  writeStoredQualityPreference,
  type MapQualityLevel,
  type MapQualityPreference,
} from '../../utils/map-quality.utils';
import type {
  HoveredCountryPayload,
  MapImpactFlash,
  MapViewController,
} from './GlobeHudView';
import {
  MapTargetLockOverlay,
  type TargetLockOverlayHandle,
} from './MapTargetLockOverlay';
import { MapActiveCountriesPanel } from './MapActiveCountriesPanel';
import { MapCountryTooltip } from './MapCountryTooltip';
import { MapLegendBar } from './MapLegendBar';
import { MapPinnedCountryStrip } from './MapPinnedCountryStrip';
import { MapProtectionBadge } from './MapProtectionBadge';

const LazyGlobeHudView = React.lazy(() =>
  import('./GlobeHudView').then((m) => ({ default: m.GlobeHudView }))
);
const LazyFlatMapHudView = React.lazy(() =>
  import('./FlatMapHudView').then((m) => ({ default: m.FlatMapHudView }))
);

interface WorldMapHudStageProps {
  mode: 'globe' | 'flat';
  geo: MapGeoTelemetry;
  layer: MapHudLayerFilter;
  loading: boolean;
  error: string | null;
  connectionMode: 'sse' | 'polling' | 'idle';
  liveBlockPulseNonce: number;
  rollingLog: MapSanitizedEvent[];
  newAttackCountryCode: string | null;
  focusedPop: MapGeoPopNode | null;
  onOpenSecurity?: () => void;
  onRetry: () => void;
}

const QUALITY_OPTIONS: Array<{ id: MapQualityPreference; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'high', label: 'High' },
  { id: 'medium', label: 'Medium' },
  { id: 'low', label: 'Low' },
];

export const WorldMapHudStage: React.FC<WorldMapHudStageProps> = ({
  mode,
  geo,
  layer,
  loading,
  error,
  connectionMode,
  liveBlockPulseNonce,
  rollingLog,
  newAttackCountryCode,
  focusedPop,
  onOpenSecurity,
  onRetry,
}) => {
  const frameRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const targetLockRef = useRef<TargetLockOverlayHandle>(null);
  const qualityMenuRef = useRef<HTMLDivElement>(null);
  const controllerRef = useRef<MapViewController | null>(null);
  const stageWidthRef = useRef(680);
  const stageSizeRef = useRef({ width: 680, height: 420 });

  const [isPlaying, setIsPlaying] = useState(true);
  const [speedMult, setSpeedMult] = useState<1 | 2>(1);
  const [autoSpin, setAutoSpin] = useState(true);
  const [activeListOpen, setActiveListOpen] = useState(false);
  const [hovered, setHovered] = useState<HoveredCountryPayload | null>(null);
  const [panelHoveredCode, setPanelHoveredCode] = useState<string | null>(null);
  const [pinnedCountryCode, setPinnedCountryCode] = useState<string | null>(null);
  const [impactFlashes, setImpactFlashes] = useState<MapImpactFlash[]>([]);

  const [isTabHidden, setIsTabHidden] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.hidden : false
  );
  const [isInViewport, setIsInViewport] = useState(true);

  const [qualityPref, setQualityPref] = useState<MapQualityPreference>(() =>
    readStoredQualityPreference()
  );
  const [autoLevel, setAutoLevel] = useState<MapQualityLevel>('high');
  const [staticSnapshot, setStaticSnapshot] = useState(false);
  const [qualityMenuOpen, setQualityMenuOpen] = useState(false);
  const qualityMonitorRef = useRef(new FrameQualityMonitor());

  const effectiveQualityLevel: MapQualityLevel =
    qualityPref === 'auto' ? autoLevel : qualityPref;
  const qualityConfig = useMemo(
    () => getQualityConfig(effectiveQualityLevel),
    [effectiveQualityLevel]
  );

  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  const lastInteractionRef = useRef<number>(0);
  const lastFlashByPopRef = useRef<Map<string, number>>(new Map());
  const prevPulseRef = useRef<number>(liveBlockPulseNonce);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReducedMotion(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Pause rendering when tab is hidden
  useEffect(() => {
    const onVis = () => {
      setIsTabHidden(document.hidden);
      if (!document.hidden) qualityMonitorRef.current.reset();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  // Pause rendering when map card is scrolled out of viewport
  useEffect(() => {
    const el = frameRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((entry) => entry.isIntersecting);
        setIsInViewport(visible);
        if (visible) qualityMonitorRef.current.reset();
      },
      { threshold: 0.05 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Track stage size via debounced ResizeObserver without triggering per-pixel renders
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const apply = () => {
      const width = el.clientWidth || 680;
      const height = el.clientHeight || 420;
      stageWidthRef.current = width;
      stageSizeRef.current = { width, height };
      targetLockRef.current?.syncLayout();
    };
    apply();
    let t: number | null = null;
    const ro = new ResizeObserver(() => {
      if (t !== null) window.clearTimeout(t);
      t = window.setTimeout(apply, 120);
    });
    ro.observe(el);
    return () => {
      if (t !== null) window.clearTimeout(t);
      ro.disconnect();
    };
  }, []);

  // Close quality menu on outside click
  useEffect(() => {
    if (!qualityMenuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (
        qualityMenuRef.current &&
        !qualityMenuRef.current.contains(e.target as Node)
      ) {
        setQualityMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [qualityMenuOpen]);

  // Esc clears pinned country detail strip, panel lock & quality menu
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPinnedCountryCode(null);
        setHovered(null);
        setPanelHoveredCode(null);
        controllerRef.current?.lockCountry(null);
        setQualityMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const markUserInteraction = useCallback(() => {
    lastInteractionRef.current = Date.now();
  }, []);

  // Focus camera when POP chip is clicked
  useEffect(() => {
    if (focusedPop && controllerRef.current) {
      markUserInteraction();
      controllerRef.current.focusLatLng(focusedPop.lat, focusedPop.lng, 1.35);
    }
  }, [focusedPop, markUserInteraction]);

  // Gentle auto-focus on new attack source country in Live mode ONLY if idle > 10s
  useEffect(() => {
    if (geo.range !== 'live' || !newAttackCountryCode || reducedMotion) return;
    if (Date.now() - lastInteractionRef.current < 10_000) return;
    const target = geo.activeCountries.find(
      (c) => c.code.toUpperCase() === newAttackCountryCode.toUpperCase()
    );
    if (target && controllerRef.current) {
      controllerRef.current.focusLatLng(target.lat, target.lng, 1.7);
    }
  }, [geo.range, geo.activeCountries, newAttackCountryCode, reducedMotion]);

  const isViewportActive = !isTabHidden && isInViewport && !staticSnapshot;

  // Rate-limited short (<900ms) impact flashes at serving POP for attack events
  const triggerPopFlash = useCallback(
    (popCode: string, kind: 'blocked' | 'challenged') => {
      if (reducedMotion || !isPlaying || !isViewportActive) return;
      const now = Date.now();
      const last = lastFlashByPopRef.current.get(popCode) ?? 0;
      if (now - last < 1400) return;
      const pop = geo.pops.find((p) => p.colo === popCode) ?? geo.viewerPop;
      lastFlashByPopRef.current.set(popCode, now);
      const id = `${popCode}-${now}`;
      setImpactFlashes((prev) => [
        ...prev.slice(-4),
        { id, lat: pop.lat, lng: pop.lng, kind, createdAt: now },
      ]);
      window.setTimeout(() => {
        setImpactFlashes((prev) => prev.filter((item) => item.id !== id));
      }, 850);
    },
    [geo.pops, geo.viewerPop, reducedMotion, isPlaying, isViewportActive]
  );

  useEffect(() => {
    if (liveBlockPulseNonce > prevPulseRef.current) {
      prevPulseRef.current = liveBlockPulseNonce;
      const newest = rollingLog[0];
      if (newest) {
        triggerPopFlash(
          newest.popCode,
          newest.category === 'blocked' ? 'blocked' : 'challenged'
        );
      }
    }
  }, [liveBlockPulseNonce, rollingLog, triggerPopFlash]);

  useEffect(() => {
    if (reducedMotion || !isPlaying || !isViewportActive || qualityConfig.level === 'low') {
      return;
    }
    const attackFlows = filterFlowsByLayer(geo.flows, layer).filter(
      (f) => f.category === 'blocked' || f.category === 'challenged'
    );
    if (attackFlows.length === 0) return;
    const timer = window.setInterval(() => {
      const sample = attackFlows[Math.floor(Math.random() * attackFlows.length)];
      if (sample) {
        triggerPopFlash(
          sample.popCode,
          sample.category === 'blocked' ? 'blocked' : 'challenged'
        );
      }
    }, Math.round(2400 / speedMult));
    return () => window.clearInterval(timer);
  }, [
    geo.flows,
    layer,
    isPlaying,
    speedMult,
    reducedMotion,
    isViewportActive,
    qualityConfig.level,
    triggerPopFlash,
  ]);

  const visibleFlows = useMemo(
    () => filterFlowsByLayer(geo.flows, layer),
    [geo.flows, layer]
  );

  const pinnedCountry = useMemo(
    () =>
      pinnedCountryCode
        ? geo.activeCountries.find((c) => c.code === pinnedCountryCode) ?? null
        : null,
    [geo.activeCountries, pinnedCountryCode]
  );

  const handleSelectCountry = useCallback((country: MapGeoCountryStats | null) => {
    if (!country) {
      setPinnedCountryCode(null);
      return;
    }
    setPinnedCountryCode(country.code);
    controllerRef.current?.focusLatLng(country.lat, country.lng, 1.4);
  }, []);

  const handlePanelHoverCountryCode = useCallback((code: string | null) => {
    setPanelHoveredCode(code);
    controllerRef.current?.lockCountry(code);
  }, []);

  // Re-sync anchored tooltip placement after React commits hovered card
  useEffect(() => {
    targetLockRef.current?.syncLayout();
  }, [hovered, pinnedCountryCode]);

  // Anchored tooltip stays locked beside the country's target box (no cursor following)
  const handlePointerMoveScreen = useCallback(() => {}, []);

  const panelHoveredCountry = useMemo(
    () =>
      panelHoveredCode
        ? geo.activeCountries.find(
            (c) => c.code.toUpperCase() === panelHoveredCode.toUpperCase()
          ) ?? null
        : null,
    [geo.activeCountries, panelHoveredCode]
  );

  const lockedAnnouncement = useMemo(() => {
    if (hovered) {
      return `Locked target ${hovered.name} (${hovered.code})`;
    }
    if (panelHoveredCountry) {
      return `Locked target ${panelHoveredCountry.name} (${panelHoveredCountry.code})`;
    }
    if (pinnedCountry) {
      return `Pinned target ${pinnedCountry.name} (${pinnedCountry.code})`;
    }
    return '';
  }, [hovered, panelHoveredCountry, pinnedCountry]);

  // Adaptive quality rolling 2s frame monitor
  const handleFrameSample = useCallback(
    (nowMs: number, dtMs: number) => {
      const { nextLevel, triggerStaticFallback } = qualityMonitorRef.current.record(
        nowMs,
        dtMs,
        effectiveQualityLevel,
        qualityPref === 'auto'
      );
      if (nextLevel !== effectiveQualityLevel) {
        setAutoLevel(nextLevel);
      }
      if (triggerStaticFallback) {
        setStaticSnapshot(true);
        setIsPlaying(false);
      }
    },
    [effectiveQualityLevel, qualityPref]
  );

  const handleSelectQuality = (pref: MapQualityPreference) => {
    setQualityPref(pref);
    writeStoredQualityPreference(pref);
    qualityMonitorRef.current.reset();
    if (pref !== 'auto') {
      setStaticSnapshot(false);
    }
    setQualityMenuOpen(false);
  };

  const handleResumeAnimation = () => {
    qualityMonitorRef.current.reset();
    setStaticSnapshot(false);
    setIsPlaying(true);
  };

  const isEmptyWindow =
    !loading && geo.activeCountries.length === 0 && visibleFlows.length === 0;

  return (
    <div
      ref={frameRef}
      className="rounded-lg border border-cyan-500/25 bg-[#060908] overflow-hidden shadow-card flex flex-col"
    >
      {/* Main HUD Map Viewport (corner brackets sit cleanly above docked legend) */}
      <div
        ref={stageRef}
        className="relative h-80 sm:h-[420px] w-full overflow-hidden bg-[#060908]"
      >
        <Suspense
          fallback={
            <div className="w-full h-full flex items-center justify-center font-mono text-xs uppercase tracking-wider text-cyan-300/70">
              Initializing {mode === 'globe' ? '3D Globe' : '2D Map'} HUD...
            </div>
          }
        >
          {mode === 'globe' ? (
            <LazyGlobeHudView
              ref={controllerRef}
              geo={geo}
              visibleFlows={visibleFlows}
              selectedCountryCode={pinnedCountryCode}
              isPlaying={isPlaying && !staticSnapshot}
              speedMult={speedMult}
              autoSpin={autoSpin && !staticSnapshot}
              reducedMotion={reducedMotion || staticSnapshot}
              isViewportActive={isViewportActive}
              quality={qualityConfig}
              impactFlashes={impactFlashes}
              targetLockRef={targetLockRef}
              onUserInteract={markUserInteraction}
              onHoverCountry={setHovered}
              onPointerMoveScreen={handlePointerMoveScreen}
              onSelectCountry={handleSelectCountry}
              onFrameSample={handleFrameSample}
            />
          ) : (
            <LazyFlatMapHudView
              ref={controllerRef}
              geo={geo}
              visibleFlows={visibleFlows}
              selectedCountryCode={pinnedCountryCode}
              isPlaying={isPlaying && !staticSnapshot}
              speedMult={speedMult}
              reducedMotion={reducedMotion || staticSnapshot}
              isViewportActive={isViewportActive}
              quality={qualityConfig}
              impactFlashes={impactFlashes}
              targetLockRef={targetLockRef}
              onUserInteract={markUserInteraction}
              onHoverCountry={setHovered}
              onPointerMoveScreen={handlePointerMoveScreen}
              onSelectCountry={handleSelectCountry}
              onFrameSample={handleFrameSample}
            />
          )}
        </Suspense>

        {/* Direct-DOM Sci-Fi Target Lock Overlay */}
        <MapTargetLockOverlay
          ref={targetLockRef}
          tooltipRef={tooltipRef}
          stageSizeRef={stageSizeRef}
          reducedMotion={reducedMotion || staticSnapshot}
          lowQuality={qualityConfig.level === 'low'}
        />

        {/* Screen-reader live announcement for locked/pinned country */}
        <div className="sr-only" aria-live="polite">
          {lockedAnnouncement}
        </div>

        {/* Static vignette + faint scanlines */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at center, transparent 58%, rgba(0, 0, 0, 0.52) 100%)',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.025]"
          style={{
            backgroundImage:
              'repeating-linear-gradient(to bottom, transparent 0px, transparent 3px, rgba(34, 211, 238, 0.5) 4px)',
          }}
        />

        {/* Sci-Fi HUD Corner Brackets (sit cleanly above docked bottom legend) */}
        <span className="pointer-events-none absolute top-1.5 left-1.5 h-3 w-3 border-t border-l border-cyan-400/55" />
        <span className="pointer-events-none absolute top-1.5 right-1.5 h-3 w-3 border-t border-r border-cyan-400/55" />
        <span className="pointer-events-none absolute bottom-1.5 left-1.5 h-3 w-3 border-b border-l border-cyan-400/55" />
        <span className="pointer-events-none absolute bottom-1.5 right-1.5 h-3 w-3 border-b border-r border-cyan-400/55" />

        {/* Top-Left HUD Header: Protection Status Badge + Active Countries Toggle */}
        <div className="absolute top-2.5 left-2.5 z-20 flex flex-col items-start gap-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <MapProtectionBadge
              protection={geo.protection}
              pulseNonce={liveBlockPulseNonce}
              onOpenSecurity={onOpenSecurity}
            />
            {geo.range === 'live' && (
              <span className="inline-flex items-center gap-1 rounded border border-cyan-500/30 bg-[#0a0f0d] px-1.5 py-1 font-mono text-[9.5px] uppercase tracking-wider text-cyan-300">
                <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" />
                {connectionMode === 'sse' ? 'SSE Live' : 'Poll 7s'}
              </span>
            )}
          </div>

          <MapActiveCountriesPanel
            countries={geo.activeCountries}
            selectedCountryCode={pinnedCountryCode}
            hoveredCountryCode={hovered?.code ?? panelHoveredCode}
            isOpen={activeListOpen}
            onToggle={() => setActiveListOpen((v) => !v)}
            onSelectCountry={(c) => {
              markUserInteraction();
              handleSelectCountry(c);
            }}
            onHoverCountryCode={handlePanelHoverCountryCode}
          />
        </div>

        {/* Top-Right Playback, Quality & Camera Controls (no backdrop blur) */}
        <div className="absolute top-2.5 right-2.5 z-20 flex items-center gap-1 rounded-md border border-cyan-500/25 bg-[#0a0f0d] p-1">
          <button
            type="button"
            onClick={() => {
              markUserInteraction();
              if (staticSnapshot) {
                handleResumeAnimation();
              } else {
                setIsPlaying((p) => !p);
              }
            }}
            title={isPlaying && !staticSnapshot ? 'Pause flow' : 'Play flow'}
            aria-label={isPlaying && !staticSnapshot ? 'Pause flow' : 'Play flow'}
            className="inline-flex items-center rounded px-1.5 py-1 text-[11px] font-mono text-fg-primary hover:bg-white/10 cursor-pointer"
          >
            {isPlaying && !staticSnapshot ? <Pause size={12} /> : <Play size={12} />}
          </button>

          <button
            type="button"
            onClick={() => {
              markUserInteraction();
              setSpeedMult((s) => (s === 1 ? 2 : 1));
            }}
            title="Toggle playback speed"
            aria-label="Toggle playback speed"
            className={`inline-flex items-center gap-0.5 rounded px-1.5 py-1 text-[10px] font-mono font-semibold cursor-pointer ${
              speedMult === 2
                ? 'bg-cyan-400 text-black'
                : 'text-fg-secondary hover:text-fg-primary hover:bg-white/10'
            }`}
          >
            <FastForward size={11} />
            <span>{speedMult}x</span>
          </button>

          {mode === 'globe' && (
            <button
              type="button"
              onClick={() => {
                markUserInteraction();
                setAutoSpin((s) => !s);
              }}
              disabled={reducedMotion || staticSnapshot}
              title={autoSpin ? 'Disable auto-spin' : 'Enable auto-spin'}
              aria-label={autoSpin ? 'Disable auto-spin' : 'Enable auto-spin'}
              className={`inline-flex items-center gap-1 rounded px-1.5 py-1 text-[10px] font-mono font-semibold cursor-pointer disabled:opacity-40 ${
                autoSpin && !reducedMotion && !staticSnapshot
                  ? 'bg-cyan-950/70 text-cyan-300 border border-cyan-500/30'
                  : 'text-fg-secondary hover:text-fg-primary hover:bg-white/10'
              }`}
            >
              <Spinner size={12} />
              <span className="hidden sm:inline">Spin</span>
            </button>
          )}

          {/* Quality selector menu */}
          <div ref={qualityMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setQualityMenuOpen((v) => !v)}
              aria-expanded={qualityMenuOpen}
              aria-label={`Quality: ${qualityPref}`}
              title={`Quality: ${qualityPref.toUpperCase()} (${effectiveQualityLevel})`}
              className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-[10px] font-mono text-fg-secondary hover:text-fg-primary hover:bg-white/10 cursor-pointer"
            >
              <SlidersHorizontal size={12} />
              <span className="hidden md:inline uppercase">
                {qualityPref === 'auto' ? `Auto` : qualityPref}
              </span>
            </button>

            {qualityMenuOpen && (
              <div
                role="menu"
                aria-label="Render quality"
                className="absolute right-0 top-full mt-1.5 z-40 w-36 rounded-md border border-cyan-500/30 bg-[#080d0b] py-1 font-mono text-[10px]"
              >
                <div className="px-2.5 py-1 text-[9px] uppercase tracking-wider text-fg-muted border-b border-white/10">
                  Quality ({effectiveQualityLevel})
                </div>
                {QUALITY_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={qualityPref === opt.id}
                    onClick={() => handleSelectQuality(opt.id)}
                    className="w-full px-2.5 py-1.5 flex items-center justify-between text-left text-fg-secondary hover:text-fg-primary hover:bg-white/10 cursor-pointer"
                  >
                    <span>{opt.label}</span>
                    {qualityPref === opt.id && (
                      <Check size={11} className="text-cyan-400" />
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              markUserInteraction();
              controllerRef.current?.zoomBy(-0.9);
            }}
            title="Zoom in"
            aria-label="Zoom in"
            className="rounded p-1 text-fg-secondary hover:text-fg-primary hover:bg-white/10 cursor-pointer"
          >
            <MagnifyingGlassPlus size={12} />
          </button>

          <button
            type="button"
            onClick={() => {
              markUserInteraction();
              controllerRef.current?.zoomBy(0.9);
            }}
            title="Zoom out"
            aria-label="Zoom out"
            className="rounded p-1 text-fg-secondary hover:text-fg-primary hover:bg-white/10 cursor-pointer"
          >
            <MagnifyingGlassMinus size={12} />
          </button>

          <button
            type="button"
            onClick={() => {
              markUserInteraction();
              controllerRef.current?.resetView();
            }}
            title="Reset view"
            aria-label="Reset view"
            className="rounded p-1 text-fg-secondary hover:text-fg-primary hover:bg-white/10 cursor-pointer"
          >
            <ArrowsClockwise size={12} />
          </button>
        </div>

        {/* Static Snapshot Performance Fallback Notice */}
        {staticSnapshot && (
          <div className="absolute top-14 right-2.5 z-20 flex items-center gap-2 rounded border border-tertiary/50 bg-[#0a0f0d] px-2.5 py-1 font-mono text-[10px] text-tertiary">
            <span>Animation paused to save performance</span>
            <button
              type="button"
              onClick={handleResumeAnimation}
              className="underline text-fg-primary hover:text-cyan-300 cursor-pointer"
            >
              Resume
            </button>
          </div>
        )}

        {/* Empty Window Message */}
        {isEmptyWindow && (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
            <div className="rounded-md border border-cyan-500/25 bg-[#060908]/90 px-3.5 py-2 font-mono text-xs uppercase tracking-wider text-fg-secondary">
              No activity in this range
            </div>
          </div>
        )}

        {/* Error banner */}
        {error && (
          <div className="absolute top-14 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 rounded border border-error/50 bg-[#1a0a0c] px-3 py-1.5 font-mono text-[11px] text-error">
            <span>{error}</span>
            <button
              type="button"
              onClick={onRetry}
              className="underline font-semibold cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {/* Hover Tooltip (positioned via ref without React re-renders on mouse move) */}
        <MapCountryTooltip
          ref={tooltipRef}
          hovered={hovered}
          containerWidth={stageWidthRef.current}
        />

        {/* Rolling Live Mitigation Log (bottom-left above corner bracket) */}
        {geo.range === 'live' && rollingLog.length > 0 && !activeListOpen && (
          <div className="pointer-events-none absolute bottom-3 left-3 z-20 w-72 max-w-[calc(100%-1.5rem)] space-y-0.5 rounded border border-white/10 bg-[#060908]/95 px-2 py-1.5 font-mono text-[10px]">
            {rollingLog.slice(0, 5).map((ev) => (
              <div
                key={ev.id}
                className="flex items-center justify-between gap-2 truncate"
              >
                <span className="inline-flex items-center gap-1 min-w-0 truncate">
                  {ev.category === 'blocked' ? (
                    <ShieldSlash size={10} className="text-error shrink-0" />
                  ) : (
                    <ShieldWarning size={10} className="text-tertiary shrink-0" />
                  )}
                  <span
                    className="uppercase font-semibold shrink-0"
                    style={{ color: MAP_FLOW_VISUALS[ev.category].color }}
                  >
                    {ev.action}
                  </span>
                  <span className="text-fg-primary shrink-0">{ev.countryCode}</span>
                  <span className="text-fg-muted truncate">{ev.host}</span>
                </span>
                <span className="text-fg-muted shrink-0">
                  {new Date(ev.datetime).toLocaleTimeString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Pinned Country Detail Strip */}
      {pinnedCountry && (
        <div className="px-2.5 pb-1.5 pt-0.5 bg-[#060908]">
          <MapPinnedCountryStrip
            country={pinnedCountry}
            onClose={() => setPinnedCountryCode(null)}
          />
        </div>
      )}

      {/* Docked Legend Strip inside bottom of frame with matching 2.5 inset */}
      <div className="px-2.5 pb-2.5 pt-1 bg-[#060908]">
        <MapLegendBar
          layer={layer}
          onEmphasizeCategory={(cat) =>
            controllerRef.current?.setEmphasizedCategory(cat)
          }
        />
      </div>
    </div>
  );
};
