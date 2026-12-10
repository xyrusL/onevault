import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from 'react';
import { geoGraticule10, geoNaturalEarth1, geoPath } from 'd3-geo';
import { ShieldSlash, ShieldWarning } from '@phosphor-icons/react';
import type {
  MapFlowCategory,
  MapGeoCountryStats,
  MapGeoFlow,
  MapGeoTelemetry,
} from '../../types/dashboard.types';
import {
  MAP_FLOW_VISUALS,
  MAP_POP_COLORS,
  placeHudLabels,
  type PlacedHudLabel,
} from '../../utils/map-hud.utils';
import type { MapQualityConfig } from '../../utils/map-quality.utils';
import {
  getWorldAtlasCountryFeatures,
  type CountryGeoFeature,
} from '../../utils/world-atlas-features.utils';
import {
  clampProjectedLat,
  computeScreenBox,
  getDominantFlowColor,
  getLargestPolygonPart,
  pickPolygonPartAt,
  type PolygonPartCache,
} from '../../utils/map-target-lock.utils';
import type {
  HoveredCountryPayload,
  MapImpactFlash,
  MapViewController,
} from './GlobeHudView';
import type {
  TargetLockFrameData,
  TargetLockOverlayHandle,
} from './MapTargetLockOverlay';

interface FlatMapHudViewProps {
  geo: MapGeoTelemetry;
  visibleFlows: MapGeoFlow[];
  selectedCountryCode: string | null;
  isPlaying: boolean;
  speedMult: 1 | 2;
  reducedMotion: boolean;
  isViewportActive: boolean;
  quality: MapQualityConfig;
  impactFlashes: MapImpactFlash[];
  targetLockRef: RefObject<TargetLockOverlayHandle | null>;
  onUserInteract: () => void;
  onHoverCountry: (payload: HoveredCountryPayload | null) => void;
  onPointerMoveScreen: (x: number, y: number) => void;
  onSelectCountry: (country: MapGeoCountryStats | null) => void;
  onFrameSample: (nowMs: number, dtMs: number) => void;
}

interface PacketSlot {
  active: boolean;
  originCode: string;
  x0: number;
  y0: number;
  cx: number;
  cy: number;
  x1: number;
  y1: number;
  color: string;
  category: MapFlowCategory;
  phase: number;
  speed: number;
  isAttack: boolean;
}

interface LockedFlatTarget {
  code: string;
  name: string;
  feature: CountryGeoFeature;
  part: PolygonPartCache;
  stats: MapGeoCountryStats | null;
  hasTooltip: boolean;
}

const POOL_SIZE = 300;

function createPacketPool(): PacketSlot[] {
  return Array.from({ length: POOL_SIZE }, () => ({
    active: false,
    originCode: '',
    x0: 0,
    y0: 0,
    cx: 0,
    cy: 0,
    x1: 0,
    y1: 0,
    color: '#34d399',
    category: 'api',
    phase: 0,
    speed: 0.005,
    isAttack: false,
  }));
}

export const FlatMapHudView = forwardRef<MapViewController, FlatMapHudViewProps>(
  (
    {
      geo,
      visibleFlows,
      selectedCountryCode,
      isPlaying,
      speedMult,
      reducedMotion,
      isViewportActive,
      quality,
      impactFlashes,
      targetLockRef,
      onUserInteract,
      onHoverCountry,
      onPointerMoveScreen,
      onSelectCountry,
      onFrameSample,
    },
    ref
  ) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const offscreenRef = useRef<HTMLCanvasElement | null>(null);
    const [size, setSize] = useState({ width: 640, height: 420 });
    const [renderNonce, setRenderNonce] = useState(0);

    const zoomRef = useRef(1);
    const panRef = useRef({ x: 0, y: 0 });
    const hoveredCodeRef = useRef<string | null>(null);
    const hoveredLockRef = useRef<LockedFlatTarget | null>(null);
    const externalLockRef = useRef<LockedFlatTarget | null>(null);
    const pinnedLockRef = useRef<LockedFlatTarget | null>(null);
    const pendingHoverCodeRef = useRef<string | null>(null);
    const hoverEnterTimerRef = useRef<number | null>(null);
    const hoverLeaveTimerRef = useRef<number | null>(null);
    const wheelEndTimerRef = useRef<number | null>(null);
    const emphasizedCatRef = useRef<MapFlowCategory | null>(null);
    const isPlayingRef = useRef(isPlaying);
    isPlayingRef.current = isPlaying;
    const speedRef = useRef(speedMult);
    speedRef.current = speedMult;
    const packetPoolRef = useRef<PacketSlot[]>(createPacketPool());
    const activePacketCountRef = useRef(0);
    const radarAngleRef = useRef(0);
    const cachedLabelsRef = useRef<PlacedHudLabel[]>([]);
    const lastLabelComputeMsRef = useRef(0);
    const lastHoverCheckMsRef = useRef(0);
    const dirtyRenderRef = useRef(true);

    const onFrameSampleRef = useRef(onFrameSample);
    onFrameSampleRef.current = onFrameSample;

    const dragRef = useRef({
      active: false,
      moved: false,
      pointerType: 'mouse',
      startX: 0,
      startY: 0,
      origPanX: 0,
      origPanY: 0,
    });

    const countryFeatures = useMemo(() => getWorldAtlasCountryFeatures(), []);

    const featureByCode = useMemo(() => {
      const map = new Map<string, CountryGeoFeature>();
      for (const f of countryFeatures) {
        if (f.alpha2) map.set(f.alpha2.toUpperCase(), f);
      }
      return map;
    }, [countryFeatures]);
    const graticule = useMemo(() => geoGraticule10(), []);

    const activeByCode = useMemo(() => {
      const map = new Map<string, MapGeoCountryStats>();
      for (const c of geo.activeCountries) {
        map.set(c.code.toUpperCase(), c);
      }
      return map;
    }, [geo.activeCountries]);

    const activeFeatures = useMemo(
      () =>
        countryFeatures.filter(
          (f) => f.alpha2 && (activeByCode.has(f.alpha2) || f.alpha2 === selectedCountryCode)
        ),
      [countryFeatures, activeByCode, selectedCountryCode]
    );

    // Debounced ResizeObserver
    useEffect(() => {
      const el = containerRef.current;
      if (!el) return;
      const applySize = () => {
        setSize({
          width: el.clientWidth || 640,
          height: el.clientHeight || 420,
        });
      };
      applySize();
      let timer: number | null = null;
      const ro = new ResizeObserver(() => {
        if (timer !== null) window.clearTimeout(timer);
        timer = window.setTimeout(applySize, 120);
      });
      ro.observe(el);
      return () => {
        if (timer !== null) window.clearTimeout(timer);
        ro.disconnect();
      };
    }, []);

    // Clean up offscreen canvas and timers on unmount (2D -> 3D switch)
    useEffect(() => {
      return () => {
        if (hoverEnterTimerRef.current !== null) {
          window.clearTimeout(hoverEnterTimerRef.current);
        }
        if (hoverLeaveTimerRef.current !== null) {
          window.clearTimeout(hoverLeaveTimerRef.current);
        }
        if (wheelEndTimerRef.current !== null) {
          window.clearTimeout(wheelEndTimerRef.current);
        }
        if (offscreenRef.current) {
          offscreenRef.current.width = 0;
          offscreenRef.current.height = 0;
          offscreenRef.current = null;
        }
      };
    }, []);

    const baseProjection = useMemo(() => {
      const proj = geoNaturalEarth1();
      proj.fitExtent(
        [
          [16, 18],
          [Math.max(120, size.width - 16), Math.max(120, size.height - 22)],
        ],
        { type: 'Sphere' }
      );
      return proj;
    }, [size.width, size.height]);

    // Bake static ocean, sphere, graticule, and all 177 country borders ONCE into offscreen canvas
    useEffect(() => {
      const dpr = Math.min(window.devicePixelRatio || 1, quality.maxPixelRatio);
      const off = offscreenRef.current ?? document.createElement('canvas');
      off.width = Math.round(size.width * dpr);
      off.height = Math.round(size.height * dpr);
      offscreenRef.current = off;

      const ctx = off.getContext('2d');
      if (!ctx) return;

      ctx.save();
      ctx.scale(dpr, dpr);

      ctx.fillStyle = '#060908';
      ctx.fillRect(0, 0, size.width, size.height);

      const pathGen = geoPath(baseProjection, ctx);

      ctx.beginPath();
      pathGen({ type: 'Sphere' });
      ctx.fillStyle = '#080d0b';
      ctx.fill();
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.16)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.beginPath();
      pathGen(graticule);
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.055)';
      ctx.lineWidth = 0.65;
      ctx.stroke();

      ctx.beginPath();
      for (const feat of countryFeatures) {
        pathGen(feat);
      }
      ctx.fillStyle = '#0e1513';
      ctx.fill();
      ctx.strokeStyle = 'rgba(43, 66, 58, 0.55)';
      ctx.lineWidth = 0.65;
      ctx.stroke();

      ctx.restore();
      dirtyRenderRef.current = true;
      setRenderNonce((n) => n + 1);
    }, [size.width, size.height, quality.maxPixelRatio, baseProjection, graticule, countryFeatures]);

    const projectScreen = useCallback(
      (lng: number, lat: number): [number, number] | null => {
        const pt = baseProjection([lng, lat]);
        if (!pt) return null;
        const cx = size.width / 2;
        const cy = size.height / 2;
        return [
          (pt[0] - cx) * zoomRef.current + cx + panRef.current.x,
          (pt[1] - cy) * zoomRef.current + cy + panRef.current.y,
        ];
      },
      [baseProjection, size.width, size.height]
    );

    const invertScreen = useCallback(
      (sx: number, sy: number): [number, number] | null => {
        const cx = size.width / 2;
        const cy = size.height / 2;
        const bx = (sx - panRef.current.x - cx) / zoomRef.current + cx;
        const by = (sy - panRef.current.y - cy) / zoomRef.current + cy;
        return baseProjection.invert?.([bx, by]) ?? null;
      },
      [baseProjection, size.width, size.height]
    );

    const projectTargetFrame = useCallback(
      (target: LockedFlatTarget | null): TargetLockFrameData | null => {
        if (!target) return null;
        const simplified = target.part.simplified;
        const pts: Array<[number, number]> = [];
        for (let i = 0; i < simplified.length; i++) {
          const [lng, rawLat] = simplified[i];
          const sc = projectScreen(lng, clampProjectedLat(rawLat));
          if (sc && Number.isFinite(sc[0]) && Number.isFinite(sc[1])) {
            pts.push(sc);
          }
        }

        const box = computeScreenBox(pts, size.width, size.height, {
          totalPoints: simplified.length,
        });

        let anchor: { x: number; y: number } | null = null;
        if (target.stats) {
          const sc = projectScreen(target.stats.lng, clampProjectedLat(target.stats.lat));
          if (sc && Number.isFinite(sc[0]) && Number.isFinite(sc[1])) {
            anchor = { x: sc[0], y: sc[1] };
          }
        }
        if (!anchor && pts.length > 0) {
          const mid = pts[Math.floor(pts.length / 2)];
          anchor = { x: mid[0], y: mid[1] };
        }

        return {
          code: target.code,
          color: getDominantFlowColor(target.stats),
          box,
          anchor,
          hasTooltip: target.hasTooltip,
        };
      },
      [projectScreen, size.width, size.height]
    );

    const syncTargetLockVisuals = useCallback(() => {
      const overlay = targetLockRef.current;
      if (!overlay) return;

      const hoverOrExternal = hoveredLockRef.current ?? externalLockRef.current;
      const pinned = pinnedLockRef.current;

      if (pinned) {
        overlay.setPrimaryTarget(
          projectTargetFrame({
            ...pinned,
            hasTooltip:
              !hoverOrExternal || hoverOrExternal.code === pinned.code
                ? Boolean(hoveredLockRef.current)
                : false,
          })
        );
        if (hoverOrExternal && hoverOrExternal.code !== pinned.code) {
          overlay.setSecondaryTarget(projectTargetFrame(hoverOrExternal));
        } else {
          overlay.setSecondaryTarget(null);
        }
      } else {
        overlay.setPrimaryTarget(projectTargetFrame(hoverOrExternal));
        overlay.setSecondaryTarget(null);
      }
    }, [projectTargetFrame, targetLockRef]);

    useEffect(() => {
      if (!selectedCountryCode) {
        pinnedLockRef.current = null;
        syncTargetLockVisuals();
        dirtyRenderRef.current = true;
        return;
      }
      const upper = selectedCountryCode.toUpperCase();
      if (pinnedLockRef.current?.code === upper) {
        pinnedLockRef.current.stats = activeByCode.get(upper) ?? pinnedLockRef.current.stats;
        syncTargetLockVisuals();
        return;
      }
      const feat = featureByCode.get(upper);
      const part = feat ? getLargestPolygonPart(feat) : null;
      if (feat && part) {
        const stats = activeByCode.get(upper) ?? null;
        pinnedLockRef.current = {
          code: upper,
          name: stats?.name || feat.displayName,
          feature: feat,
          part,
          stats,
          hasTooltip: false,
        };
      } else {
        pinnedLockRef.current = null;
      }
      syncTargetLockVisuals();
      dirtyRenderRef.current = true;
    }, [selectedCountryCode, featureByCode, activeByCode, syncTargetLockVisuals]);

    useImperativeHandle(
      ref,
      () => ({
        zoomBy: (delta: number) => {
          const factor = delta < 0 ? 1.3 : 1 / 1.3;
          zoomRef.current = Math.max(
            1,
            Math.min(5, Number((zoomRef.current * factor).toFixed(2)))
          );
          lastLabelComputeMsRef.current = 0;
          dirtyRenderRef.current = true;
          syncTargetLockVisuals();
          setRenderNonce((n) => n + 1);
        },
        resetView: () => {
          zoomRef.current = 1;
          panRef.current = { x: 0, y: 0 };
          lastLabelComputeMsRef.current = 0;
          dirtyRenderRef.current = true;
          syncTargetLockVisuals();
          setRenderNonce((n) => n + 1);
        },
        focusLatLng: (lat: number, lng: number) => {
          const pt = baseProjection([lng, lat]);
          if (!pt) return;
          const nextZoom = Math.max(zoomRef.current, 2.2);
          const cx = size.width / 2;
          const cy = size.height / 2;
          zoomRef.current = nextZoom;
          panRef.current = {
            x: (cx - pt[0]) * nextZoom,
            y: (cy - pt[1]) * nextZoom,
          };
          lastLabelComputeMsRef.current = 0;
          dirtyRenderRef.current = true;
          syncTargetLockVisuals();
          setRenderNonce((n) => n + 1);
        },
        setEmphasizedCategory: (cat) => {
          emphasizedCatRef.current = cat;
          dirtyRenderRef.current = true;
          setRenderNonce((n) => n + 1);
        },
        lockCountry: (code: string | null) => {
          if (!code) {
            externalLockRef.current = null;
            hoveredCodeRef.current = hoveredLockRef.current?.code ?? null;
            syncTargetLockVisuals();
            dirtyRenderRef.current = true;
            setRenderNonce((n) => n + 1);
            return;
          }
          const upper = code.toUpperCase();
          const feat = featureByCode.get(upper);
          const part = feat ? getLargestPolygonPart(feat) : null;
          if (!feat || !part) {
            externalLockRef.current = null;
            syncTargetLockVisuals();
            return;
          }
          const stats = activeByCode.get(upper) ?? null;
          externalLockRef.current = {
            code: upper,
            name: stats?.name || feat.displayName,
            feature: feat,
            part,
            stats,
            hasTooltip: false,
          };
          syncTargetLockVisuals();
          dirtyRenderRef.current = true;
          setRenderNonce((n) => n + 1);
        },
      }),
      [
        baseProjection,
        size.width,
        size.height,
        featureByCode,
        activeByCode,
        syncTargetLockVisuals,
      ]
    );

    // Populate pre-allocated packet pool without allocating new objects
    const cappedFlows = useMemo(
      () => visibleFlows.slice(0, quality.maxArcs),
      [visibleFlows, quality.maxArcs]
    );

    useEffect(() => {
      const pool = packetPoolRef.current;
      const limit = Math.min(POOL_SIZE, quality.maxPackets);
      const maxPerFlow = Math.max(
        1,
        Math.floor(limit / Math.max(1, cappedFlows.length))
      );

      let idx = 0;
      for (const flow of cappedFlows) {
        if (idx >= limit) break;
        const p0 = baseProjection([flow.originLng, flow.originLat]);
        const p1 = baseProjection([flow.popLng, flow.popLat]);
        if (!p0 || !p1) continue;

        const dist = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
        const mx = (p0[0] + p1[0]) / 2;
        const my = (p0[1] + p1[1]) / 2 - Math.min(72, dist * 0.22);

        const isAttack =
          flow.category === 'blocked' ||
          flow.category === 'challenged' ||
          flow.category === 'suspicious';
        const baseSpeed = isAttack
          ? 0.011
          : flow.avgLatencyMs
            ? Math.max(0.0035, Math.min(0.0085, 0.009 - flow.avgLatencyMs * 0.000018))
            : 0.0055;
        const countForFlow = Math.min(
          maxPerFlow,
          flow.count > 25 ? 4 : flow.count > 4 ? 2 : 1
        );

        for (let k = 0; k < countForFlow && idx < limit; k++) {
          const slot = pool[idx++];
          slot.active = true;
          slot.originCode = flow.originCode.toUpperCase();
          slot.x0 = p0[0];
          slot.y0 = p0[1];
          slot.cx = mx;
          slot.cy = my;
          slot.x1 = p1[0];
          slot.y1 = p1[1];
          slot.color = MAP_FLOW_VISUALS[flow.category].color;
          slot.category = flow.category;
          slot.phase = k / countForFlow;
          slot.speed = baseSpeed;
          slot.isAttack = isAttack;
        }
      }

      activePacketCountRef.current = idx;
      for (let i = idx; i < POOL_SIZE; i++) {
        pool[i].active = false;
      }
      dirtyRenderRef.current = true;
    }, [cappedFlows, baseProjection, quality.maxPackets]);

    const flashPts = useMemo(
      () =>
        impactFlashes
          .map((fl) => {
            const pt = projectScreen(fl.lng, fl.lat);
            return pt ? { id: fl.id, x: pt[0], y: pt[1], kind: fl.kind } : null;
          })
          .filter((x): x is NonNullable<typeof x> => x !== null),
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [impactFlashes, projectScreen, renderNonce]
    );

    const hasAnimatedTraffic =
      (cappedFlows.length > 0 && isPlaying && !reducedMotion) ||
      (quality.showRadarSweep && isPlaying && !reducedMotion) ||
      (impactFlashes.length > 0 && isPlaying && !reducedMotion);

    const shouldAnimate = isViewportActive && hasAnimatedTraffic;

    // 60fps canvas render loop (paused when hidden/static/idle; offscreen blit for static map)
    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = Math.min(window.devicePixelRatio || 1, quality.maxPixelRatio);
      canvas.width = Math.round(size.width * dpr);
      canvas.height = Math.round(size.height * dpr);

      const pathGen = geoPath(baseProjection, ctx);
      let rafId = 0;
      let prevNow = performance.now();

      const drawFrame = (now: number) => {
        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        ctx.fillStyle = '#060908';
        ctx.fillRect(0, 0, size.width, size.height);

        const z = zoomRef.current;
        const cx = size.width / 2;
        const cy = size.height / 2;

        ctx.save();
        ctx.translate(cx + panRef.current.x, cy + panRef.current.y);
        ctx.scale(z, z);
        ctx.translate(-cx, -cy);

        // 1. Single offscreen blit of ocean + graticule + all 177 static countries
        if (offscreenRef.current) {
          ctx.drawImage(offscreenRef.current, 0, 0, size.width, size.height);
        }

        // 2. Dynamic fills ONLY for active + selected + hovered countries
        for (const feat of activeFeatures) {
          const active = feat.alpha2 ? activeByCode.get(feat.alpha2) : undefined;
          const isSelected = Boolean(feat.alpha2 && feat.alpha2 === selectedCountryCode);
          ctx.beginPath();
          pathGen(feat);
          if (isSelected) {
            ctx.fillStyle =
              active && active.threats > 0
                ? 'rgba(239, 68, 68, 0.36)'
                : 'rgba(34, 211, 238, 0.25)';
            ctx.strokeStyle = '#22d3ee';
            ctx.lineWidth = 1.25 / z;
          } else if (active) {
            ctx.fillStyle =
              active.threats > 0 ? 'rgba(127, 29, 29, 0.48)' : '#152922';
            ctx.strokeStyle =
              active.threats > 0
                ? 'rgba(239, 68, 68, 0.65)'
                : 'rgba(45, 212, 191, 0.5)';
            ctx.lineWidth = 0.9 / z;
          } else {
            continue;
          }
          ctx.fill();
          ctx.stroke();
        }

        const activeVisualLock =
          hoveredLockRef.current ?? externalLockRef.current ?? pinnedLockRef.current;
        const focusFlowCode = activeVisualLock?.code ?? null;

        if (activeVisualLock) {
          const accent = getDominantFlowColor(activeVisualLock.stats);
          const partGeom = {
            type: 'Polygon' as const,
            coordinates: [activeVisualLock.part.ring, ...activeVisualLock.part.holes],
          };
          ctx.beginPath();
          pathGen(partGeom);
          ctx.fillStyle = accent;
          ctx.globalAlpha = 0.22;
          ctx.fill();
          ctx.globalAlpha = 0.95;
          ctx.strokeStyle = accent;
          ctx.lineWidth = 1 / z;
          ctx.stroke();
          ctx.globalAlpha = 1;
        }

        // 3. Flow arcs (zero-rebuild emphasis via alpha)
        const empCat = emphasizedCatRef.current;
        for (const flow of cappedFlows) {
          const p0 = baseProjection([flow.originLng, flow.originLat]);
          const p1 = baseProjection([flow.popLng, flow.popLat]);
          if (!p0 || !p1) continue;

          const dist = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
          const mx = (p0[0] + p1[0]) / 2;
          const my = (p0[1] + p1[1]) / 2 - Math.min(72, dist * 0.22);

          ctx.beginPath();
          ctx.moveTo(p0[0], p0[1]);
          ctx.quadraticCurveTo(mx, my, p1[0], p1[1]);
          ctx.strokeStyle = MAP_FLOW_VISUALS[flow.category].color;
          const catMatch = !empCat || empCat === flow.category;
          const countryMatch = !focusFlowCode || flow.originCode.toUpperCase() === focusFlowCode;
          ctx.globalAlpha = !catMatch ? 0.12 : !countryMatch ? 0.35 * 0.52 : 0.52;
          ctx.lineWidth =
            (0.9 + Math.min(2.2, Math.log10(flow.count + 1) * 0.85)) / z;
          ctx.stroke();
        }
        ctx.globalAlpha = 1;

        // 4. Pooled moving packets
        if (!reducedMotion) {
          const pool = packetPoolRef.current;
          const count = activePacketCountRef.current;
          for (let i = 0; i < count; i++) {
            const pkt = pool[i];
            if (!pkt.active) continue;
            if (isPlayingRef.current) {
              pkt.phase = (pkt.phase + pkt.speed * speedRef.current) % 1;
            }
            if (empCat && pkt.category !== empCat) continue;
            const t = pkt.phase;
            const omt = 1 - t;
            const px = omt * omt * pkt.x0 + 2 * omt * t * pkt.cx + t * t * pkt.x1;
            const py = omt * omt * pkt.y0 + 2 * omt * t * pkt.cy + t * t * pkt.y1;

            ctx.beginPath();
            ctx.arc(px, py, (pkt.isAttack ? 2.5 : 2.0) / z, 0, Math.PI * 2);
            ctx.globalAlpha = !focusFlowCode || pkt.originCode === focusFlowCode ? 1 : 0.35;
            ctx.fillStyle = pkt.color;
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        }

        // 5. POP rings (normal gray, busy amber)
        for (const pop of geo.pops) {
          const pt = baseProjection([pop.lng, pop.lat]);
          if (!pt) continue;
          const ringColor =
            pop.status === 'busy'
              ? MAP_POP_COLORS.busyRing
              : MAP_POP_COLORS.normalRing;

          ctx.beginPath();
          ctx.arc(pt[0], pt[1], (pop.isViewerPop ? 5.2 : 3.8) / z, 0, Math.PI * 2);
          ctx.strokeStyle = ringColor;
          ctx.lineWidth = 1.4 / z;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(pt[0], pt[1], (pop.isViewerPop ? 2.6 : 1.8) / z, 0, Math.PI * 2);
          ctx.fillStyle = pop.isViewerPop ? MAP_POP_COLORS.viewerAccent : ringColor;
          ctx.fill();
        }

        // 6. Short POP impact rings (<900ms)
        if (!reducedMotion && isPlayingRef.current && quality.level !== 'low') {
          const nowMs = Date.now();
          for (const fl of impactFlashes) {
            const age = (nowMs - fl.createdAt) / 900;
            if (age < 0 || age > 1) continue;
            const pt = baseProjection([fl.lng, fl.lat]);
            if (!pt) continue;
            ctx.beginPath();
            ctx.arc(pt[0], pt[1], (5 + age * 14) / z, 0, Math.PI * 2);
            ctx.strokeStyle =
              fl.kind === 'blocked'
                ? MAP_FLOW_VISUALS.blocked.color
                : MAP_FLOW_VISUALS.challenged.color;
            ctx.globalAlpha = Math.max(0, 1 - age);
            ctx.lineWidth = 1.5 / z;
            ctx.stroke();
            ctx.globalAlpha = 1;
          }
        }

        ctx.restore();

        // 7. Screen-space viewer radar sweep
        if (quality.showRadarSweep) {
          const vPt = projectScreen(geo.viewerPop.lng, geo.viewerPop.lat);
          if (vPt) {
            ctx.beginPath();
            ctx.setLineDash([3, 3]);
            ctx.arc(vPt[0], vPt[1], 22, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(34, 211, 238, 0.28)';
            ctx.lineWidth = 0.9;
            ctx.stroke();
            ctx.setLineDash([]);

            if (!reducedMotion && isPlayingRef.current) {
              radarAngleRef.current = (radarAngleRef.current + 0.018) % (Math.PI * 2);
              ctx.beginPath();
              ctx.moveTo(vPt[0], vPt[1]);
              ctx.lineTo(
                vPt[0] + Math.cos(radarAngleRef.current) * 22,
                vPt[1] + Math.sin(radarAngleRef.current) * 22
              );
              ctx.strokeStyle = 'rgba(34, 211, 238, 0.55)';
              ctx.lineWidth = 1.1;
              ctx.stroke();
            }
          }
        }

        // 8. Canvas-drawn collision-free country labels (@ ~10Hz, frozen while dragging)
        if (!dragRef.current.active) {
          if (now - lastLabelComputeMsRef.current >= 100) {
            lastLabelComputeMsRef.current = now;
            const candidates = geo.activeCountries
              .map((c) => {
                const pt = projectScreen(c.lng, c.lat);
                if (!pt) return null;
                return { country: c, sx: pt[0], sy: pt[1] };
              })
              .filter((x): x is NonNullable<typeof x> => x !== null);
            cachedLabelsRef.current = placeHudLabels(
              candidates,
              size.width,
              size.height,
              z
            ).slice(0, quality.maxLabels);
          }

          ctx.font = '500 9.5px "Roboto Mono", monospace';
          ctx.textBaseline = 'middle';

          for (const lbl of cachedLabelsRef.current) {
            const isThreat = lbl.country.threats > 0;
            const isSelected = lbl.country.code === selectedCountryCode;
            const elbowX = lbl.alignRight ? lbl.labelX + 5 : lbl.labelX - 5;

            ctx.beginPath();
            ctx.arc(lbl.anchorX, lbl.anchorY, isThreat ? 2.6 : 2.1, 0, Math.PI * 2);
            ctx.fillStyle = isThreat ? '#ef4444' : '#34d399';
            ctx.fill();

            ctx.beginPath();
            ctx.moveTo(lbl.anchorX, lbl.anchorY);
            ctx.lineTo(elbowX, lbl.labelY);
            ctx.lineTo(lbl.labelX, lbl.labelY);
            ctx.strokeStyle = isSelected
              ? '#22d3ee'
              : isThreat
                ? 'rgba(239, 68, 68, 0.7)'
                : 'rgba(148, 163, 184, 0.45)';
            ctx.lineWidth = 0.85;
            ctx.stroke();

            const nameUpper = lbl.country.name.toUpperCase();
            const codeText = ` ${lbl.country.code}`;
            ctx.textAlign = lbl.alignRight ? 'right' : 'left';
            if (lbl.alignRight) {
              const codeW = ctx.measureText(codeText).width;
              ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
              ctx.fillText(codeText, lbl.labelX, lbl.labelY);
              ctx.fillStyle = isSelected ? '#22d3ee' : '#e2e8f0';
              ctx.fillText(nameUpper, lbl.labelX - codeW, lbl.labelY);
            } else {
              const nameW = ctx.measureText(nameUpper).width;
              ctx.fillStyle = isSelected ? '#22d3ee' : '#e2e8f0';
              ctx.fillText(nameUpper, lbl.labelX, lbl.labelY);
              ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
              ctx.fillText(codeText, lbl.labelX + nameW, lbl.labelY);
            }
          }
        }

        ctx.restore();
        dirtyRenderRef.current = false;
      };

      const loop = (now: number) => {
        if (!shouldAnimate) return;
        rafId = requestAnimationFrame(loop);
        const dt = now - prevNow;
        prevNow = now;
        onFrameSampleRef.current(now, dt);
        drawFrame(now);
      };

      drawFrame(performance.now());
      if (shouldAnimate) {
        rafId = requestAnimationFrame(loop);
      }

      return () => cancelAnimationFrame(rafId);
    }, [
      shouldAnimate,
      renderNonce,
      size.width,
      size.height,
      quality.maxPixelRatio,
      quality.showRadarSweep,
      quality.maxLabels,
      quality.level,
      baseProjection,
      countryFeatures,
      activeFeatures,
      activeByCode,
      selectedCountryCode,
      cappedFlows,
      geo.pops,
      geo.activeCountries,
      geo.viewerPop,
      impactFlashes,
      reducedMotion,
      projectScreen,
    ]);

    const findFeaturePartAt = useCallback(
      (sx: number, sy: number): { feature: CountryGeoFeature; part: PolygonPartCache } | null => {
        const lngLat = invertScreen(sx, sy);
        if (!lngLat) return null;
        return pickPolygonPartAt(countryFeatures, lngLat[0], lngLat[1]);
      },
      [invertScreen, countryFeatures]
    );

    const clearHoverTimers = useCallback(() => {
      if (hoverEnterTimerRef.current !== null) {
        window.clearTimeout(hoverEnterTimerRef.current);
        hoverEnterTimerRef.current = null;
      }
      if (hoverLeaveTimerRef.current !== null) {
        window.clearTimeout(hoverLeaveTimerRef.current);
        hoverLeaveTimerRef.current = null;
      }
    }, []);

    const commitHoverLock = useCallback(
      (
        match: { feature: CountryGeoFeature; part: PolygonPartCache } | null,
        sx: number,
        sy: number
      ) => {
        if (!match) {
          if (hoveredCodeRef.current !== null || hoveredLockRef.current !== null) {
            hoveredCodeRef.current = null;
            hoveredLockRef.current = null;
            onHoverCountry(null);
            syncTargetLockVisuals();
            if (!shouldAnimate) setRenderNonce((n) => n + 1);
          }
          return;
        }

        const alpha2 = match.feature.alpha2?.toUpperCase() || '';
        const code = alpha2 || match.feature.displayName.toUpperCase();
        const stats = alpha2 ? activeByCode.get(alpha2) ?? null : null;
        const name = stats?.name || match.feature.displayName;

        hoveredCodeRef.current = code;
        hoveredLockRef.current = {
          code,
          name,
          feature: match.feature,
          part: match.part,
          stats,
          hasTooltip: true,
        };
        onHoverCountry({
          code: alpha2 || '—',
          name,
          stats,
          x: sx,
          y: sy,
        });
        syncTargetLockVisuals();
        if (!shouldAnimate) setRenderNonce((n) => n + 1);
      },
      [activeByCode, onHoverCountry, syncTargetLockVisuals, shouldAnimate]
    );

    const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
      onUserInteract();
      dragRef.current = {
        active: true,
        moved: false,
        pointerType: e.pointerType,
        startX: e.clientX,
        startY: e.clientY,
        origPanX: panRef.current.x,
        origPanY: panRef.current.y,
      };
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      onPointerMoveScreen(sx, sy);

      if (dragRef.current.active) {
        const dx = e.clientX - dragRef.current.startX;
        const dy = e.clientY - dragRef.current.startY;
        if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
          if (!dragRef.current.moved) {
            dragRef.current.moved = true;
            targetLockRef.current?.setInteracting(true);
          }
        }
        panRef.current = {
          x: dragRef.current.origPanX + dx,
          y: dragRef.current.origPanY + dy,
        };
        if (!shouldAnimate) setRenderNonce((n) => n + 1);
        return;
      }

      if (e.pointerType === 'touch') return;
      const now = performance.now();
      if (now - lastHoverCheckMsRef.current < 33) return;
      lastHoverCheckMsRef.current = now;

      const match = findFeaturePartAt(sx, sy);
      if (!match) {
        pendingHoverCodeRef.current = null;
        if (hoverEnterTimerRef.current !== null) {
          window.clearTimeout(hoverEnterTimerRef.current);
          hoverEnterTimerRef.current = null;
        }
        if (hoveredCodeRef.current !== null && hoverLeaveTimerRef.current === null) {
          hoverLeaveTimerRef.current = window.setTimeout(() => {
            hoverLeaveTimerRef.current = null;
            commitHoverLock(null, sx, sy);
          }, 80);
        }
        return;
      }

      if (hoverLeaveTimerRef.current !== null) {
        window.clearTimeout(hoverLeaveTimerRef.current);
        hoverLeaveTimerRef.current = null;
      }

      const code =
        match.feature.alpha2?.toUpperCase() || match.feature.displayName.toUpperCase();
      const nextKey = `${code}:${match.part.partIndex}`;
      if (
        hoveredCodeRef.current === code &&
        hoveredLockRef.current?.part.partIndex === match.part.partIndex
      ) {
        return;
      }
      if (pendingHoverCodeRef.current === nextKey && hoverEnterTimerRef.current !== null) {
        return;
      }

      pendingHoverCodeRef.current = nextKey;
      if (hoverEnterTimerRef.current !== null) {
        window.clearTimeout(hoverEnterTimerRef.current);
      }
      hoverEnterTimerRef.current = window.setTimeout(() => {
        hoverEnterTimerRef.current = null;
        pendingHoverCodeRef.current = null;
        commitHoverLock(match, sx, sy);
      }, 40);
    };

    const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!dragRef.current.active) return;
      const moved = dragRef.current.moved;
      const pointerType = dragRef.current.pointerType;
      dragRef.current.active = false;
      lastLabelComputeMsRef.current = 0;

      if (moved) {
        targetLockRef.current?.setInteracting(false);
        syncTargetLockVisuals();
        if (!shouldAnimate) setRenderNonce((n) => n + 1);
        return;
      }

      const rect = e.currentTarget.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const match = findFeaturePartAt(sx, sy);

      clearHoverTimers();
      if (!match) {
        commitHoverLock(null, sx, sy);
        pinnedLockRef.current = null;
        onSelectCountry(null);
        syncTargetLockVisuals();
        if (!shouldAnimate) setRenderNonce((n) => n + 1);
        return;
      }

      const alpha2 = match.feature.alpha2?.toUpperCase() || '';
      const stats = alpha2 ? activeByCode.get(alpha2) ?? null : null;

      if (pointerType === 'touch') {
        commitHoverLock(match, sx, sy);
      }

      if (stats) {
        pinnedLockRef.current = {
          code: alpha2,
          name: stats.name,
          feature: match.feature,
          part: match.part,
          stats,
          hasTooltip: pointerType === 'touch',
        };
        onSelectCountry(stats);
        targetLockRef.current?.triggerPinPulse();
        syncTargetLockVisuals();
      } else {
        pinnedLockRef.current = null;
        onSelectCountry(null);
        syncTargetLockVisuals();
      }
      if (!shouldAnimate) setRenderNonce((n) => n + 1);
    };

    const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
      e.preventDefault();
      onUserInteract();
      targetLockRef.current?.setInteracting(true);
      if (wheelEndTimerRef.current !== null) {
        window.clearTimeout(wheelEndTimerRef.current);
      }

      const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
      zoomRef.current = Math.max(
        1,
        Math.min(5, Number((zoomRef.current * factor).toFixed(2)))
      );
      lastLabelComputeMsRef.current = 0;
      if (!shouldAnimate) setRenderNonce((n) => n + 1);

      wheelEndTimerRef.current = window.setTimeout(() => {
        wheelEndTimerRef.current = null;
        targetLockRef.current?.setInteracting(false);
        syncTargetLockVisuals();
      }, 140);
    };

    return (
      <div ref={containerRef} className="relative w-full h-full select-none">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={() => {
            dragRef.current.active = false;
            clearHoverTimers();
            pendingHoverCodeRef.current = null;
            targetLockRef.current?.setInteracting(false);
            commitHoverLock(null, 0, 0);
          }}
          onWheel={handleWheel}
          className="w-full h-full block cursor-grab active:cursor-grabbing"
        />

        {!reducedMotion &&
          flashPts.map((fc) => (
            <div
              key={fc.id}
              style={{ left: fc.x - 9, top: fc.y - 22 }}
              className={`pointer-events-none absolute flex items-center justify-center w-[18px] h-[18px] rounded-full border ${
                fc.kind === 'blocked'
                  ? 'bg-error-container/90 border-error text-error'
                  : 'bg-on-tertiary/90 border-tertiary text-tertiary'
              }`}
            >
              {fc.kind === 'blocked' ? (
                <ShieldSlash size={10} />
              ) : (
                <ShieldWarning size={10} />
              )}
            </div>
          ))}
      </div>
    );
  }
);

FlatMapHudView.displayName = 'FlatMapHudView';
