import * as THREE from 'three';
import type { TopologyNode } from '../topology.types';

export interface NodeRig {
  node: TopologyNode;
  group: THREE.Group;
  fillMeshes: THREE.Mesh[];
  wireLines: THREE.LineSegments[];
  leds: THREE.Mesh[];
  ring?: THREE.LineSegments | THREE.Mesh;
  beam?: THREE.Line;
  currentColor: THREE.Color;
  targetColor: THREE.Color;
  baseScale: number;
}

/**
 * Shared low-poly hardware BufferGeometries & EdgesGeometries.
 * Created once per WebGL scene and disposed together so 0 GPU buffers leak.
 */
export class HardwareGeometryLibrary {
  // Client (laptop/monitor)
  private clientScreenFill = new THREE.BoxGeometry(0.95, 0.62, 0.08);
  private clientScreenWire = new THREE.EdgesGeometry(this.clientScreenFill);
  private clientBaseFill = new THREE.BoxGeometry(0.98, 0.07, 0.64);
  private clientBaseWire = new THREE.EdgesGeometry(this.clientBaseFill);

  // Edge POP (hex prism + short antenna)
  private popHexFill = new THREE.CylinderGeometry(0.62, 0.62, 0.68, 6);
  private popHexWire = new THREE.EdgesGeometry(this.popHexFill, 15);
  private popMastFill = new THREE.CylinderGeometry(0.035, 0.045, 0.62, 6);
  private popMastWire = new THREE.EdgesGeometry(this.popMastFill);
  private popTipFill = new THREE.OctahedronGeometry(0.11, 0);
  private popTipWire = new THREE.EdgesGeometry(this.popTipFill);

  // Worker (processor slab + inner chip die + rotating ring)
  private workerSlabFill = new THREE.BoxGeometry(1.65, 0.22, 1.65);
  private workerSlabWire = new THREE.EdgesGeometry(this.workerSlabFill);
  private workerDieFill = new THREE.BoxGeometry(0.86, 0.16, 0.86);
  private workerDieWire = new THREE.EdgesGeometry(this.workerDieFill);
  private workerRingGeo = new THREE.RingGeometry(1.22, 1.29, 24);
  private workerRingWire = new THREE.EdgesGeometry(new THREE.CylinderGeometry(1.26, 1.26, 0.04, 24, 1, true));

  // API Server Blade + LED dot + Auth shield crest
  private bladeFill = new THREE.BoxGeometry(1.22, 0.54, 0.78);
  private bladeWire = new THREE.EdgesGeometry(this.bladeFill);
  private ledGeo = new THREE.BoxGeometry(0.09, 0.07, 0.04);
  private shieldFill: THREE.ExtrudeGeometry;
  private shieldWire: THREE.EdgesGeometry;

  // D1 Database (3 stacked flat cylinders)
  private d1DiscFill = new THREE.CylinderGeometry(0.78, 0.78, 0.21, 16);
  private d1DiscWire = new THREE.EdgesGeometry(this.d1DiscFill, 20);

  // External / Cloudflare API (floating hex holo panel)
  private extPanelFill = new THREE.CylinderGeometry(0.84, 0.84, 0.14, 6);
  private extPanelWire = new THREE.EdgesGeometry(this.extPanelFill, 15);

  // Route Satellites (instanced diamond octahedron)
  public readonly satelliteGeo = new THREE.OctahedronGeometry(1, 0);
  public readonly satelliteWireGeo = new THREE.OctahedronGeometry(1.03, 0);

  constructor() {
    const shieldShape = new THREE.Shape();
    shieldShape.moveTo(0, 0.3);
    shieldShape.lineTo(0.24, 0.18);
    shieldShape.lineTo(0.2, -0.1);
    shieldShape.lineTo(0, -0.28);
    shieldShape.lineTo(-0.2, -0.1);
    shieldShape.lineTo(-0.24, 0.18);
    shieldShape.closePath();
    this.shieldFill = new THREE.ExtrudeGeometry(shieldShape, { depth: 0.05, bevelEnabled: false });
    this.shieldFill.center();
    this.shieldWire = new THREE.EdgesGeometry(this.shieldFill);
  }

  buildMainNodeRig(
    node: TopologyNode,
    pos: THREE.Vector3,
    scale: number,
    floorY: number
  ): NodeRig {
    const group = new THREE.Group();
    group.position.copy(pos);
    group.scale.setScalar(scale);

    const fillMeshes: THREE.Mesh[] = [];
    const wireLines: THREE.LineSegments[] = [];
    const leds: THREE.Mesh[] = [];

    const fillMat = new THREE.MeshBasicMaterial({
      color: 0x06101c,
      transparent: true,
      opacity: 0.84,
      depthWrite: true,
    });
    const wireMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.92,
    });

    const addPart = (
      fillGeo: THREE.BufferGeometry,
      wireGeo: THREE.BufferGeometry,
      p: [number, number, number] = [0, 0, 0],
      rot: [number, number, number] = [0, 0, 0]
    ) => {
      const mesh = new THREE.Mesh(fillGeo, fillMat);
      mesh.position.set(p[0], p[1], p[2]);
      mesh.rotation.set(rot[0], rot[1], rot[2]);
      mesh.userData.nodeId = node.id;
      group.add(mesh);
      fillMeshes.push(mesh);

      const wire = new THREE.LineSegments(wireGeo, wireMat);
      wire.position.set(p[0], p[1], p[2]);
      wire.rotation.set(rot[0], rot[1], rot[2]);
      group.add(wire);
      wireLines.push(wire);
    };

    let ring: THREE.LineSegments | undefined;
    let beam: THREE.Line | undefined;

    switch (node.type) {
      case 'user': {
        addPart(this.clientScreenFill, this.clientScreenWire, [0, 0.26, -0.14], [-0.14, 0, 0]);
        addPart(this.clientBaseFill, this.clientBaseWire, [0, -0.06, 0.14], [0.06, 0, 0]);
        break;
      }
      case 'edge-pop': {
        addPart(this.popHexFill, this.popHexWire, [0, -0.08, 0]);
        addPart(this.popMastFill, this.popMastWire, [0, 0.56, 0]);
        addPart(this.popTipFill, this.popTipWire, [0, 0.92, 0]);
        break;
      }
      case 'worker': {
        addPart(this.workerSlabFill, this.workerSlabWire, [0, 0, 0]);
        addPart(this.workerDieFill, this.workerDieWire, [0, 0.19, 0]);
        const ringMat = new THREE.LineBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.7,
        });
        ring = new THREE.LineSegments(this.workerRingWire, ringMat);
        ring.rotation.x = 0.22;
        group.add(ring);
        wireLines.push(ring);
        // Inner ring highlight
        const innerRing = new THREE.Mesh(
          this.workerRingGeo,
          new THREE.MeshBasicMaterial({
            color: 0x38bdf8,
            transparent: true,
            opacity: 0.14,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        innerRing.rotation.x = Math.PI / 2 + 0.22;
        group.add(innerRing);
        fillMeshes.push(innerRing);
        break;
      }
      case 'd1': {
        addPart(this.d1DiscFill, this.d1DiscWire, [0, -0.34, 0]);
        addPart(this.d1DiscFill, this.d1DiscWire, [0, 0, 0]);
        addPart(this.d1DiscFill, this.d1DiscWire, [0, 0.34, 0]);
        break;
      }
      case 'external':
      case 'kv': {
        addPart(this.extPanelFill, this.extPanelWire, [0, 0.22, 0]);
        // Thin vertical holo beam dropping straight to the floor grid
        const localFloorY = (floorY - pos.y) / Math.max(0.25, scale);
        const beamGeo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(0, 0.12, 0),
          new THREE.Vector3(0, localFloorY, 0),
        ]);
        const beamMat = new THREE.LineBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.28,
        });
        beam = new THREE.Line(beamGeo, beamMat);
        group.add(beam);
        break;
      }
      case 'api':
      default: {
        addPart(this.bladeFill, this.bladeWire, [0, 0, 0]);
        // 3 tiny front-face LED dots
        for (let i = 0; i < 3; i += 1) {
          const ledMat = new THREE.MeshBasicMaterial({ color: 0x3ddc97 });
          const led = new THREE.Mesh(this.ledGeo, ledMat);
          led.position.set(-0.34 + i * 0.16, 0.12, 0.41);
          group.add(led);
          leds.push(led);
        }
        // Auth & Session gets a floating shield crest on top
        if (node.group === 'auth' || node.id === 'api:auth') {
          addPart(this.shieldFill, this.shieldWire, [0, 0.56, 0]);
        }
        break;
      }
    }

    return {
      node,
      group,
      fillMeshes,
      wireLines,
      leds,
      ring,
      beam,
      currentColor: new THREE.Color(0x38bdf8),
      targetColor: new THREE.Color(0x38bdf8),
      baseScale: scale,
    };
  }

  dispose(): void {
    const geos = [
      this.clientScreenFill,
      this.clientScreenWire,
      this.clientBaseFill,
      this.clientBaseWire,
      this.popHexFill,
      this.popHexWire,
      this.popMastFill,
      this.popMastWire,
      this.popTipFill,
      this.popTipWire,
      this.workerSlabFill,
      this.workerSlabWire,
      this.workerDieFill,
      this.workerDieWire,
      this.workerRingGeo,
      this.workerRingWire,
      this.bladeFill,
      this.bladeWire,
      this.ledGeo,
      this.shieldFill,
      this.shieldWire,
      this.d1DiscFill,
      this.d1DiscWire,
      this.extPanelFill,
      this.extPanelWire,
      this.satelliteGeo,
      this.satelliteWireGeo,
    ];
    for (const g of geos) g.dispose();
  }
}
