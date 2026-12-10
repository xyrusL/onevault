import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { geoEquirectangular, geoGraticule10, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import worldAtlasCountries from 'world-atlas/countries-110m.json';
import {
  ArrowsClockwise,
  FastForward,
  MagnifyingGlassMinus,
  MagnifyingGlassPlus,
  Pause,
  Play,
  Spinner,
} from '@phosphor-icons/react';
import type {
  DashboardStats,
  GlobalCountryNode,
} from '../../types/dashboard.types';
import type { MapLayerFilter } from './MapNodeDetailModal';

interface ThreeWorldMapCanvasProps {
  mode: 'globe' | 'flat';
  stats: DashboardStats;
  layer: MapLayerFilter;
  focusedNode: GlobalCountryNode | null;
  onSelectNode: (node: GlobalCountryNode) => void;
}

const TEX_W = 2048;
const TEX_H = 1024;
const GLOBE_RADIUS = 2.35;
const FLAT_W = 8.6;
const FLAT_H = 4.3;

let cachedWorldTexture: THREE.CanvasTexture | null = null;

function getWorldCanvasTexture(): THREE.CanvasTexture {
  if (cachedWorldTexture) return cachedWorldTexture;

  const canvas = document.createElement('canvas');
  canvas.width = TEX_W;
  canvas.height = TEX_H;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Deep OneVault dark-slate ocean
    ctx.fillStyle = '#0D120F';
    ctx.fillRect(0, 0, TEX_W, TEX_H);

    const projection = geoEquirectangular()
      .scale(TEX_W / (2 * Math.PI))
      .translate([TEX_W / 2, TEX_H / 2]);
    const path = geoPath(projection, ctx);

    // Subtle graticule grid
    ctx.beginPath();
    path(geoGraticule10());
    ctx.strokeStyle = 'rgba(90, 240, 179, 0.06)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Landmasses from bundled world-atlas TopoJSON
    const topology = worldAtlasCountries as unknown as Topology<{
      countries: GeometryCollection;
    }>;
    const geo = feature(topology, topology.objects.countries);

    ctx.beginPath();
    path(geo);
    ctx.fillStyle = '#18221D';
    ctx.fill();
    ctx.strokeStyle = '#2B3D33';
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cachedWorldTexture = tex;
  return tex;
}

function latLngToGlobe(lat: number, lng: number, radius: number): THREE.Vector3 {
  const latRad = (lat * Math.PI) / 180;
  const lngRad = (lng * Math.PI) / 180;
  return new THREE.Vector3(
    radius * Math.cos(latRad) * Math.cos(lngRad),
    radius * Math.sin(latRad),
    -radius * Math.cos(latRad) * Math.sin(lngRad)
  );
}

function latLngToFlat(lat: number, lng: number, z = 0.02): THREE.Vector3 {
  return new THREE.Vector3((lng / 180) * (FLAT_W / 2), (lat / 90) * (FLAT_H / 2), z);
}

function nodeColorHex(status: GlobalCountryNode['status']): number {
  if (status === 'threat') return 0xef4444;
  if (status === 'busy') return 0xffa668;
  if (status === 'sync') return 0x7bd0ff;
  return 0x5af0b3;
}

export const ThreeWorldMapCanvas: React.FC<ThreeWorldMapCanvasProps> = ({
  mode,
  stats,
  layer,
  focusedNode,
  onSelectNode,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isPlaying, setIsPlaying] = useState(true);
  const [speedMult, setSpeedMult] = useState<1 | 2>(1);
  const [autoSpin, setAutoSpin] = useState(true);
  const [webglError, setWebglError] = useState(false);
  const [hovered, setHovered] = useState<{
    node: GlobalCountryNode;
    x: number;
    y: number;
  } | null>(null);

  // Refs for live animation loop & imperative camera controllers
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;

  const speedRef = useRef(speedMult);
  speedRef.current = speedMult;

  const autoSpinRef = useRef(autoSpin);
  autoSpinRef.current = autoSpin;

  const cameraControlsRef = useRef<{
    zoomBy: (delta: number) => void;
    resetView: () => void;
    focusNode: (node: GlobalCountryNode) => void;
  } | null>(null);

  const edge = stats.globalEdge;
  const viewerLat = edge?.viewerLat ?? 14.5995;
  const viewerLng = edge?.viewerLng ?? 120.9842;

  const filteredCountries = useMemo(() => {
    const list = edge?.countries ?? [];
    if (layer === 'threats') {
      return list.filter((c) => c.status === 'threat' || c.status === 'sync');
    }
    if (layer === 'api') {
      return list.filter(
        (c) => c.status === 'normal' || c.status === 'busy' || c.status === 'sync'
      );
    }
    if (layer === 'access') {
      return list.filter((c) => c.status === 'sync' || c.requests > 0);
    }
    return list;
  }, [edge?.countries, layer]);

  useEffect(() => {
    if (focusedNode && cameraControlsRef.current) {
      cameraControlsRef.current.focusNode(focusedNode);
    }
  }, [focusedNode]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setWebglError(true);
      return;
    }

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 380;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    const defaultZ = mode === 'globe' ? 6.6 : 6.4;
    let targetCamZ = defaultZ;
    camera.position.set(0, 0, defaultZ);

    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    const disposables: Array<{ dispose: () => void }> = [];
    const worldTex = getWorldCanvasTexture();

    if (mode === 'globe') {
      const sphereGeo = new THREE.SphereGeometry(GLOBE_RADIUS, 64, 64);
      const sphereMat = new THREE.MeshBasicMaterial({ map: worldTex });
      const sphere = new THREE.Mesh(sphereGeo, sphereMat);
      rootGroup.add(sphere);
      disposables.push(sphereGeo, sphereMat);

      // Subtle emerald atmosphere rim
      const atmosGeo = new THREE.SphereGeometry(GLOBE_RADIUS * 1.03, 48, 48);
      const atmosMat = new THREE.MeshBasicMaterial({
        color: 0x5af0b3,
        transparent: true,
        opacity: 0.08,
        side: THREE.BackSide,
      });
      const atmos = new THREE.Mesh(atmosGeo, atmosMat);
      rootGroup.add(atmos);
      disposables.push(atmosGeo, atmosMat);
    } else {
      const planeGeo = new THREE.PlaneGeometry(FLAT_W, FLAT_H);
      const planeMat = new THREE.MeshBasicMaterial({ map: worldTex });
      const plane = new THREE.Mesh(planeGeo, planeMat);
      rootGroup.add(plane);
      disposables.push(planeGeo, planeMat);

      const borderGeo = new THREE.EdgesGeometry(planeGeo);
      const borderMat = new THREE.LineBasicMaterial({
        color: 0x2b3d33,
        transparent: true,
        opacity: 0.65,
      });
      const border = new THREE.LineSegments(borderGeo, borderMat);
      rootGroup.add(border);
      disposables.push(borderGeo, borderMat);
    }

    // Build interactive node beacons, arcs, flowing particles, and shockwave rings
    const interactables: THREE.Mesh[] = [];
    const meshToNode = new Map<THREE.Object3D, GlobalCountryNode>();

    interface FlowParticle {
      mesh: THREE.Mesh;
      curve: THREE.QuadraticBezierCurve3;
      t: number;
      speed: number;
    }
    const flowParticles: FlowParticle[] = [];

    interface PulseRing {
      mesh: THREE.Mesh;
      mat: THREE.MeshBasicMaterial;
      phase: number;
      speed: number;
    }
    const pulseRings: PulseRing[] = [];

    const viewerVec =
      mode === 'globe'
        ? latLngToGlobe(viewerLat, viewerLng, GLOBE_RADIUS + 0.03)
        : latLngToFlat(viewerLat, viewerLng, 0.04);

    const sharedParticleGeo = new THREE.SphereGeometry(0.042, 10, 10);
    const sharedRingGeo = new THREE.RingGeometry(0.07, 0.11, 24);
    disposables.push(sharedParticleGeo, sharedRingGeo);

    filteredCountries.forEach((node) => {
      const color = nodeColorHex(node.status);
      const isThreat = node.status === 'threat';
      const isViewer = node.status === 'sync';

      const pos =
        mode === 'globe'
          ? latLngToGlobe(node.lat, node.lng, GLOBE_RADIUS + 0.03)
          : latLngToFlat(node.lat, node.lng, 0.04);

      const beaconRadius = isViewer ? 0.09 : isThreat ? 0.08 : 0.062;
      const beaconGeo = new THREE.SphereGeometry(beaconRadius, 14, 14);
      const beaconMat = new THREE.MeshBasicMaterial({ color });
      const beacon = new THREE.Mesh(beaconGeo, beaconMat);
      beacon.position.copy(pos);
      rootGroup.add(beacon);
      interactables.push(beacon);
      meshToNode.set(beacon, node);
      disposables.push(beaconGeo, beaconMat);

      // Animated pulse ring for viewer POP & threat nodes
      if (isViewer || isThreat) {
        const ringMat = new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.75,
          side: THREE.DoubleSide,
        });
        const ring = new THREE.Mesh(sharedRingGeo, ringMat);
        ring.position.copy(pos);
        if (mode === 'globe') {
          ring.lookAt(pos.clone().multiplyScalar(2));
        }
        rootGroup.add(ring);
        disposables.push(ringMat);
        pulseRings.push({
          mesh: ring,
          mat: ringMat,
          phase: Math.random(),
          speed: isThreat ? 0.022 : 0.012,
        });
      }

      // Elevated 3D curved arc + flowing particles to viewer POP
      if (!isViewer) {
        const dist = pos.distanceTo(viewerVec);
        let mid: THREE.Vector3;
        if (mode === 'globe') {
          mid = new THREE.Vector3()
            .addVectors(pos, viewerVec)
            .multiplyScalar(0.5)
            .normalize()
            .multiplyScalar(GLOBE_RADIUS + Math.min(1.1, 0.25 + dist * 0.22));
        } else {
          mid = new THREE.Vector3().addVectors(pos, viewerVec).multiplyScalar(0.5);
          mid.z = Math.min(1.5, 0.25 + dist * 0.18);
        }

        const curve = new THREE.QuadraticBezierCurve3(pos, mid, viewerVec);
        const arcPoints = curve.getPoints(32);
        const arcGeo = new THREE.BufferGeometry().setFromPoints(arcPoints);
        const arcColor = isThreat
          ? 0xef4444
          : layer === 'access'
            ? 0x7bd0ff
            : 0x5af0b3;
        const arcMat = new THREE.LineBasicMaterial({
          color: arcColor,
          transparent: true,
          opacity: isThreat ? 0.55 : 0.35,
        });
        const arcLine = new THREE.Line(arcGeo, arcMat);
        rootGroup.add(arcLine);
        disposables.push(arcGeo, arcMat);

        // 2 animated flowing packets per arc
        const packetCount = 2;
        for (let k = 0; k < packetCount; k++) {
          const pMat = new THREE.MeshBasicMaterial({ color: arcColor });
          const pMesh = new THREE.Mesh(sharedParticleGeo, pMat);
          rootGroup.add(pMesh);
          disposables.push(pMat);
          flowParticles.push({
            mesh: pMesh,
            curve,
            t: k / packetCount + Math.random() * 0.2,
            speed: isThreat ? 0.0085 : 0.005,
          });
        }
      }
    });

    // Initial orientation
    const viewerLngRad = (viewerLng * Math.PI) / 180;
    const viewerLatRad = (viewerLat * Math.PI) / 180;

    let targetRotY = mode === 'globe' ? -Math.PI / 2 - viewerLngRad : 0;
    let targetRotX = mode === 'globe' ? viewerLatRad * 0.65 : -0.18;
    let targetPosX = 0;
    let targetPosY = 0;

    if (mode === 'globe') {
      rootGroup.rotation.set(targetRotX, targetRotY, 0);
    } else {
      rootGroup.rotation.set(targetRotX, 0, 0);
    }

    cameraControlsRef.current = {
      zoomBy: (delta: number) => {
        targetCamZ = Math.max(3.4, Math.min(10.5, targetCamZ + delta));
      },
      resetView: () => {
        targetCamZ = defaultZ;
        targetPosX = 0;
        targetPosY = 0;
        if (mode === 'globe') {
          targetRotY = -Math.PI / 2 - viewerLngRad;
          targetRotX = viewerLatRad * 0.65;
        } else {
          targetRotY = 0;
          targetRotX = -0.18;
        }
      },
      focusNode: (node: GlobalCountryNode) => {
        if (mode === 'globe') {
          const nLng = (node.lng * Math.PI) / 180;
          const nLat = (node.lat * Math.PI) / 180;
          targetRotY = -Math.PI / 2 - nLng;
          targetRotX = Math.max(-1.1, Math.min(1.1, nLat));
          targetCamZ = 4.6;
        } else {
          const p = latLngToFlat(node.lat, node.lng, 0);
          targetPosX = -p.x * 0.45;
          targetPosY = -p.y * 0.45;
          targetCamZ = 4.6;
        }
      },
    };

    // Pointer interaction (orbit / pan / hover / click) + wheel zoom
    let isDragging = false;
    let dragMoved = false;
    let prevX = 0;
    let prevY = 0;
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    const dom = renderer.domElement;
    dom.style.cursor = 'grab';

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      dragMoved = false;
      prevX = e.clientX;
      prevY = e.clientY;
      dom.style.cursor = 'grabbing';
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = dom.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      if (isDragging) {
        const dx = e.clientX - prevX;
        const dy = e.clientY - prevY;
        if (Math.abs(dx) > 2 || Math.abs(dy) > 2) dragMoved = true;

        if (mode === 'globe') {
          targetRotY += dx * 0.0065;
          targetRotX = Math.max(-1.15, Math.min(1.15, targetRotX + dy * 0.0055));
        } else {
          targetPosX = Math.max(-3.2, Math.min(3.2, targetPosX + dx * 0.01));
          targetPosY = Math.max(-1.8, Math.min(1.8, targetPosY - dy * 0.01));
        }
        prevX = e.clientX;
        prevY = e.clientY;
        setHovered(null);
        return;
      }

      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(interactables, false);
      if (hits.length > 0) {
        const node = meshToNode.get(hits[0].object);
        if (node) {
          dom.style.cursor = 'pointer';
          setHovered({
            node,
            x: e.clientX - rect.left,
            y: e.clientY - rect.top,
          });
          return;
        }
      }
      dom.style.cursor = 'grab';
      setHovered(null);
    };

    const onPointerUp = () => {
      dom.style.cursor = 'grab';
      if (!dragMoved) {
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(interactables, false);
        if (hits.length > 0) {
          const node = meshToNode.get(hits[0].object);
          if (node) onSelectNode(node);
        }
      }
      isDragging = false;
    };

    const onPointerLeave = () => {
      isDragging = false;
      dom.style.cursor = 'grab';
      setHovered(null);
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      targetCamZ = Math.max(3.4, Math.min(10.5, targetCamZ + e.deltaY * 0.003));
    };

    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointermove', onPointerMove);
    dom.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('pointerleave', onPointerLeave);
    dom.addEventListener('wheel', onWheel, { passive: false });

    const ro = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 380;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    let frameId = 0;
    const animate = () => {
      frameId = requestAnimationFrame(animate);

      if (mode === 'globe' && autoSpinRef.current && !isDragging) {
        targetRotY += 0.0018 * speedRef.current;
      }

      rootGroup.rotation.y += (targetRotY - rootGroup.rotation.y) * 0.08;
      rootGroup.rotation.x += (targetRotX - rootGroup.rotation.x) * 0.08;
      rootGroup.position.x += (targetPosX - rootGroup.position.x) * 0.1;
      rootGroup.position.y += (targetPosY - rootGroup.position.y) * 0.1;
      camera.position.z += (targetCamZ - camera.position.z) * 0.1;

      if (isPlayingRef.current) {
        for (const pkt of flowParticles) {
          pkt.t = (pkt.t + pkt.speed * speedRef.current) % 1;
          pkt.mesh.position.copy(pkt.curve.getPoint(pkt.t));
        }

        for (const pr of pulseRings) {
          pr.phase = (pr.phase + pr.speed * speedRef.current) % 1;
          const scale = 1 + pr.phase * 2.2;
          pr.mesh.scale.set(scale, scale, 1);
          pr.mat.opacity = (1 - pr.phase) * 0.7;
        }
      }

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(frameId);
      ro.disconnect();
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('pointerleave', onPointerLeave);
      dom.removeEventListener('wheel', onWheel);
      for (const d of disposables) d.dispose();
      renderer.dispose();
    };
  }, [mode, filteredCountries, layer, viewerLat, viewerLng, onSelectNode]);

  if (webglError) {
    return (
      <div className="h-72 sm:h-96 rounded-lg border border-default bg-surface-lowest flex items-center justify-center text-xs text-fg-muted">
        WebGL 3D rendering is unavailable in this browser environment.
      </div>
    );
  }

  return (
    <div className="relative h-72 sm:h-[400px] w-full rounded-lg border border-default bg-surface-lowest overflow-hidden select-none">
      <div ref={containerRef} className="w-full h-full" />

      {/* Interactive Map Controller Bar */}
      <div className="absolute top-2.5 right-2.5 flex items-center gap-1 rounded-md border border-default bg-surface-low/90 p-1 backdrop-blur-xs">
        <button
          type="button"
          onClick={() => setIsPlaying((p) => !p)}
          title={isPlaying ? 'Pause flow' : 'Play flow'}
          aria-label={isPlaying ? 'Pause flow' : 'Play flow'}
          className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-[11px] font-mono font-semibold text-fg-primary hover:bg-surface-high cursor-pointer"
        >
          {isPlaying ? <Pause size={12} weight="bold" /> : <Play size={12} weight="bold" />}
        </button>

        <button
          type="button"
          onClick={() => setSpeedMult((s) => (s === 1 ? 2 : 1))}
          title="Toggle flow speed"
          aria-label="Toggle flow speed"
          className={`inline-flex items-center gap-0.5 rounded px-1.5 py-1 text-[10px] font-mono font-semibold cursor-pointer ${
            speedMult === 2
              ? 'bg-primary text-on-primary'
              : 'text-fg-secondary hover:text-fg-primary hover:bg-surface-high'
          }`}
        >
          <FastForward size={11} weight="bold" />
          <span>{speedMult}x</span>
        </button>

        {mode === 'globe' && (
          <button
            type="button"
            onClick={() => setAutoSpin((s) => !s)}
            title={autoSpin ? 'Disable auto-spin' : 'Enable auto-spin'}
            aria-label={autoSpin ? 'Disable auto-spin' : 'Enable auto-spin'}
            className={`inline-flex items-center gap-1 rounded px-1.5 py-1 text-[10px] font-mono font-semibold cursor-pointer ${
              autoSpin
                ? 'bg-on-primary/60 text-primary'
                : 'text-fg-secondary hover:text-fg-primary hover:bg-surface-high'
            }`}
          >
            <Spinner size={12} weight="bold" />
            <span className="hidden sm:inline">Spin</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => cameraControlsRef.current?.zoomBy(-0.9)}
          title="Zoom in"
          aria-label="Zoom in"
          className="rounded p-1 text-fg-secondary hover:text-fg-primary hover:bg-surface-high cursor-pointer"
        >
          <MagnifyingGlassPlus size={12} weight="bold" />
        </button>

        <button
          type="button"
          onClick={() => cameraControlsRef.current?.zoomBy(0.9)}
          title="Zoom out"
          aria-label="Zoom out"
          className="rounded p-1 text-fg-secondary hover:text-fg-primary hover:bg-surface-high cursor-pointer"
        >
          <MagnifyingGlassMinus size={12} weight="bold" />
        </button>

        <button
          type="button"
          onClick={() => cameraControlsRef.current?.resetView()}
          title="Reset view"
          aria-label="Reset view"
          className="rounded p-1 text-fg-secondary hover:text-fg-primary hover:bg-surface-high cursor-pointer"
        >
          <ArrowsClockwise size={12} weight="bold" />
        </button>
      </div>

      {/* Hover Raycast HUD */}
      {hovered && (
        <div
          className="absolute z-20 pointer-events-none rounded-md border border-default bg-surface-low/95 px-2.5 py-1.5 shadow-card font-mono text-[11px] backdrop-blur-xs"
          style={{
            left: Math.min(hovered.x + 12, 360),
            top: Math.max(10, hovered.y - 44),
          }}
        >
          <div className="font-sans font-semibold text-fg-primary">
            {hovered.node.city} ({hovered.node.colo}) · {hovered.node.country}
          </div>
          <div className="text-fg-secondary">
            {hovered.node.requests.toLocaleString()} reqs · {hovered.node.latencyMs}ms ·{' '}
            <span className="uppercase">{hovered.node.status}</span>
          </div>
        </div>
      )}

      {/* Site-Themed Legend */}
      <div className="absolute bottom-2.5 left-2.5 flex flex-wrap items-center gap-2.5 rounded-md border border-default bg-surface-low/90 px-2.5 py-1 font-mono text-[10px] text-fg-secondary backdrop-blur-xs pointer-events-none">
        <span className="inline-flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-secondary" />
          Access
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-primary" />
          API
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-tertiary" />
          Busy
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-error" />
          DDoS
        </span>
      </div>
    </div>
  );
};
