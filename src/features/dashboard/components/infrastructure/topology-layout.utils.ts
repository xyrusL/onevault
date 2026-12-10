import * as THREE from 'three';
import type { TopologyEdge, TopologyNode } from './topology.types';

export interface PlacedNode {
  node: TopologyNode;
  pos: THREE.Vector3;
  radius: number;
  priority: number;
}

function nodeRadius(node: TopologyNode): number {
  if (node.type === 'worker') return 0.72;
  if (node.type === 'd1' || node.type === 'external' || node.type === 'kv') return 0.56;
  if (node.role === 'route') {
    return 0.17 + Math.min(0.14, Math.log10(node.totals.requests + 1) * 0.045);
  }
  if (node.type === 'api') {
    return 0.44 + Math.min(0.24, Math.log10(node.totals.requests + 1) * 0.08);
  }
  if (node.type === 'edge-pop') {
    return 0.42 + Math.min(0.22, Math.log10(node.totals.requests + 1) * 0.075);
  }
  return 0.3 + Math.min(0.18, Math.log10(node.totals.requests + 1) * 0.06);
}

function nodePriority(node: TopologyNode): number {
  if (node.type === 'worker' || node.type === 'd1' || node.type === 'external') return 4;
  if (node.type === 'api' && node.role !== 'route') return 3;
  if (node.type === 'edge-pop') return 2;
  if (node.type === 'user') return 1;
  return 0; // route satellite
}

/**
 * Computes spacious, 3D-layered coordinates for all real D1 nodes so:
 * - Users -> Edge POPs -> Worker -> API groups (+ route satellites) -> D1 / External flow clearly
 * - API groups and storage/external nodes have generous Y and Z separation (no label collisions)
 * - Route satellites orbit around their parent API group in a tight 3D ring
 * - Up to 500 nodes stay clean and readable
 */
export function buildTopologyLayout(
  rawNodes: TopologyNode[],
  rawEdges: TopologyEdge[]
): { placed: PlacedNode[]; byId: Map<string, PlacedNode>; adjacency: Map<string, Set<string>> } {
  const nodes = rawNodes.slice(0, 500);
  const byId = new Map<string, PlacedNode>();
  const placed: PlacedNode[] = [];

  const users = nodes.filter((n) => n.type === 'user');
  const pops = nodes.filter((n) => n.type === 'edge-pop');
  const groups = nodes.filter((n) => n.type === 'api' && n.role !== 'route');
  const routes = nodes.filter((n) => n.type === 'api' && n.role === 'route');
  const storages = nodes.filter(
    (n) => n.type === 'd1' || n.type === 'kv' || n.type === 'external'
  );

  // 1. Users (leftmost layer, gentle arc in Y/Z)
  users.forEach((n, idx) => {
    const count = users.length;
    const t = count <= 1 ? 0 : (idx / (count - 1)) * 2 - 1;
    const y = t * Math.min(5.8, Math.max(1.8, count * 0.65));
    const z = Math.sin(idx * 1.15) * 2.2;
    const item: PlacedNode = {
      node: n,
      pos: new THREE.Vector3(-13.5, y, z),
      radius: nodeRadius(n),
      priority: nodePriority(n),
    };
    placed.push(item);
    byId.set(n.id, item);
  });

  // 2. Edge POPs
  pops.forEach((n, idx) => {
    const count = pops.length;
    const t = count <= 1 ? 0 : (idx / (count - 1)) * 2 - 1;
    const y = t * Math.min(4.6, Math.max(1.6, count * 1.2));
    const z = count <= 1 ? 0.6 : Math.cos(idx * 1.3) * 1.9;
    const item: PlacedNode = {
      node: n,
      pos: new THREE.Vector3(-7.6, y, z),
      radius: nodeRadius(n),
      priority: nodePriority(n),
    };
    placed.push(item);
    byId.set(n.id, item);
  });

  // 3. Worker core
  for (const n of nodes) {
    if (n.type !== 'worker') continue;
    const item: PlacedNode = {
      node: n,
      pos: new THREE.Vector3(-1.4, 0, 0),
      radius: nodeRadius(n),
      priority: nodePriority(n),
    };
    placed.push(item);
    byId.set(n.id, item);
  }

  // 4. API groups (spacious 3D vertical helix so group labels never collide)
  const groupSpacingY = groups.length > 6 ? 2.15 : 2.55;
  groups.forEach((n, idx) => {
    const y = (idx - (groups.length - 1) / 2) * groupSpacingY;
    const z = (idx % 2 === 0 ? 1 : -1) * 1.65 + Math.sin(idx * 0.9) * 0.6;
    const x = 5.4 + Math.cos(idx * 0.8) * 0.7;
    const item: PlacedNode = {
      node: n,
      pos: new THREE.Vector3(x, y, z),
      radius: nodeRadius(n),
      priority: nodePriority(n),
    };
    placed.push(item);
    byId.set(n.id, item);
  });

  // 5. Route satellites orbiting each API group
  const routesByParent = new Map<string, TopologyNode[]>();
  for (const r of routes) {
    const pid = r.parentId ?? '';
    const list = routesByParent.get(pid) ?? [];
    list.push(r);
    routesByParent.set(pid, list);
  }
  for (const [pid, list] of routesByParent) {
    const parent = byId.get(pid);
    const center = parent?.pos ?? new THREE.Vector3(5.4, 0, 0);
    const orbit = 1.55 + Math.min(0.85, list.length * 0.08);
    list.forEach((n, idx) => {
      const theta = (idx / Math.max(1, list.length)) * Math.PI * 2;
      const rx = center.x + Math.cos(theta) * orbit * 0.55;
      const ry = center.y + Math.sin(theta) * orbit * 0.82;
      const rz = center.z + Math.cos(theta * 2) * 0.72;
      const item: PlacedNode = {
        node: n,
        pos: new THREE.Vector3(rx, ry, rz),
        radius: nodeRadius(n),
        priority: nodePriority(n),
      };
      placed.push(item);
      byId.set(n.id, item);
    });
  }

  // 6. D1 / KV / External (wide Y and Z separation on the right)
  storages.forEach((n, idx) => {
    const count = storages.length;
    const y = count <= 1 ? 0 : (idx === 0 ? 3.2 : -3.2 - (idx - 1) * 2.4);
    const z = idx % 2 === 0 ? 1.8 : -1.8;
    const item: PlacedNode = {
      node: n,
      pos: new THREE.Vector3(13.2, y, z),
      radius: nodeRadius(n),
      priority: nodePriority(n),
    };
    placed.push(item);
    byId.set(n.id, item);
  });

  const adjacency = new Map<string, Set<string>>();
  for (const edge of rawEdges) {
    if (!byId.has(edge.source) || !byId.has(edge.target)) continue;
    if (!adjacency.has(edge.source)) adjacency.set(edge.source, new Set());
    if (!adjacency.has(edge.target)) adjacency.set(edge.target, new Set());
    adjacency.get(edge.source)!.add(edge.target);
    adjacency.get(edge.target)!.add(edge.source);
  }

  return { placed, byId, adjacency };
}
