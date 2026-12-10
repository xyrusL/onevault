import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from 'react';
import { geoEquirectangular, geoGraticule10, geoPath } from 'd3-geo';
import Globe, { type GlobeMethods } from 'react-globe.gl';
import * as THREE from 'three';
import { ShieldSlash, ShieldWarning } from '@phosphor-icons/react';
import type {
  MapFlowCategory,
  MapGeoCountryStats,
  MapGeoFlow,
  MapGeoPopNode,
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
  TargetLockFrameData,
  TargetLockOverlayHandle,
} from './MapTargetLockOverlay';

export interface MapViewController {
  zoomBy: (delta: number) => void;
  resetView: () => void;
  focusLatLng: (lat: number, lng: number, zoomAlt?: number) => void;
  setEmphasizedCategory: (category: MapFlowCategory | null) => void;
  lockCountry: (code: string | null) => void;
}

export interface HoveredCountryPayload {
  code: string;
  name: string;
  stats: MapGeoCountryStats | null;
  x: number;
  y: number;
}

export interface MapImpactFlash {
  id: string;
  lat: number;
  lng: number;
  kind: 'blocked' | 'challenged';
  createdAt: number;
}

interface GlobeHudViewProps {
  geo: MapGeoTelemetry;
  visibleFlows: MapGeoFlow[];
  selectedCountryCode: string | null;
  isPlaying: boolean;
  speedMult: 1 | 2;
  autoSpin: boolean;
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

interface GlobeArcItem {
  id: string;
  originCode: string;
  startLat: number;
  startLng: number;
  endLat: number;
  endLng: number;
  color: string;
  stroke: number | null;
  dashLength: number;
  dashGap: number;
  animateTime: number;
  category: MapFlowCategory;
}

interface GlobeRingItem {
  lat: number;
  lng: number;
  color: string;
  maxRadius: number;
  propagationSpeed: number;
  repeatPeriod: number;
}

const TEX_W = 2048;
const TEX_H = 1024;
let cachedBaseWorldCanvas: HTMLCanvasElement | null = null;

function getBaseWorldCanvas(): HTMLCanvasElement {
  if (cachedBaseWorldCanvas) return cachedBaseWorldCanvas;
  const canvas = document.createElement('canvas');
  canvas.width = TEX_W;
  canvas.height = TEX_H;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#070b0a';
    ctx.fillRect(0, 0, TEX_W, TEX_H);

    const projection = geoEquirectangular()
      .scale(TEX_W / (2 * Math.PI))
      .translate([TEX_W / 2, TEX_H / 2]);
    const path = geoPath(projection, ctx);

    // Faint graticule baked once into texture
    ctx.beginPath();
    path(geoGraticule10());
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.065)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // All 177 country shapes + thin borders baked once into offscreen texture
    const features = getWorldAtlasCountryFeatures();
    ctx.beginPath();
    for (const f of features) {
      path(f);
    }
    ctx.fillStyle = '#0e1513';
    ctx.fill();
    ctx.strokeStyle = 'rgba(43, 66, 58, 0.72)';
    ctx.lineWidth = 1.05;
    ctx.stroke();
  }
  cachedBaseWorldCanvas = canvas;
  return canvas;
}

function latLngToUnitVector(lat: number, lng: number): THREE.Vector3 {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lng + 180) * (Math.PI / 180);
  return new THREE.Vector3(
    -Math.sin(phi) * Math.cos(theta),
    Math.cos(phi),
    Math.sin(phi) * Math.sin(theta)
  ).normalize();
}

interface LockedGlobeTarget {
  code: string;
  name: string;
  feature: CountryGeoFeature;
  part: PolygonPartCache;
  stats: MapGeoCountryStats | null;
  hasTooltip: boolean;
}

function normalizeLngNearRef(lng: number, refLng: number): number {
  let d = lng - refLng;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return refLng + d;
}

function subdivideSphericalTriangle(
  a: THREE.Vector3,
  b: THREE.Vector3,
  c: THREE.Vector3,
  radius: number,
  maxChordSq: number,
  depth: number,
  out: number[]
): void {
  const abSq = a.distanceToSquared(b);
  const bcSq = b.distanceToSquared(c);
  const caSq = c.distanceToSquared(a);
  if (depth <= 0 || (abSq <= maxChordSq && bcSq <= maxChordSq && caSq <= maxChordSq)) {
    out.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    return;
  }

  const mab = a.clone().add(b).multiplyScalar(0.5).normalize().multiplyScalar(radius);
  const mbc = b.clone().add(c).multiplyScalar(0.5).normalize().multiplyScalar(radius);
  const mca = c.clone().add(a).multiplyScalar(0.5).normalize().multiplyScalar(radius);

  subdivideSphericalTriangle(a, mab, mca, radius, maxChordSq, depth - 1, out);
  subdivideSphericalTriangle(mab, b, mbc, radius, maxChordSq, depth - 1, out);
  subdivideSphericalTriangle(mca, mbc, c, radius, maxChordSq, depth - 1, out);
  subdivideSphericalTriangle(mab, mbc, mca, radius, maxChordSq, depth - 1, out);
}

function buildSphereHighlightBuffers(
  part: PolygonPartCache,
  g: GlobeMethods,
  radius: number
): { fillPositions: Float32Array; borderPositions: Float32Array } {
  const ring = part.ring;
  const maxVerts = 96;
  const step = ring.length > maxVerts ? (ring.length - 1) / (maxVerts - 1) : 1;
  const sampled: [number, number][] = [];
  if (step === 1) {
    for (let i = 0; i < ring.length; i++) sampled.push(ring[i]);
  } else {
    for (let i = 0; i < maxVerts - 1; i++) {
      sampled.push(ring[Math.round(i * step)]);
    }
    sampled.push(ring[ring.length - 1]);
  }

  const refLng = sampled[0][0];
  const vec2: THREE.Vector2[] = [];
  const sphereFillPts: THREE.Vector3[] = [];
  const sphereBorderPts: THREE.Vector3[] = [];
  const fillR = radius * 1.018;
  const borderR = radius * 1.021;

  for (let i = 0; i < sampled.length; i++) {
    const [lng, lat] = sampled[i];
    vec2.push(new THREE.Vector2(normalizeLngNearRef(lng, refLng), lat));
    const fc = g.getCoords(lat, lng, 0.018);
    const bc = g.getCoords(lat, lng, 0.021);
    sphereFillPts.push(new THREE.Vector3(fc.x, fc.y, fc.z));
    sphereBorderPts.push(new THREE.Vector3(bc.x, bc.y, bc.z));
  }

  const maxChord = radius * 0.14;
  const maxChordSq = maxChord * maxChord;
  const fillCoords: number[] = [];

  if (vec2.length >= 3) {
    const triangles = THREE.ShapeUtils.triangulateShape(vec2, []);
    for (let i = 0; i < triangles.length; i++) {
      const [ia, ib, ic] = triangles[i];
      subdivideSphericalTriangle(
        sphereFillPts[ia],
        sphereFillPts[ib],
        sphereFillPts[ic],
        fillR,
        maxChordSq,
        2,
        fillCoords
      );
    }
  }

  const borderCoords: number[] = [];
  for (let i = 0; i < sphereBorderPts.length; i++) {
    const p1 = sphereBorderPts[i];
    const p2 = sphereBorderPts[(i + 1) % sphereBorderPts.length];
    borderCoords.push(p1.x, p1.y, p1.z);
    const dist = p1.distanceTo(p2);
    if (dist > maxChord) {
      const segments = Math.min(8, Math.ceil(dist / maxChord));
      for (let s = 1; s < segments; s++) {
        const mid = p1
          .clone()
          .lerp(p2, s / segments)
          .normalize()
          .multiplyScalar(borderR);
        borderCoords.push(mid.x, mid.y, mid.z);
      }
    }
  }

  return {
    fillPositions: new Float32Array(fillCoords),
    borderPositions: new Float32Array(borderCoords),
  };
}

export const GlobeHudView = forwardRef<MapViewController, GlobeHudViewProps>(
  (
    {
      geo,
      visibleFlows,
      selectedCountryCode,
      isPlaying,
      speedMult,
      autoSpin,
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
    const wrapperRef = useRef<HTMLDivElement>(null);
    const labelCanvasRef = useRef<HTMLCanvasElement>(null);
    const globeRef = useRef<GlobeMethods | undefined>(undefined);
    const [size, setSize] = useState({ width: 640, height: 420 });
    const [flashCoords, setFlashCoords] = useState<
      Array<{ id: string; x: number; y: number; kind: 'blocked' | 'challenged' }>
    >([]);

    const isDraggingOrZoomingRef = useRef(false);
    const dragEndTimerRef = useRef<number | null>(null);
    const hoverEnterTimerRef = useRef<number | null>(null);
    const hoverLeaveTimerRef = useRef<number | null>(null);
    const pendingHoverCodeRef = useRef<string | null>(null);
    const lastHoverCodeRef = useRef<string | null>(null);
    const lastHoverCheckMsRef = useRef(0);
    const emphasizedCatRef = useRef<MapFlowCategory | null>(null);
    const focusedFlowCodeRef = useRef<string | null>(null);
    const hoveredLockRef = useRef<LockedGlobeTarget | null>(null);
    const externalLockRef = useRef<LockedGlobeTarget | null>(null);
    const pinnedLockRef = useRef<LockedGlobeTarget | null>(null);
    const highlightGroupRef = useRef<{
      group: THREE.Group;
      fillMesh: THREE.Mesh;
      borderLine: THREE.LineLoop;
      fillMat: THREE.MeshBasicMaterial;
      borderMat: THREE.LineBasicMaterial;
      geometryKey: string;
    } | null>(null);
    const spinResumeAtMsRef = useRef(0);
    const wasLockedSpinRef = useRef(false);
    const pointerDownRef = useRef<{ x: number; y: number; pointerType: string } | null>(null);
    const radarAngleRef = useRef(0);
    const cachedLabelsRef = useRef<PlacedHudLabel[]>([]);
    const lastLabelComputeMsRef = useRef(0);

    const onFrameSampleRef = useRef(onFrameSample);
    onFrameSampleRef.current = onFrameSample;

    const countryFeatures = useMemo(() => getWorldAtlasCountryFeatures(), []);

    const featureByCode = useMemo(() => {
      const map = new Map<string, CountryGeoFeature>();
      for (const f of countryFeatures) {
        if (f.alpha2) map.set(f.alpha2.toUpperCase(), f);
      }
      return map;
    }, [countryFeatures]);

    const activeByCode = useMemo(() => {
      const map = new Map<string, MapGeoCountryStats>();
      for (const c of geo.activeCountries) {
        map.set(c.code.toUpperCase(), c);
      }
      return map;
    }, [geo.activeCountries]);

    // Only active + selected countries get dynamic WebGL highlight polygons (never all 177!)
    const highlightedPolygons = useMemo(() => {
      return countryFeatures.filter((f) => {
        if (!f.alpha2) return false;
        return activeByCode.has(f.alpha2) || f.alpha2 === selectedCountryCode;
      });
    }, [countryFeatures, activeByCode, selectedCountryCode]);

    // Flat matte sphere material backed by single offscreen world CanvasTexture
    const { globeMaterial, globeTexture } = useMemo(() => {
      const tex = new THREE.CanvasTexture(getBaseWorldCanvas());
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 2;
      const mat = new THREE.MeshBasicMaterial({ map: tex });
      return { globeMaterial: mat, globeTexture: tex };
    }, []);

    // Debounced ResizeObserver (never recreates renderer)
    useEffect(() => {
      const el = wrapperRef.current;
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

    // Initial POV centered gently on viewer POP
    useEffect(() => {
      const g = globeRef.current;
      if (!g) return;
      g.pointOfView(
        { lat: geo.viewerPop.lat, lng: geo.viewerPop.lng, altitude: 2.1 },
        0
      );
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Cap pixel ratio according to quality level
    useEffect(() => {
      const g = globeRef.current;
      if (!g) return;
      const renderer = g.renderer();
      renderer.setPixelRatio(
        Math.min(window.devicePixelRatio || 1, quality.maxPixelRatio)
      );
    }, [quality.maxPixelRatio]);

    // Configure OrbitControls + animation pause when hidden/idle
    const hasAnimatedArcs = visibleFlows.length > 0 && isPlaying && !reducedMotion;
    const isSpinning = Boolean(autoSpin && isPlaying && !reducedMotion);
    const shouldAnimate =
      isViewportActive && (isSpinning || hasAnimatedArcs || impactFlashes.length > 0);

    // Zero-rebuild hover emphasis directly on arc BufferGeometry color alpha
    const applyArcEmphasis = useCallback(
      (cat: MapFlowCategory | null, focusCode: string | null = focusedFlowCodeRef.current) => {
        emphasizedCatRef.current = cat;
        focusedFlowCodeRef.current = focusCode;
        const g = globeRef.current;
        if (!g) return;
        const normalizedFocus = focusCode ? focusCode.toUpperCase() : null;
        g.scene().traverse((obj) => {
          const anyObj = obj as unknown as {
            __globeObjType?: string;
            __data?: GlobeArcItem;
            children?: THREE.Object3D[];
          };
          if (anyObj.__globeObjType === 'arc' && anyObj.__data && anyObj.children?.length) {
            const child = anyObj.children[0] as THREE.Mesh | THREE.Line;
            const colorAttr = child.geometry?.getAttribute('color');
            if (colorAttr && colorAttr.itemSize === 4) {
              const catMatch = !cat || anyObj.__data.category === cat;
              const countryMatch =
                !normalizedFocus || anyObj.__data.originCode === normalizedFocus;
              let targetAlpha = 1.0;
              if (!catMatch) {
                targetAlpha = 0.14;
              } else if (normalizedFocus && !countryMatch) {
                targetAlpha = 0.35;
              }
              const arr = colorAttr.array as Float32Array;
              for (let i = 3; i < arr.length; i += 4) {
                arr[i] = targetAlpha;
              }
              colorAttr.needsUpdate = true;
            }
          }
        });
      },
      []
    );

    const syncHighlightMesh = useCallback((target: LockedGlobeTarget | null) => {
      const g = globeRef.current;
      if (!g) return;

      let holder = highlightGroupRef.current;
      if (!holder) {
        const group = new THREE.Group();
        const fillMat = new THREE.MeshBasicMaterial({
          color: 0x22d3ee,
          transparent: true,
          opacity: 0.24,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const borderMat = new THREE.LineBasicMaterial({
          color: 0x22d3ee,
          transparent: true,
          opacity: 0.92,
        });
        const fillMesh = new THREE.Mesh(new THREE.BufferGeometry(), fillMat);
        const borderLine = new THREE.LineLoop(new THREE.BufferGeometry(), borderMat);
        group.add(fillMesh);
        group.add(borderLine);
        group.visible = false;
        g.scene().add(group);
        holder = {
          group,
          fillMesh,
          borderLine,
          fillMat,
          borderMat,
          geometryKey: '',
        };
        highlightGroupRef.current = holder;
      }

      if (!target) {
        holder.group.visible = false;
        return;
      }

      const colorHex = getDominantFlowColor(target.stats);
      holder.fillMat.color.set(colorHex);
      holder.borderMat.color.set(colorHex);

      const nextKey = `${target.code}:${target.part.partIndex}`;
      if (holder.geometryKey !== nextKey) {
        const radius = typeof g.getGlobeRadius === 'function' ? g.getGlobeRadius() : 100;
        const { fillPositions, borderPositions } = buildSphereHighlightBuffers(
          target.part,
          g,
          radius
        );
        holder.fillMesh.geometry.setAttribute(
          'position',
          new THREE.BufferAttribute(fillPositions, 3)
        );
        holder.fillMesh.geometry.computeBoundingSphere();

        holder.borderLine.geometry.setAttribute(
          'position',
          new THREE.BufferAttribute(borderPositions, 3)
        );
        holder.borderLine.geometry.computeBoundingSphere();
        holder.geometryKey = nextKey;
      }

      holder.group.visible = true;
    }, []);

    const projectTargetFrame = useCallback(
      (target: LockedGlobeTarget | null, g: GlobeMethods): TargetLockFrameData | null => {
        if (!target) return null;
        const camDir = g.camera().position.clone().normalize();
        const simplified = target.part.simplified;
        const visiblePts: Array<[number, number]> = [];

        for (let i = 0; i < simplified.length; i++) {
          const [lng, rawLat] = simplified[i];
          const lat = clampProjectedLat(rawLat);
          const worldPt = g.getCoords(lat, lng, 0);
          const normal = new THREE.Vector3(worldPt.x, worldPt.y, worldPt.z).normalize();
          if (camDir.dot(normal) <= 0.06) continue;
          const sc = g.getScreenCoords(lat, lng, 0.015);
          if (Number.isFinite(sc.x) && Number.isFinite(sc.y)) {
            visiblePts.push([sc.x, sc.y]);
          }
        }

        const box = computeScreenBox(visiblePts, size.width, size.height, {
          totalPoints: simplified.length,
        });

        let anchor: { x: number; y: number } | null = null;
        if (target.stats) {
          const cLat = clampProjectedLat(target.stats.lat);
          const cLng = target.stats.lng;
          const cWorld = g.getCoords(cLat, cLng, 0);
          const cNormal = new THREE.Vector3(cWorld.x, cWorld.y, cWorld.z).normalize();
          if (camDir.dot(cNormal) > 0.06) {
            const sc = g.getScreenCoords(cLat, cLng, 0.015);
            if (Number.isFinite(sc.x) && Number.isFinite(sc.y)) {
              anchor = { x: sc.x, y: sc.y };
            }
          }
        }
        if (!anchor && visiblePts.length > 0) {
          const mid = visiblePts[Math.floor(visiblePts.length / 2)];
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
      [size.width, size.height]
    );

    const syncTargetLockVisuals = useCallback(() => {
      const g = globeRef.current;
      const hoverOrExternal = hoveredLockRef.current ?? externalLockRef.current;
      const pinned = pinnedLockRef.current;
      const activeVisual = hoverOrExternal ?? pinned;

      syncHighlightMesh(activeVisual);
      applyArcEmphasis(emphasizedCatRef.current, activeVisual?.code ?? null);

      const isNowLocked = Boolean(activeVisual);
      if (isNowLocked) {
        wasLockedSpinRef.current = true;
      } else if (wasLockedSpinRef.current) {
        wasLockedSpinRef.current = false;
        spinResumeAtMsRef.current = performance.now() + 1500;
      }

      const overlay = targetLockRef.current;
      if (!overlay || !g) return;

      if (pinned) {
        const primaryFrame = projectTargetFrame(
          {
            ...pinned,
            hasTooltip: !hoverOrExternal || hoverOrExternal.code === pinned.code ? Boolean(hoveredLockRef.current) : false,
          },
          g
        );
        overlay.setPrimaryTarget(primaryFrame);
        if (hoverOrExternal && hoverOrExternal.code !== pinned.code) {
          overlay.setSecondaryTarget(projectTargetFrame(hoverOrExternal, g));
        } else {
          overlay.setSecondaryTarget(null);
        }
      } else {
        overlay.setPrimaryTarget(projectTargetFrame(hoverOrExternal, g));
        overlay.setSecondaryTarget(null);
      }
    }, [applyArcEmphasis, projectTargetFrame, syncHighlightMesh, targetLockRef]);

    useEffect(() => {
      const g = globeRef.current;
      if (!g) return;
      const controls = g.controls();
      controls.enableDamping = quality.spinEasing;
      controls.dampingFactor = 0.08;
      controls.minDistance = 125;
      controls.maxDistance = 520;
      controls.autoRotate = isSpinning;

      const onControlStart = () => {
        isDraggingOrZoomingRef.current = true;
        targetLockRef.current?.setInteracting(true);
        if (dragEndTimerRef.current !== null) {
          window.clearTimeout(dragEndTimerRef.current);
        }
      };
      const onControlEnd = () => {
        if (dragEndTimerRef.current !== null) {
          window.clearTimeout(dragEndTimerRef.current);
        }
        dragEndTimerRef.current = window.setTimeout(() => {
          isDraggingOrZoomingRef.current = false;
          targetLockRef.current?.setInteracting(false);
          syncTargetLockVisuals();
        }, 120);
      };
      const onControlChange = () => {
        if (hoveredLockRef.current || externalLockRef.current || pinnedLockRef.current) {
          syncTargetLockVisuals();
        }
      };

      controls.addEventListener('start', onControlStart);
      controls.addEventListener('end', onControlEnd);
      controls.addEventListener('change', onControlChange);

      if (shouldAnimate) {
        g.resumeAnimation();
      } else {
        g.pauseAnimation();
        g.renderer().render(g.scene(), g.camera());
      }

      return () => {
        controls.removeEventListener('start', onControlStart);
        controls.removeEventListener('end', onControlEnd);
        controls.removeEventListener('change', onControlChange);
      };
    }, [
      isSpinning,
      speedMult,
      quality.spinEasing,
      shouldAnimate,
      syncTargetLockVisuals,
      targetLockRef,
    ]);

    // Sync pinned lock from selectedCountryCode prop
    useEffect(() => {
      if (!selectedCountryCode) {
        pinnedLockRef.current = null;
        syncTargetLockVisuals();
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
    }, [selectedCountryCode, featureByCode, activeByCode, syncTargetLockVisuals]);

    // Explicit disposal of Three.js resources & timers when unmounting (3D -> 2D switch)
    useEffect(() => {
      const gRef = globeRef;
      return () => {
        if (dragEndTimerRef.current !== null) {
          window.clearTimeout(dragEndTimerRef.current);
        }
        if (hoverEnterTimerRef.current !== null) {
          window.clearTimeout(hoverEnterTimerRef.current);
        }
        if (hoverLeaveTimerRef.current !== null) {
          window.clearTimeout(hoverLeaveTimerRef.current);
        }
        if (highlightGroupRef.current) {
          highlightGroupRef.current.fillMesh.geometry.dispose();
          highlightGroupRef.current.borderLine.geometry.dispose();
          highlightGroupRef.current.fillMat.dispose();
          highlightGroupRef.current.borderMat.dispose();
          highlightGroupRef.current = null;
        }
        const g = gRef.current;
        if (g) {
          g.pauseAnimation();
          const scene = g.scene();
          scene.traverse((obj) => {
            const mesh = obj as THREE.Mesh;
            if (mesh.geometry) mesh.geometry.dispose();
            if (mesh.material) {
              const mats = Array.isArray(mesh.material)
                ? mesh.material
                : [mesh.material];
              for (const m of mats) m.dispose();
            }
          });
          g.controls().dispose();
          g.renderer().dispose();
        }
        globeTexture.dispose();
        globeMaterial.dispose();
      };
    }, [globeMaterial, globeTexture]);

    useImperativeHandle(
      ref,
      () => ({
        zoomBy: (delta: number) => {
          const g = globeRef.current;
          if (!g) return;
          const pov = g.pointOfView();
          const nextAlt = Math.max(0.55, Math.min(3.5, pov.altitude + delta * 0.4));
          g.pointOfView({ lat: pov.lat, lng: pov.lng, altitude: nextAlt }, 260);
        },
        resetView: () => {
          const g = globeRef.current;
          if (!g) return;
          g.pointOfView(
            { lat: geo.viewerPop.lat, lng: geo.viewerPop.lng, altitude: 2.1 },
            420
          );
        },
        focusLatLng: (lat: number, lng: number, zoomAlt = 1.45) => {
          const g = globeRef.current;
          if (!g) return;
          g.pointOfView({ lat, lng, altitude: zoomAlt }, 500);
        },
        setEmphasizedCategory: (cat) => applyArcEmphasis(cat, focusedFlowCodeRef.current),
        lockCountry: (code: string | null) => {
          if (!code) {
            externalLockRef.current = null;
            syncTargetLockVisuals();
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
        },
      }),
      [
        geo.viewerPop.lat,
        geo.viewerPop.lng,
        applyArcEmphasis,
        featureByCode,
        activeByCode,
        syncTargetLockVisuals,
      ]
    );

    // Build capped arcs honoring quality config
    const arcsData: GlobeArcItem[] = useMemo(() => {
      const staticMode = reducedMotion || !isPlaying;
      const capped = visibleFlows.slice(0, quality.maxArcs);
      return capped.map((flow) => {
        const isAttack =
          flow.category === 'blocked' ||
          flow.category === 'challenged' ||
          flow.category === 'suspicious';
        const baseTime = isAttack
          ? 1100
          : flow.avgLatencyMs
            ? Math.max(1350, Math.min(3200, 1400 + flow.avgLatencyMs * 6))
            : 2200;

        return {
          id: flow.id,
          originCode: flow.originCode.toUpperCase(),
          startLat: flow.originLat,
          startLng: flow.originLng,
          endLat: flow.popLat,
          endLng: flow.popLng,
          color: MAP_FLOW_VISUALS[flow.category].color,
          stroke: quality.useTubeArcs
            ? Math.min(1.3, 0.3 + Math.log10(flow.count + 1) * 0.32)
            : null,
          dashLength: staticMode ? 1 : isAttack ? 0.32 : 0.22,
          dashGap: staticMode ? 0 : 0.68,
          animateTime: staticMode ? 0 : Math.round(baseTime / speedMult),
          category: flow.category,
        };
      });
    }, [
      visibleFlows,
      isPlaying,
      speedMult,
      reducedMotion,
      quality.maxArcs,
      quality.useTubeArcs,
    ]);

    // Re-apply legend/country hover emphasis if arcs update while locked
    useEffect(() => {
      if (emphasizedCatRef.current || focusedFlowCodeRef.current) {
        const t = window.setTimeout(
          () => applyArcEmphasis(emphasizedCatRef.current, focusedFlowCodeRef.current),
          40
        );
        return () => window.clearTimeout(t);
      }
    }, [arcsData, applyArcEmphasis]);

    // POP rings (normal gray, busy amber, + brief impact rings)
    const ringsData: GlobeRingItem[] = useMemo(() => {
      const items: GlobeRingItem[] = geo.pops.map((p) => {
        const isBusy = p.status === 'busy';
        return {
          lat: p.lat,
          lng: p.lng,
          color: isBusy ? MAP_POP_COLORS.busyRing : MAP_POP_COLORS.normalRing,
          maxRadius: p.isViewerPop ? 3.2 : isBusy ? 2.6 : 2.0,
          propagationSpeed: reducedMotion || !isPlaying ? 0 : isBusy ? 1.4 : 0.85,
          repeatPeriod: reducedMotion || !isPlaying ? 0 : p.isViewerPop ? 2800 : 2200,
        };
      });

      if (!reducedMotion && isPlaying && quality.level !== 'low') {
        for (const f of impactFlashes) {
          items.push({
            lat: f.lat,
            lng: f.lng,
            color:
              f.kind === 'blocked'
                ? MAP_FLOW_VISUALS.blocked.color
                : MAP_FLOW_VISUALS.challenged.color,
            maxRadius: 4.4,
            propagationSpeed: 4.5,
            repeatPeriod: 900,
          });
        }
      }
      return items;
    }, [geo.pops, impactFlashes, isPlaying, reducedMotion, quality.level]);

    // Canvas-drawn HUD overlay (labels @ ~10Hz, radar sweep, zero SVG DOM nodes per country)
    useEffect(() => {
      const canvas = labelCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = Math.min(window.devicePixelRatio || 1, quality.maxPixelRatio);
      canvas.width = Math.round(size.width * dpr);
      canvas.height = Math.round(size.height * dpr);

      let rafId = 0;
      let prevNow = performance.now();
      let lastIdleFrame = prevNow;
      const spinOnlyCapMs =
        isSpinning && !hasAnimatedArcs && impactFlashes.length === 0 ? 33 : 0;

      const drawOverlay = (now: number) => {
        const g = globeRef.current;
        if (!g) return;

        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, size.width, size.height);

        const camera = g.camera();
        const pov = g.pointOfView();
        const camDir = camera.position.clone().normalize();
        const zoomFactor = Math.max(
          0.75,
          Math.min(2.6, 2.2 / Math.max(0.6, pov.altitude))
        );

        // Radar sweep around user's POP
        if (quality.showRadarSweep) {
          const vNormal = latLngToUnitVector(geo.viewerPop.lat, geo.viewerPop.lng);
          if (camDir.dot(vNormal) > 0.08) {
            const vSc = g.getScreenCoords(geo.viewerPop.lat, geo.viewerPop.lng, 0.02);
            ctx.beginPath();
            ctx.setLineDash([3, 3]);
            ctx.arc(vSc.x, vSc.y, 22, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(34, 211, 238, 0.28)';
            ctx.lineWidth = 0.9;
            ctx.stroke();
            ctx.setLineDash([]);

            if (!reducedMotion && isPlaying) {
              radarAngleRef.current = (radarAngleRef.current + 0.018) % (Math.PI * 2);
              ctx.beginPath();
              ctx.moveTo(vSc.x, vSc.y);
              ctx.lineTo(
                vSc.x + Math.cos(radarAngleRef.current) * 22,
                vSc.y + Math.sin(radarAngleRef.current) * 22
              );
              ctx.strokeStyle = 'rgba(34, 211, 238, 0.55)';
              ctx.lineWidth = 1.1;
              ctx.stroke();
            }
          }
        }

        // Recompute label placement at ~10 Hz (every 100ms), freeze/hide while dragging
        if (!isDraggingOrZoomingRef.current) {
          if (now - lastLabelComputeMsRef.current >= 100) {
            lastLabelComputeMsRef.current = now;
            const candidates = geo.activeCountries
              .map((c) => {
                const normal = latLngToUnitVector(c.lat, c.lng);
                if (camDir.dot(normal) < 0.14) return null;
                const sc = g.getScreenCoords(c.lat, c.lng, 0.015);
                if (!Number.isFinite(sc.x) || !Number.isFinite(sc.y)) return null;
                return { country: c, sx: sc.x, sy: sc.y };
              })
              .filter((x): x is NonNullable<typeof x> => x !== null);

            cachedLabelsRef.current = placeHudLabels(
              candidates,
              size.width,
              size.height,
              zoomFactor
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
            ctx.fillStyle = isSelected ? '#22d3ee' : '#e2e8f0';

            if (lbl.alignRight) {
              const codeW = ctx.measureText(codeText).width;
              ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
              ctx.fillText(codeText, lbl.labelX, lbl.labelY);
              ctx.fillStyle = isSelected ? '#22d3ee' : '#e2e8f0';
              ctx.fillText(nameUpper, lbl.labelX - codeW, lbl.labelY);
            } else {
              const nameW = ctx.measureText(nameUpper).width;
              ctx.fillText(nameUpper, lbl.labelX, lbl.labelY);
              ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
              ctx.fillText(codeText, lbl.labelX + nameW, lbl.labelY);
            }
          }
        }

        // Update projected impact flash icons only when flashes exist
        if (impactFlashes.length > 0) {
          const nextFlashes: Array<{
            id: string;
            x: number;
            y: number;
            kind: 'blocked' | 'challenged';
          }> = [];
          for (const fl of impactFlashes) {
            const n = latLngToUnitVector(fl.lat, fl.lng);
            if (camDir.dot(n) < 0.1) continue;
            const sc = g.getScreenCoords(fl.lat, fl.lng, 0.03);
            nextFlashes.push({ id: fl.id, x: sc.x, y: sc.y, kind: fl.kind });
          }
          setFlashCoords(nextFlashes);
        }

        ctx.restore();

        // Smoothly ease auto-rotate speed to 0 while locked and resume 1.5s after release
        if (isSpinning) {
          const controls = g.controls();
          const hasLock = Boolean(
            hoveredLockRef.current || externalLockRef.current || pinnedLockRef.current
          );
          const targetSpeed =
            hasLock || now < spinResumeAtMsRef.current ? 0 : 0.38 * speedMult;
          controls.autoRotateSpeed += (targetSpeed - controls.autoRotateSpeed) * 0.14;
          if (Math.abs(targetSpeed - controls.autoRotateSpeed) < 0.002) {
            controls.autoRotateSpeed = targetSpeed;
          }
        }

        // Keep brackets & anchored card locked to moving globe frame
        if (
          !isDraggingOrZoomingRef.current &&
          (hoveredLockRef.current || externalLockRef.current || pinnedLockRef.current)
        ) {
          syncTargetLockVisuals();
        }
      };

      const loop = (now: number) => {
        if (!shouldAnimate) return;
        rafId = requestAnimationFrame(loop);

        if (spinOnlyCapMs > 0 && now - lastIdleFrame < spinOnlyCapMs) {
          return;
        }
        lastIdleFrame = now;

        const dt = now - prevNow;
        prevNow = now;
        onFrameSampleRef.current(now, dt);
        drawOverlay(now);
      };

      // Draw at least one frame immediately even when paused/static
      lastLabelComputeMsRef.current = 0;
      const initT = window.setTimeout(() => drawOverlay(performance.now()), 30);

      if (shouldAnimate) {
        rafId = requestAnimationFrame(loop);
      }

      return () => {
        window.clearTimeout(initT);
        cancelAnimationFrame(rafId);
      };
    }, [
      shouldAnimate,
      isSpinning,
      speedMult,
      hasAnimatedArcs,
      size.width,
      size.height,
      quality.maxPixelRatio,
      quality.showRadarSweep,
      quality.maxLabels,
      geo.activeCountries,
      geo.viewerPop,
      selectedCountryCode,
      impactFlashes,
      reducedMotion,
      isPlaying,
      syncTargetLockVisuals,
    ]);

    useEffect(() => {
      if (impactFlashes.length === 0) setFlashCoords([]);
    }, [impactFlashes.length]);

    const commitHoverLock = useCallback(
      (
        match: { feature: CountryGeoFeature; part: PolygonPartCache } | null,
        sx: number,
        sy: number
      ) => {
        if (!match) {
          if (lastHoverCodeRef.current !== null || hoveredLockRef.current !== null) {
            lastHoverCodeRef.current = null;
            hoveredLockRef.current = null;
            onHoverCountry(null);
            syncTargetLockVisuals();
          }
          return;
        }

        const alpha2 = match.feature.alpha2?.toUpperCase() || '';
        const code = alpha2 || match.feature.displayName.toUpperCase();
        const stats = alpha2 ? activeByCode.get(alpha2) ?? null : null;
        const name = stats?.name || match.feature.displayName;

        lastHoverCodeRef.current = code;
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
      },
      [activeByCode, onHoverCountry, syncTargetLockVisuals]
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

    // Unified throttled country hover hit-testing (33ms throttle, 40ms enter, 80ms leave)
    const handlePointerMove = useCallback(
      (e: React.PointerEvent<HTMLDivElement>) => {
        const rect = wrapperRef.current?.getBoundingClientRect();
        if (!rect) return;
        const sx = e.clientX - rect.left;
        const sy = e.clientY - rect.top;
        onPointerMoveScreen(sx, sy);

        if (e.pointerType === 'touch' || isDraggingOrZoomingRef.current) return;
        const now = performance.now();
        if (now - lastHoverCheckMsRef.current < 33) return;
        lastHoverCheckMsRef.current = now;

        const g = globeRef.current;
        const coords = g?.toGlobeCoords(sx, sy);
        const match = coords
          ? pickPolygonPartAt(countryFeatures, coords.lng, coords.lat)
          : null;

        if (!match) {
          pendingHoverCodeRef.current = null;
          if (hoverEnterTimerRef.current !== null) {
            window.clearTimeout(hoverEnterTimerRef.current);
            hoverEnterTimerRef.current = null;
          }
          if (lastHoverCodeRef.current !== null && hoverLeaveTimerRef.current === null) {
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

        const nextKey = `${match.feature.alpha2 || match.feature.displayName}:${match.part.partIndex}`;
        if (
          lastHoverCodeRef.current ===
            (match.feature.alpha2?.toUpperCase() || match.feature.displayName.toUpperCase()) &&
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
      },
      [countryFeatures, onPointerMoveScreen, commitHoverLock]
    );

    const handlePointerDownWrapper = useCallback(
      (e: React.PointerEvent<HTMLDivElement>) => {
        onUserInteract();
        pointerDownRef.current = {
          x: e.clientX,
          y: e.clientY,
          pointerType: e.pointerType,
        };
      },
      [onUserInteract]
    );

    const handlePointerUpWrapper = useCallback(
      (e: React.PointerEvent<HTMLDivElement>) => {
        const down = pointerDownRef.current;
        pointerDownRef.current = null;
        if (!down) return;
        const dx = e.clientX - down.x;
        const dy = e.clientY - down.y;
        if (dx * dx + dy * dy > 36) return;

        const rect = wrapperRef.current?.getBoundingClientRect();
        const g = globeRef.current;
        if (!rect || !g) return;
        const sx = e.clientX - rect.left;
        const sy = e.clientY - rect.top;
        const coords = g.toGlobeCoords(sx, sy);
        const match = coords
          ? pickPolygonPartAt(countryFeatures, coords.lng, coords.lat)
          : null;

        clearHoverTimers();
        if (!match) {
          commitHoverLock(null, sx, sy);
          pinnedLockRef.current = null;
          onSelectCountry(null);
          syncTargetLockVisuals();
          return;
        }

        const alpha2 = match.feature.alpha2?.toUpperCase() || '';
        const stats = alpha2 ? activeByCode.get(alpha2) ?? null : null;

        if (down.pointerType === 'touch') {
          commitHoverLock(match, sx, sy);
        }

        if (stats) {
          pinnedLockRef.current = {
            code: alpha2,
            name: stats.name,
            feature: match.feature,
            part: match.part,
            stats,
            hasTooltip: down.pointerType === 'touch',
          };
          onSelectCountry(stats);
          targetLockRef.current?.triggerPinPulse();
          syncTargetLockVisuals();
        } else {
          pinnedLockRef.current = null;
          onSelectCountry(null);
          if (down.pointerType === 'touch') {
            commitHoverLock(match, sx, sy);
          }
          syncTargetLockVisuals();
        }
      },
      [
        countryFeatures,
        activeByCode,
        clearHoverTimers,
        commitHoverLock,
        onSelectCountry,
        syncTargetLockVisuals,
        targetLockRef,
      ]
    );

    return (
      <div
        ref={wrapperRef}
        onPointerDown={handlePointerDownWrapper}
        onPointerUp={handlePointerUpWrapper}
        onWheel={onUserInteract}
        onPointerMove={handlePointerMove}
        onPointerLeave={() => {
          clearHoverTimers();
          pendingHoverCodeRef.current = null;
          commitHoverLock(null, 0, 0);
        }}
        className="relative w-full h-full select-none"
      >
        {/* Cheap static CSS atmospheric halo (replaces expensive WebGL atmosphere shader) */}
        {quality.showHalo && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex items-center justify-center"
          >
            <div
              className="w-[290px] h-[290px] sm:w-[340px] sm:h-[340px] rounded-full"
              style={{
                background:
                  'radial-gradient(circle, rgba(34, 211, 238, 0.08) 58%, rgba(34, 211, 238, 0.02) 70%, transparent 76%)',
              }}
            />
          </div>
        )}

        <Globe
          ref={globeRef}
          width={size.width}
          height={size.height}
          backgroundColor="rgba(0,0,0,0)"
          globeMaterial={globeMaterial}
          showGraticules={false}
          showAtmosphere={false}
          polygonsData={highlightedPolygons}
          polygonGeoJsonGeometry="geometry"
          polygonAltitude={(d) => {
            const f = d as CountryGeoFeature;
            return f.alpha2 && f.alpha2 === selectedCountryCode ? 0.016 : 0.009;
          }}
          polygonCapColor={(d) => {
            const f = d as CountryGeoFeature;
            const active = f.alpha2 ? activeByCode.get(f.alpha2) : undefined;
            if (f.alpha2 && f.alpha2 === selectedCountryCode) {
              return active && active.threats > 0
                ? 'rgba(239, 68, 68, 0.36)'
                : 'rgba(34, 211, 238, 0.28)';
            }
            if (active) {
              return active.threats > 0
                ? 'rgba(127, 29, 29, 0.48)'
                : 'rgba(22, 48, 40, 0.85)';
            }
            return 'rgba(22, 48, 40, 0.45)';
          }}
          polygonSideColor={() => 'rgba(15, 26, 23, 0.35)'}
          polygonStrokeColor={(d) => {
            const f = d as CountryGeoFeature;
            const active = f.alpha2 ? activeByCode.get(f.alpha2) : undefined;
            if (f.alpha2 && f.alpha2 === selectedCountryCode) return '#22d3ee';
            return active && active.threats > 0
              ? 'rgba(239, 68, 68, 0.68)'
              : 'rgba(45, 212, 191, 0.55)';
          }}
          polygonsTransitionDuration={0}
          arcsData={arcsData}
          arcStartLat="startLat"
          arcStartLng="startLng"
          arcEndLat="endLat"
          arcEndLng="endLng"
          arcColor="color"
          arcStroke="stroke"
          arcCurveResolution={quality.arcCurveResolution}
          arcCircularResolution={quality.arcCircularResolution}
          arcDashLength="dashLength"
          arcDashGap="dashGap"
          arcDashAnimateTime="animateTime"
          arcsTransitionDuration={0}
          pointsData={geo.pops}
          pointLat="lat"
          pointLng="lng"
          pointColor={(d) => {
            const p = d as MapGeoPopNode;
            if (p.isViewerPop) return MAP_POP_COLORS.viewerAccent;
            return p.status === 'busy'
              ? MAP_POP_COLORS.busyRing
              : MAP_POP_COLORS.normalRing;
          }}
          pointAltitude={0.024}
          pointRadius={(d) => ((d as MapGeoPopNode).isViewerPop ? 0.42 : 0.28)}
          ringsData={ringsData}
          ringLat="lat"
          ringLng="lng"
          ringColor="color"
          ringMaxRadius="maxRadius"
          ringPropagationSpeed="propagationSpeed"
          ringRepeatPeriod="repeatPeriod"
        />

        {/* Canvas-drawn HUD labels & radar sweep */}
        <canvas
          ref={labelCanvasRef}
          className="pointer-events-none absolute inset-0 w-full h-full"
        />

        {/* Short Attack Impact Shield / Question Flashes (<900ms) */}
        {!reducedMotion &&
          flashCoords.map((fc) => (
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

GlobeHudView.displayName = 'GlobeHudView';
