import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { buildTopologyLayout, type PlacedNode } from '../topology-layout.utils';
import type {
  TopologyBatch,
  TopologyEdge,
  TopologyGraph,
  TopologyLayer,
  TopologyNode,
  TopologyRequestRow,
} from '../topology.types';
import {
  CYAN_BASE_HEX,
  CYAN_GRID_HEX,
  DIM_NODE_HEX,
  EDGE_IDLE_HEX,
  LATENCY_BAD_HEX,
  PROBE_HEX,
  SCENE_BG_HEX,
  STATUS_CSS,
  STATUS_HEX,
  THREAT_HEX,
  fmtMs,
  fmtRate,
  isNodeDim,
  latencyHex,
  particleColorHex,
  particleSpeedFromLatency,
} from '../topology.utils';
import { HardwareGeometryLibrary, type NodeRig } from './topology-geometries';

const MAX_SATELLITES = 500;
const MAX_PARTICLES = 300;
const MAX_BURSTS = 120;
const MAX_RINGS = 24;
const FLOOR_Y = -6.8;
const CURVE_SEGMENTS = 10;

interface FlowParticle {
  from: THREE.Vector3;
  ctrl: THREE.Vector3;
  to: THREE.Vector3;
  curved: boolean;
  sourceId: string | null;
  targetId: string;
  t: number;
  speed: number;
  colorHex: number;
  size: number;
  failed: boolean;
  threat: boolean;
  nextHops: string[];
}

interface BurstSpark {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  colorHex: number;
}

interface ImpactRing {
  pos: THREE.Vector3;
  life: number;
  maxLife: number;
  colorHex: number;
}

export interface TopologyHoverEvent {
  node: TopologyNode;
  x: number;
  y: number;
}

export interface TopologyEngineCallbacks {
  onHover: (hover: TopologyHoverEvent | null) => void;
  onSelect: (node: TopologyNode | null) => void;
}

function edgeCurveControl(a: THREE.Vector3, b: THREE.Vector3, index: number): THREE.Vector3 {
  const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
  const arch = ((index % 3) - 1) * 0.45 + 0.25;
  mid.y += arch;
  return mid;
}

function evalEdgePoint(
  a: THREE.Vector3,
  ctrl: THREE.Vector3,
  b: THREE.Vector3,
  t: number,
  curved: boolean,
  out: THREE.Vector3
): THREE.Vector3 {
  if (!curved) return out.lerpVectors(a, b, t);
  const u = 1 - t;
  out.set(
    u * u * a.x + 2 * u * t * ctrl.x + t * t * b.x,
    u * u * a.y + 2 * u * t * ctrl.y + t * t * b.y,
    u * u * a.z + 2 * u * t * ctrl.z + t * t * b.z
  );
  return out;
}

/**
 * Sci-Fi FUI Three.js 3D hardware topology engine + collision-free HUD label overlay.
 * All animation, camera, particle, and transition state lives outside React.
 */
export class TopologySceneEngine {
  private container: HTMLElement;
  private labelCanvas: HTMLCanvasElement;
  private callbacks: TopologyEngineCallbacks;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;

  private geoLib: HardwareGeometryLibrary;
  private nodeGroup = new THREE.Group();
  private mainRigs = new Map<string, NodeRig>();
  private mainHitMeshes: THREE.Mesh[] = [];

  private satNodes: PlacedNode[] = [];
  private satFillMesh: THREE.InstancedMesh;
  private satWireMesh: THREE.InstancedMesh;

  private solidLines: THREE.LineSegments;
  private dashedLines: THREE.LineSegments;
  private edgeControls = new Map<string, THREE.Vector3>();

  private packetHeadMesh: THREE.InstancedMesh;
  private packetTrailMesh: THREE.InstancedMesh;
  private burstMesh: THREE.InstancedMesh;
  private ringMesh: THREE.InstancedMesh;

  private radarSweepGroup = new THREE.Group();

  private placed: PlacedNode[] = [];
  private byId = new Map<string, PlacedNode>();
  private adjacency = new Map<string, Set<string>>();
  private edges: TopologyEdge[] = [];
  private graph: TopologyGraph | null = null;

  private layer: TopologyLayer = 'all';
  private selectedId: string | null = null;
  private hoveredId: string | null = null;
  private reducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  private particles: FlowParticle[] = [];
  private bursts: BurstSpark[] = [];
  private rings: ImpactRing[] = [];
  private sampleBudget = new Map<string, number>();
  private flashUntil = new Map<string, { until: number; hex: number }>();
  private replayPos = 0;

  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private dummy = new THREE.Object3D();
  private tmpColor = new THREE.Color();
  private tmpPos = new THREE.Vector3();
  private tmpNext = new THREE.Vector3();
  private tmpDir = new THREE.Vector3();
  private xAxis = new THREE.Vector3(1, 0, 0);

  private rafId = 0;
  private lastFrameMs = performance.now();
  private width = 800;
  private height = 480;
  private dpr = 1;
  private hasAutoFitted = false;
  private disposed = false;
  private resizeObserver: ResizeObserver;
  private pointerDownPos = { x: 0, y: 0 };

  constructor(
    container: HTMLElement,
    labelCanvas: HTMLCanvasElement,
    callbacks: TopologyEngineCallbacks
  ) {
    this.container = container;
    this.labelCanvas = labelCanvas;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(SCENE_BG_HEX);
    this.scene.fog = new THREE.FogExp2(SCENE_BG_HEX, 0.014);

    const rect = container.getBoundingClientRect();
    this.width = Math.max(1, Math.floor(rect.width));
    this.height = Math.max(1, Math.floor(rect.height));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.camera = new THREE.PerspectiveCamera(42, this.width / this.height, 0.1, 200);
    this.camera.position.set(0, 8, 29);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(this.width, this.height);
    this.renderer.domElement.className = 'block w-full h-full';
    container.insertBefore(this.renderer.domElement, labelCanvas);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 8;
    this.controls.maxDistance = 58;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 0.4;

    this.geoLib = new HardwareGeometryLibrary();
    this.buildHoloEnvironment();
    this.scene.add(this.nodeGroup);

    const satFillMat = new THREE.MeshBasicMaterial({
      color: 0x06101c,
      transparent: true,
      opacity: 0.85,
    });
    const satWireMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      wireframe: true,
      transparent: true,
      opacity: 0.85,
    });
    this.satFillMesh = new THREE.InstancedMesh(this.geoLib.satelliteGeo, satFillMat, MAX_SATELLITES);
    this.satWireMesh = new THREE.InstancedMesh(this.geoLib.satelliteWireGeo, satWireMat, MAX_SATELLITES);
    this.satFillMesh.count = 0;
    this.satWireMesh.count = 0;
    this.satFillMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.satWireMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.satFillMesh);
    this.scene.add(this.satWireMesh);

    this.solidLines = new THREE.LineSegments(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.72 })
    );
    this.scene.add(this.solidLines);

    this.dashedLines = new THREE.LineSegments(
      new THREE.BufferGeometry(),
      new THREE.LineDashedMaterial({
        vertexColors: true,
        dashSize: 0.28,
        gapSize: 0.22,
        transparent: true,
        opacity: 0.75,
      })
    );
    this.scene.add(this.dashedLines);

    const headGeo = new THREE.BoxGeometry(0.2, 0.075, 0.075);
    const trailGeo = new THREE.BoxGeometry(0.46, 0.032, 0.032);
    const addMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      blending: THREE.AdditiveBlending,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });
    const trailMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      blending: THREE.AdditiveBlending,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    this.packetHeadMesh = new THREE.InstancedMesh(headGeo, addMat, MAX_PARTICLES);
    this.packetTrailMesh = new THREE.InstancedMesh(trailGeo, trailMat, MAX_PARTICLES);
    this.packetHeadMesh.count = 0;
    this.packetTrailMesh.count = 0;
    this.packetHeadMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.packetTrailMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.packetHeadMesh);
    this.scene.add(this.packetTrailMesh);

    const sparkGeo = new THREE.BoxGeometry(0.08, 0.08, 0.08);
    this.burstMesh = new THREE.InstancedMesh(sparkGeo, addMat, MAX_BURSTS);
    this.burstMesh.count = 0;
    this.burstMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.burstMesh);

    const ringGeo = new THREE.RingGeometry(0.78, 0.92, 16);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.ringMesh = new THREE.InstancedMesh(ringGeo, ringMat, MAX_RINGS);
    this.ringMesh.count = 0;
    this.ringMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.ringMesh);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);
    this.handleResize();

    this.bindEvents();
    this.startLoop();
  }

  private buildHoloEnvironment(): void {
    const half = 24;
    const step = 2;
    const positions: number[] = [];
    const colors: number[] = [];
    const base = new THREE.Color(CYAN_GRID_HEX);

    const pushSeg = (x1: number, z1: number, x2: number, z2: number) => {
      const d1 = Math.hypot(x1, z1);
      const d2 = Math.hypot(x2, z2);
      const a1 = Math.max(0, 1 - d1 / (half * 1.05)) * 0.22;
      const a2 = Math.max(0, 1 - d2 / (half * 1.05)) * 0.22;
      if (a1 <= 0.01 && a2 <= 0.01) return;
      positions.push(x1, FLOOR_Y, z1, x2, FLOOR_Y, z2);
      colors.push(base.r * a1, base.g * a1, base.b * a1, base.r * a2, base.g * a2, base.b * a2);
    };

    for (let i = -half; i <= half; i += step) {
      for (let j = -half; j < half; j += step) {
        pushSeg(i, j, i, j + step);
        pushSeg(j, i, j + step, i);
      }
    }

    const gridGeo = new THREE.BufferGeometry();
    gridGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    gridGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    this.scene.add(
      new THREE.LineSegments(
        gridGeo,
        new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9 })
      )
    );

    const workerFloorX = -1.4;
    for (const r of [2.1, 3.9, 6.1]) {
      const pts: THREE.Vector3[] = [];
      const segs = 48;
      for (let i = 0; i < segs; i += 1) {
        const a0 = (i / segs) * Math.PI * 2;
        const a1 = ((i + 1) / segs) * Math.PI * 2;
        pts.push(
          new THREE.Vector3(Math.cos(a0) * r, 0, Math.sin(a0) * r),
          new THREE.Vector3(Math.cos(a1) * r, 0, Math.sin(a1) * r)
        );
      }
      const circle = new THREE.LineSegments(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: CYAN_BASE_HEX, transparent: true, opacity: 0.16 })
      );
      circle.position.set(workerFloorX, FLOOR_Y + 0.01, 0);
      this.scene.add(circle);
    }

    this.radarSweepGroup.position.set(workerFloorX, FLOOR_Y + 0.02, 0);
    const sweepLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(16, 0, 0),
      ]),
      new THREE.LineBasicMaterial({ color: CYAN_GRID_HEX, transparent: true, opacity: 0.24 })
    );
    this.radarSweepGroup.add(sweepLine);

    const sectorGeo = new THREE.RingGeometry(0.4, 16, 16, 1, 0, 0.32);
    const sector = new THREE.Mesh(
      sectorGeo,
      new THREE.MeshBasicMaterial({
        color: CYAN_GRID_HEX,
        transparent: true,
        opacity: 0.04,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    sector.rotation.x = -Math.PI / 2;
    this.radarSweepGroup.add(sector);
    this.scene.add(this.radarSweepGroup);
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointermove', this.onPointerMove);
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('pointerleave', this.onPointerLeave);
  }

  private handleResize(): void {
    const rect = this.container.getBoundingClientRect();
    this.width = Math.max(1, Math.floor(rect.width));
    this.height = Math.max(1, Math.floor(rect.height));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(this.width, this.height);

    this.labelCanvas.width = Math.round(this.width * this.dpr);
    this.labelCanvas.height = Math.round(this.height * this.dpr);
    this.labelCanvas.style.width = `${this.width}px`;
    this.labelCanvas.style.height = `${this.height}px`;
  }

  setLayer(layer: TopologyLayer): void {
    this.layer = layer;
    if (layer === 'health') {
      this.particles.length = 0;
      this.bursts.length = 0;
      this.rings.length = 0;
    }
    this.refreshColorsAndEdges();
  }

  setAutoOrbit(enabled: boolean): void {
    this.controls.autoRotate = enabled;
  }

  setSelected(nodeId: string | null): void {
    this.selectedId = nodeId;
    this.refreshColorsAndEdges();
  }

  setGraph(graph: TopologyGraph): void {
    const prevRange = this.graph?.range;
    this.graph = graph;
    this.edges = graph.edges;
    const layout = buildTopologyLayout(graph.nodes, this.edges);
    this.placed = layout.placed;
    this.byId = layout.byId;
    this.adjacency = layout.adjacency;

    if (prevRange !== graph.range) {
      this.particles.length = 0;
      this.bursts.length = 0;
      this.rings.length = 0;
      this.replayPos = 0;
    }

    this.syncNodeMeshes();
    this.refreshColorsAndEdges();

    if (!this.hasAutoFitted && this.placed.length > 0) {
      this.hasAutoFitted = true;
      this.fitView();
    }
  }

  fitView(): void {
    if (this.placed.length === 0) return;
    const box = new THREE.Box3();
    for (const item of this.placed) box.expandByPoint(item.pos);
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    box.getCenter(center);
    box.getSize(size);

    center.y -= 0.45;

    const fovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const vDist = (size.y * 0.5 + 2.8) / Math.tan(fovRad * 0.5);
    const hFov = 2 * Math.atan(Math.tan(fovRad * 0.5) * this.camera.aspect);
    const hDist = (size.x * 0.5 + 3.0) / Math.tan(hFov * 0.5);
    const dist = Math.max(14, Math.max(vDist, hDist) * 1.16);

    this.controls.target.copy(center);
    this.camera.position.set(center.x, center.y + dist * 0.25, center.z + dist * 0.96);
    this.controls.update();
  }

  private syncNodeMeshes(): void {
    const mainNodes = this.placed.filter((p) => p.node.role !== 'route');
    const satNodes = this.placed.filter((p) => p.node.role === 'route').slice(0, MAX_SATELLITES);
    this.satNodes = satNodes;

    const nextIds = new Set(mainNodes.map((p) => p.node.id));
    for (const [id, rig] of this.mainRigs) {
      if (!nextIds.has(id)) {
        this.nodeGroup.remove(rig.group);
        for (const m of rig.fillMeshes) (m.material as THREE.Material).dispose();
        for (const l of rig.wireLines) (l.material as THREE.Material).dispose();
        for (const led of rig.leds) (led.material as THREE.Material).dispose();
        if (rig.beam) {
          rig.beam.geometry.dispose();
          (rig.beam.material as THREE.Material).dispose();
        }
        this.mainRigs.delete(id);
      }
    }

    this.mainHitMeshes = [];
    for (const item of mainNodes) {
      const scale = Math.max(0.75, Math.min(1.38, item.radius * 1.75));
      let rig = this.mainRigs.get(item.node.id);
      if (!rig) {
        rig = this.geoLib.buildMainNodeRig(item.node, item.pos, scale, FLOOR_Y);
        this.mainRigs.set(item.node.id, rig);
        this.nodeGroup.add(rig.group);
      } else {
        rig.node = item.node;
        rig.group.position.copy(item.pos);
        rig.baseScale = scale;
        rig.group.scale.setScalar(scale);
      }
      this.mainHitMeshes.push(...rig.fillMeshes);
    }

    this.satFillMesh.count = satNodes.length;
    this.satWireMesh.count = satNodes.length;
  }

  private refreshColorsAndEdges(): void {
    const focusId = this.selectedId ?? this.hoveredId;
    const neighbors = focusId ? this.adjacency.get(focusId) : undefined;
    const now = performance.now();

    for (const rig of this.mainRigs.values()) {
      const dim = isNodeDim(rig.node);
      const isFocused = focusId === rig.node.id || (neighbors?.has(rig.node.id) ?? false);
      const dimmedBySel = focusId !== null && !isFocused;
      const flash = this.flashUntil.get(rig.node.id);
      const flashing = flash && flash.until > now;

      const hex = flashing
        ? flash.hex
        : dim
          ? DIM_NODE_HEX
          : STATUS_HEX[rig.node.status];
      rig.targetColor.setHex(hex);
      if (dimmedBySel) rig.targetColor.multiplyScalar(0.24);
      else if (dim) rig.targetColor.multiplyScalar(0.5);
      else if (this.hoveredId === rig.node.id) rig.targetColor.multiplyScalar(1.3);

      const wireOpacity = dimmedBySel ? 0.2 : dim ? 0.42 : 0.94;
      for (const w of rig.wireLines) {
        (w.material as THREE.LineBasicMaterial).opacity = wireOpacity;
      }
      for (const m of rig.fillMeshes) {
        (m.material as THREE.MeshBasicMaterial).opacity = dimmedBySel ? 0.25 : dim ? 0.52 : 0.85;
      }
      for (const led of rig.leds) {
        (led.material as THREE.MeshBasicMaterial).color.setHex(
          dim ? 0x16202e : STATUS_HEX[rig.node.status]
        );
      }
      if (rig.beam) {
        (rig.beam.material as THREE.LineBasicMaterial).color.setHex(
          dim ? DIM_NODE_HEX : CYAN_BASE_HEX
        );
        (rig.beam.material as THREE.LineBasicMaterial).opacity = dimmedBySel ? 0.08 : 0.26;
      }
    }

    for (let i = 0; i < this.satNodes.length; i += 1) {
      const item = this.satNodes[i];
      const dim = isNodeDim(item.node);
      const isFocused = focusId === item.node.id || (neighbors?.has(item.node.id) ?? false);
      const dimmedBySel = focusId !== null && !isFocused;

      this.dummy.position.copy(item.pos);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.setScalar(item.radius);
      this.dummy.updateMatrix();
      this.satFillMesh.setMatrixAt(i, this.dummy.matrix);
      this.satWireMesh.setMatrixAt(i, this.dummy.matrix);

      this.tmpColor.setHex(dim ? DIM_NODE_HEX : STATUS_HEX[item.node.status]);
      if (dimmedBySel) this.tmpColor.multiplyScalar(0.2);
      else if (dim) this.tmpColor.multiplyScalar(0.45);
      this.satWireMesh.setColorAt(i, this.tmpColor);
    }
    this.satFillMesh.instanceMatrix.needsUpdate = true;
    this.satWireMesh.instanceMatrix.needsUpdate = true;
    if (this.satWireMesh.instanceColor) this.satWireMesh.instanceColor.needsUpdate = true;

    const solidPos: number[] = [];
    const solidColors: number[] = [];
    const dashedPos: number[] = [];
    const dashedColors: number[] = [];
    this.edgeControls.clear();

    const maxReq = Math.max(1, ...this.edges.map((e) => e.reqPerMin));
    const trafficBoost = this.layer === 'traffic';

    for (let idx = 0; idx < this.edges.length; idx += 1) {
      const edge = this.edges[idx];
      const s = this.byId.get(edge.source);
      const t = this.byId.get(edge.target);
      if (!s || !t) continue;

      const isConn = focusId !== null && (edge.source === focusId || edge.target === focusId);
      const dimmedBySel = focusId !== null && !isConn;
      const highErr = edge.errRate >= 0.05;
      const isDashed = highErr || edge.kind === 'probe';

      const colHex = highErr
        ? LATENCY_BAD_HEX
        : edge.count === 0 && edge.kind !== 'probe'
          ? EDGE_IDLE_HEX
          : latencyHex(edge.avgLatencyMs);
      this.tmpColor.setHex(colHex);

      let intensity = edge.count === 0 ? 0.25 : 0.65;
      if (isConn) intensity = 1.0;
      else if (dimmedBySel) intensity = 0.1;
      else if (this.layer === 'health') intensity *= 0.6;
      this.tmpColor.multiplyScalar(intensity);

      const curved = t.node.role !== 'route' && !isDashed;
      const ctrl = edgeCurveControl(s.pos, t.pos, idx);
      this.edgeControls.set(edge.id, ctrl);

      if (isDashed) {
        dashedPos.push(s.pos.x, s.pos.y, s.pos.z, t.pos.x, t.pos.y, t.pos.z);
        dashedColors.push(
          this.tmpColor.r,
          this.tmpColor.g,
          this.tmpColor.b,
          this.tmpColor.r,
          this.tmpColor.g,
          this.tmpColor.b
        );
      } else {
        const normVol =
          edge.reqPerMin > 0 ? Math.log10(edge.reqPerMin + 1) / Math.log10(maxReq + 1) : 0;
        const passes = isConn || (trafficBoost && normVol > 0.35) || normVol > 0.65 ? 2 : 1;

        for (let pass = 0; pass < passes; pass += 1) {
          const offsetY = pass === 0 ? 0 : 0.045;
          for (let seg = 0; seg < CURVE_SEGMENTS; seg += 1) {
            evalEdgePoint(s.pos, ctrl, t.pos, seg / CURVE_SEGMENTS, curved, this.tmpPos);
            evalEdgePoint(s.pos, ctrl, t.pos, (seg + 1) / CURVE_SEGMENTS, curved, this.tmpNext);
            solidPos.push(
              this.tmpPos.x,
              this.tmpPos.y + offsetY,
              this.tmpPos.z,
              this.tmpNext.x,
              this.tmpNext.y + offsetY,
              this.tmpNext.z
            );
            solidColors.push(
              this.tmpColor.r,
              this.tmpColor.g,
              this.tmpColor.b,
              this.tmpColor.r,
              this.tmpColor.g,
              this.tmpColor.b
            );
          }
        }
      }
    }

    this.solidLines.geometry.setAttribute('position', new THREE.Float32BufferAttribute(solidPos, 3));
    this.solidLines.geometry.setAttribute('color', new THREE.Float32BufferAttribute(solidColors, 3));
    this.dashedLines.geometry.setAttribute('position', new THREE.Float32BufferAttribute(dashedPos, 3));
    this.dashedLines.geometry.setAttribute('color', new THREE.Float32BufferAttribute(dashedColors, 3));
    this.dashedLines.computeLineDistances();
  }

  ingestBatch(batch: TopologyBatch): void {
    if (this.reducedMotion || this.layer === 'health') return;
    const reqs = batch.requests;
    const headroom = Math.max(0, MAX_PARTICLES - this.particles.length);
    const step = reqs.length > headroom && headroom > 0 ? Math.ceil(reqs.length / headroom) : 1;

    for (let i = 0; i < reqs.length; i += step) {
      if (this.particles.length >= MAX_PARTICLES) break;
      this.spawnFromRequest(reqs[i]);
    }
    for (const probe of batch.probes) {
      if (this.particles.length >= MAX_PARTICLES) break;
      const w = this.byId.get('worker');
      const dst = this.byId.get(probe.target);
      if (!w || !dst) continue;
      this.particles.push({
        from: w.pos.clone(),
        ctrl: w.pos.clone(),
        to: dst.pos.clone(),
        curved: false,
        sourceId: 'worker',
        targetId: dst.node.id,
        t: 0,
        speed: particleSpeedFromLatency(probe.ms),
        colorHex: probe.ok ? PROBE_HEX : LATENCY_BAD_HEX,
        size: 0.9,
        failed: !probe.ok,
        threat: false,
        nextHops: [],
      });
    }
  }

  private spawnFromRequest(req: TopologyRequestRow): void {
    const failed = req.status >= 500;
    if (req.threat) {
      this.spawnExternalThreat(req.grp);
      return;
    }
    const hops: string[] = [];
    if (this.byId.has(`pop:${req.pop}`)) hops.push(`pop:${req.pop}`);
    if (this.byId.has('worker')) hops.push('worker');
    if (this.byId.has(`api:${req.grp}`)) hops.push(`api:${req.grp}`);
    if (this.byId.has(`route:${req.grp}:${req.route}`)) hops.push(`route:${req.grp}:${req.route}`);

    if (hops.length < 2) return;
    const src = this.byId.get(hops[0]);
    const dst = this.byId.get(hops[1]);
    if (!src || !dst) return;

    const edgeId = `${hops[0]}>${hops[1]}`;
    const ctrl = this.edgeControls.get(edgeId) ?? src.pos.clone();
    this.particles.push({
      from: src.pos.clone(),
      ctrl: ctrl.clone(),
      to: dst.pos.clone(),
      curved: dst.node.role !== 'route',
      sourceId: hops[0],
      targetId: hops[1],
      t: 0,
      speed: particleSpeedFromLatency(req.ms),
      colorHex: particleColorHex(req.ms, failed, false),
      size: failed ? 1.25 : 1.0,
      failed,
      threat: false,
      nextHops: hops.slice(2),
    });
  }

  private spawnExternalThreat(groupKey = 'auth'): void {
    if (this.particles.length >= MAX_PARTICLES) return;
    const dst =
      this.byId.get('api:auth') ??
      this.byId.get(`api:${groupKey}`) ??
      this.byId.get('worker');
    if (!dst) return;

    const from = new THREE.Vector3(
      dst.pos.x - 10 - Math.random() * 4,
      dst.pos.y + 5 + (Math.random() - 0.5) * 4,
      dst.pos.z + (Math.random() - 0.5) * 7
    );
    this.particles.push({
      from,
      ctrl: from.clone(),
      to: dst.pos.clone(),
      curved: false,
      sourceId: null,
      targetId: dst.node.id,
      t: 0,
      speed: 0.95,
      colorHex: THREAT_HEX,
      size: 1.35,
      failed: true,
      threat: true,
      nextHops: [],
    });
  }

  private stepSimulation(dt: number): void {
    const workerRig = this.mainRigs.get('worker');
    if (workerRig?.ring && !this.reducedMotion) {
      workerRig.ring.rotation.y += dt * 0.45;
    }
    if (!this.reducedMotion) {
      this.radarSweepGroup.rotation.y -= dt * 0.18;
    }

    const lerpAlpha = Math.min(1, dt * 6);
    for (const rig of this.mainRigs.values()) {
      rig.currentColor.lerp(rig.targetColor, lerpAlpha);
      for (const w of rig.wireLines) {
        (w.material as THREE.LineBasicMaterial).color.copy(rig.currentColor);
      }
    }

    if (this.reducedMotion || this.layer === 'health' || !this.graph || this.graph.empty) {
      this.packetHeadMesh.count = 0;
      this.packetTrailMesh.count = 0;
      this.burstMesh.count = 0;
      this.ringMesh.count = 0;
      return;
    }

    const isLive = this.graph.range === 'live';
    const trafficMult = this.layer === 'traffic' ? 1.7 : 1.0;
    const activeEdges = this.edges.filter((e) => e.count > 0);

    if (activeEdges.length > 0) {
      if (isLive) {
        const maxC = Math.max(1, ...activeEdges.map((e) => e.count));
        for (const e of activeEdges) {
          if (this.particles.length >= MAX_PARTICLES) break;
          const weight = (0.28 + (e.count / maxC) * 2.1) * trafficMult;
          const next = (this.sampleBudget.get(e.id) ?? Math.random() * 0.6) + dt * weight;
          if (next >= 1) {
            this.sampleBudget.set(e.id, next - 1);
            this.spawnEdgeSample(e, Math.random() < e.errRate);
          } else {
            this.sampleBudget.set(e.id, next);
          }
        }
        const auth = this.byId.get('api:auth');
        if (auth && auth.node.totals.threats > 0) {
          const next = (this.sampleBudget.get('threat:auth') ?? 0) + dt * 0.5;
          if (next >= 1) {
            this.sampleBudget.set('threat:auth', next - 1);
            this.spawnExternalThreat('auth');
          } else {
            this.sampleBudget.set('threat:auth', next);
          }
        }
      } else if (this.graph.timeline.length > 0) {
        this.replayPos = (this.replayPos + dt * 0.05) % 1;
        const idx = Math.min(
          this.graph.timeline.length - 1,
          Math.floor(this.replayPos * this.graph.timeline.length)
        );
        const bucket = this.graph.timeline[idx];
        if (bucket && bucket.count > 0) {
          const maxB = Math.max(1, ...this.graph.timeline.map((b) => b.count));
          const maxE = Math.max(1, ...activeEdges.map((e) => e.count));
          const bScale = (0.35 + (bucket.count / maxB) * 2.6) * trafficMult;
          const errProb = bucket.errors / bucket.count;

          for (const e of activeEdges) {
            if (this.particles.length >= MAX_PARTICLES) break;
            const next =
              (this.sampleBudget.get(e.id) ?? 0) + dt * (0.22 + (e.count / maxE) * 1.4) * bScale;
            if (next >= 1) {
              this.sampleBudget.set(e.id, next - 1);
              this.spawnEdgeSample(
                e,
                Math.random() < Math.max(errProb, e.errRate),
                bucket.avgMs || e.avgLatencyMs
              );
            } else {
              this.sampleBudget.set(e.id, next);
            }
          }
          if (bucket.threats > 0) {
            const next = (this.sampleBudget.get('replay-threat') ?? 0) + dt * 0.8;
            if (next >= 1) {
              this.sampleBudget.set('replay-threat', next - 1);
              this.spawnExternalThreat('auth');
            } else {
              this.sampleBudget.set('replay-threat', next);
            }
          }
        }
      }
    }

    const now = performance.now();
    let flashChanged = false;
    for (const [id, info] of this.flashUntil) {
      if (info.until <= now) {
        this.flashUntil.delete(id);
        flashChanged = true;
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.t += dt * p.speed;
      if (p.t >= 1) {
        if (p.nextHops.length > 0) {
          const cur = this.byId.get(p.targetId);
          const nextId = p.nextHops.shift()!;
          const nxt = this.byId.get(nextId);
          if (cur && nxt) {
            const eid = `${p.targetId}>${nextId}`;
            p.sourceId = p.targetId;
            p.targetId = nextId;
            p.from.copy(cur.pos);
            p.to.copy(nxt.pos);
            p.ctrl.copy(this.edgeControls.get(eid) ?? cur.pos);
            p.curved = nxt.node.role !== 'route';
            p.t = 0;
            continue;
          }
        }

        if (p.failed || p.threat) {
          const flashHex = p.threat ? THREAT_HEX : LATENCY_BAD_HEX;
          this.flashUntil.set(p.targetId, { until: now + 380, hex: flashHex });
          flashChanged = true;
          this.spawnBurst(p.to, flashHex);
          this.spawnRing(p.to, flashHex);
        }
        this.particles.splice(i, 1);
        continue;
      }

      evalEdgePoint(p.from, p.ctrl, p.to, p.t, p.curved, this.tmpPos);
      evalEdgePoint(p.from, p.ctrl, p.to, Math.max(0, p.t - 0.045), p.curved, this.tmpNext);
      this.tmpDir.subVectors(this.tmpPos, this.tmpNext);
      if (this.tmpDir.lengthSq() > 0.00001) {
        this.tmpDir.normalize();
        this.dummy.quaternion.setFromUnitVectors(this.xAxis, this.tmpDir);
      } else {
        this.dummy.quaternion.identity();
      }

      const scaleMult = p.size * (this.layer === 'traffic' ? 1.25 : 1);
      this.dummy.position.copy(this.tmpPos);
      this.dummy.scale.setScalar(scaleMult);
      this.dummy.updateMatrix();
      this.packetHeadMesh.setMatrixAt(i, this.dummy.matrix);

      this.tmpNext.lerpVectors(this.tmpNext, this.tmpPos, 0.5);
      this.dummy.position.copy(this.tmpNext);
      this.dummy.scale.setScalar(scaleMult);
      this.dummy.updateMatrix();
      this.packetTrailMesh.setMatrixAt(i, this.dummy.matrix);

      this.tmpColor.setHex(p.colorHex);
      this.packetHeadMesh.setColorAt(i, this.tmpColor);
      this.packetTrailMesh.setColorAt(i, this.tmpColor);
    }

    this.packetHeadMesh.count = this.particles.length;
    this.packetTrailMesh.count = this.particles.length;
    this.packetHeadMesh.instanceMatrix.needsUpdate = true;
    this.packetTrailMesh.instanceMatrix.needsUpdate = true;
    if (this.packetHeadMesh.instanceColor) this.packetHeadMesh.instanceColor.needsUpdate = true;
    if (this.packetTrailMesh.instanceColor) this.packetTrailMesh.instanceColor.needsUpdate = true;

    for (let i = this.bursts.length - 1; i >= 0; i -= 1) {
      const b = this.bursts[i];
      b.life += dt;
      if (b.life >= b.maxLife) {
        this.bursts.splice(i, 1);
        continue;
      }
      b.pos.addScaledVector(b.vel, dt);
      b.vel.multiplyScalar(0.92);
      this.dummy.position.copy(b.pos);
      this.dummy.rotation.set(b.life * 6, b.life * 4, 0);
      this.dummy.scale.setScalar(1 - b.life / b.maxLife);
      this.dummy.updateMatrix();
      this.burstMesh.setMatrixAt(i, this.dummy.matrix);
      this.tmpColor.setHex(b.colorHex);
      this.burstMesh.setColorAt(i, this.tmpColor);
    }
    this.burstMesh.count = this.bursts.length;
    this.burstMesh.instanceMatrix.needsUpdate = true;
    if (this.burstMesh.instanceColor) this.burstMesh.instanceColor.needsUpdate = true;

    for (let i = this.rings.length - 1; i >= 0; i -= 1) {
      const r = this.rings[i];
      r.life += dt;
      if (r.life >= r.maxLife) {
        this.rings.splice(i, 1);
        continue;
      }
      const p = r.life / r.maxLife;
      this.dummy.position.copy(r.pos);
      this.dummy.quaternion.copy(this.camera.quaternion);
      this.dummy.scale.setScalar((0.7 + p * 1.9) * (1 - p * 0.15));
      this.dummy.updateMatrix();
      this.ringMesh.setMatrixAt(i, this.dummy.matrix);
      this.tmpColor.setHex(r.colorHex).multiplyScalar(1 - p);
      this.ringMesh.setColorAt(i, this.tmpColor);
    }
    this.ringMesh.count = this.rings.length;
    this.ringMesh.instanceMatrix.needsUpdate = true;
    if (this.ringMesh.instanceColor) this.ringMesh.instanceColor.needsUpdate = true;

    if (flashChanged) {
      this.refreshColorsAndEdges();
    }
  }

  private spawnEdgeSample(edge: TopologyEdge, failed: boolean, latencyOverride?: number): void {
    const src = this.byId.get(edge.source);
    const dst = this.byId.get(edge.target);
    if (!src || !dst) return;
    const ms = latencyOverride ?? edge.avgLatencyMs;
    const hex =
      edge.kind === 'probe' && !failed ? PROBE_HEX : particleColorHex(ms, failed, false);
    const curved = dst.node.role !== 'route' && edge.kind !== 'probe' && edge.errRate < 0.05;
    this.particles.push({
      from: src.pos.clone(),
      ctrl: (this.edgeControls.get(edge.id) ?? src.pos).clone(),
      to: dst.pos.clone(),
      curved,
      sourceId: edge.source,
      targetId: edge.target,
      t: 0,
      speed: particleSpeedFromLatency(ms),
      colorHex: hex,
      size: failed ? 1.25 : dst.node.role === 'route' ? 0.75 : 1.0,
      failed,
      threat: false,
      nextHops: [],
    });
  }

  private spawnBurst(origin: THREE.Vector3, colorHex: number): void {
    for (let i = 0; i < 6; i += 1) {
      if (this.bursts.length >= MAX_BURSTS) this.bursts.shift();
      this.bursts.push({
        pos: origin.clone(),
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 3.6,
          (Math.random() - 0.5) * 3.6,
          (Math.random() - 0.5) * 3.6
        ),
        life: 0,
        maxLife: 0.45 + Math.random() * 0.2,
        colorHex,
      });
    }
  }

  private spawnRing(origin: THREE.Vector3, colorHex: number): void {
    if (this.rings.length >= MAX_RINGS) this.rings.shift();
    this.rings.push({ pos: origin.clone(), life: 0, maxLife: 0.55, colorHex });
  }

  private renderLabels(): void {
    const ctx = this.labelCanvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);
    if (this.placed.length === 0) return;

    const camDist = this.camera.position.distanceTo(this.controls.target);
    const zoomedIn = camDist < 19;
    const focusId = this.selectedId ?? this.hoveredId;
    const neighbors = focusId ? this.adjacency.get(focusId) : undefined;

    const proj = new THREE.Vector3();
    const candidates: {
      item: PlacedNode;
      sx: number;
      sy: number;
      name: string;
      sub: string;
      priority: number;
      isFocused: boolean;
    }[] = [];

    for (const item of this.placed) {
      const isFocused = item.node.id === focusId;
      const isSatellite = item.node.role === 'route';
      if (isSatellite && !isFocused && !zoomedIn) continue;

      proj.copy(item.pos);
      proj.project(this.camera);
      if (proj.z < -1 || proj.z > 1) continue;

      const sx = (proj.x * 0.5 + 0.5) * this.width;
      const sy = (-proj.y * 0.5 + 0.5) * this.height;
      if (sx < -30 || sx > this.width + 30 || sy < -20 || sy > this.height + 20) continue;

      const rawName =
        item.node.role === 'route'
          ? item.node.label.replace(/^\/api\//, '')
          : item.node.label;
      const name = rawName.toUpperCase();
      const dim = isNodeDim(item.node);
      const sub = item.node.probe
        ? `PROBE ${fmtMs(item.node.probe.latencyMs).toUpperCase()}`
        : dim
          ? 'IDLE'
          : `${fmtMs(item.node.metrics.p95).toUpperCase()} · ${fmtRate(item.node.metrics.reqPerMin)}/M`;

      const priority = isFocused ? 100 : item.priority + (neighbors?.has(item.node.id) ? 2 : 0);
      candidates.push({ item, sx, sy, name, sub, priority, isFocused });
    }

    candidates.sort((a, b) => b.priority - a.priority);

    const placedBoxes: { x: number; y: number; w: number; h: number }[] = [];
    for (const c of candidates) {
      if (c.item.node.role !== 'route') {
        placedBoxes.push({ x: c.sx - 12, y: c.sy - 12, w: 24, h: 24 });
      }
    }

    const offsets: [number, number][] = [
      [18, 22],
      [18, -28],
      [-18, 22],
      [-18, -28],
      [0, 32],
      [0, -34],
    ];

    for (const c of candidates) {
      ctx.font = '600 9.5px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
      const w1 = ctx.measureText(c.name).width;
      ctx.font = '500 8.5px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
      const w2 = ctx.measureText(c.sub).width;
      const boxW = Math.max(w1, w2) + 12;
      const boxH = 24;

      let chosen: { x: number; y: number; ax: number; ay: number } | null = null;
      for (const [dx, dy] of offsets) {
        const cx = c.sx + dx;
        const cy = c.sy + dy;
        const bx = dx > 0 ? cx : dx < 0 ? cx - boxW : cx - boxW * 0.5;
        const by = cy - boxH * 0.5;
        if (bx < 6 || bx + boxW > this.width - 6 || by < 6 || by + boxH > this.height - 32) {
          continue;
        }
        const overlaps = placedBoxes.some(
          (b) => bx < b.x + b.w + 5 && bx + boxW + 5 > b.x && by < b.y + b.h + 4 && by + boxH + 4 > b.y
        );
        if (!overlaps) {
          const ax = dx > 0 ? bx : dx < 0 ? bx + boxW : bx + boxW * 0.5;
          const ay = by + boxH * 0.5;
          chosen = { x: bx, y: by, ax, ay };
          break;
        }
      }

      if (!chosen && !c.isFocused) continue;
      const bx = chosen ? chosen.x : Math.max(6, Math.min(this.width - boxW - 6, c.sx + 16));
      const by = chosen ? chosen.y : Math.max(6, Math.min(this.height - boxH - 34, c.sy + 18));
      const ax = chosen ? chosen.ax : bx;
      const ay = chosen ? chosen.ay : by + boxH * 0.5;
      placedBoxes.push({ x: bx, y: by, w: boxW, h: boxH });

      const dim = isNodeDim(c.item.node);
      const dimmedBySel =
        focusId !== null && !c.isFocused && !(neighbors?.has(c.item.node.id) ?? false);
      const statusColor = dim ? '#64748b' : STATUS_CSS[c.item.node.status];
      ctx.globalAlpha = dimmedBySel ? 0.2 : dim ? 0.55 : 0.94;

      const kneeX = c.sx + (ax - c.sx) * 0.45;
      ctx.strokeStyle = c.isFocused ? 'rgba(125, 249, 255, 0.85)' : 'rgba(56, 189, 248, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(c.sx, c.sy);
      ctx.lineTo(kneeX, ay);
      ctx.lineTo(ax, ay);
      ctx.stroke();

      ctx.fillStyle = 'rgba(4, 7, 13, 0.84)';
      ctx.fillRect(bx, by, boxW, boxH);
      ctx.strokeStyle = c.isFocused ? 'rgba(125, 249, 255, 0.9)' : 'rgba(56, 189, 248, 0.28)';
      ctx.strokeRect(bx + 0.5, by + 0.5, boxW - 1, boxH - 1);

      ctx.fillStyle = statusColor;
      ctx.fillRect(bx, by, 2, boxH);

      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.font = '600 9.5px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
      ctx.fillStyle = c.isFocused ? '#ffffff' : '#e2e8f0';
      ctx.fillText(c.name, bx + 6, by + 3);

      ctx.font = '500 8.5px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
      ctx.fillStyle = dim ? '#64748b' : '#7dd3fc';
      ctx.fillText(c.sub, bx + 6, by + 13);
    }
  }

  private startLoop(): void {
    const tick = (now: number) => {
      if (this.disposed) return;
      this.rafId = window.requestAnimationFrame(tick);

      if (document.hidden) {
        this.lastFrameMs = now;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameMs) / 1000));
      this.lastFrameMs = now;

      this.controls.update();
      this.stepSimulation(dt);
      this.renderer.render(this.scene, this.camera);
      this.renderLabels();
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  private pickNode(clientX: number, clientY: number): PlacedNode | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    const mainHits = this.raycaster.intersectObjects(this.mainHitMeshes, false);
    const satHits =
      this.satNodes.length > 0 ? this.raycaster.intersectObject(this.satFillMesh, false) : [];

    const firstMain = mainHits[0];
    const firstSat = satHits[0];
    if (firstMain && (!firstSat || firstMain.distance <= firstSat.distance)) {
      const id = firstMain.object.userData.nodeId as string | undefined;
      return id ? this.byId.get(id) ?? null : null;
    }
    if (firstSat && firstSat.instanceId !== undefined) {
      return this.satNodes[firstSat.instanceId] ?? null;
    }
    return null;
  }

  private onPointerDown = (e: PointerEvent) => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  private onPointerMove = (e: PointerEvent) => {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const hit = this.pickNode(e.clientX, e.clientY);
    this.renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
    const nextHoverId = hit ? hit.node.id : null;
    if (nextHoverId !== this.hoveredId) {
      this.hoveredId = nextHoverId;
      this.refreshColorsAndEdges();
    }
    this.callbacks.onHover(
      hit ? { node: hit.node, x: e.clientX - rect.left, y: e.clientY - rect.top } : null
    );
  };

  private onPointerUp = (e: PointerEvent) => {
    const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
    if (dist > 5) return;
    const hit = this.pickNode(e.clientX, e.clientY);
    const nextId = hit ? hit.node.id : null;
    this.setSelected(nextId);
    this.callbacks.onSelect(hit ? hit.node : null);
  };

  private onPointerLeave = () => {
    if (this.hoveredId !== null) {
      this.hoveredId = null;
      this.refreshColorsAndEdges();
    }
    this.callbacks.onHover(null);
  };

  dispose(): void {
    this.disposed = true;
    window.cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointermove', this.onPointerMove);
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('pointerup', this.onPointerUp);
    dom.removeEventListener('pointerleave', this.onPointerLeave);
    this.controls.dispose();
    this.geoLib.dispose();
    for (const rig of this.mainRigs.values()) {
      for (const m of rig.fillMeshes) (m.material as THREE.Material).dispose();
      for (const l of rig.wireLines) (l.material as THREE.Material).dispose();
      for (const led of rig.leds) (led.material as THREE.Material).dispose();
      if (rig.beam) {
        rig.beam.geometry.dispose();
        (rig.beam.material as THREE.Material).dispose();
      }
    }
    (this.satFillMesh.material as THREE.Material).dispose();
    (this.satWireMesh.material as THREE.Material).dispose();
    this.solidLines.geometry.dispose();
    (this.solidLines.material as THREE.Material).dispose();
    this.dashedLines.geometry.dispose();
    (this.dashedLines.material as THREE.Material).dispose();
    this.packetHeadMesh.geometry.dispose();
    (this.packetHeadMesh.material as THREE.Material).dispose();
    this.packetTrailMesh.geometry.dispose();
    (this.packetTrailMesh.material as THREE.Material).dispose();
    this.burstMesh.geometry.dispose();
    this.ringMesh.geometry.dispose();
    (this.ringMesh.material as THREE.Material).dispose();
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
