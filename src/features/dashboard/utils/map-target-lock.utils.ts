import type { Position } from 'geojson';
import { MAP_FLOW_VISUALS } from './map-hud.utils';
import type { CountryGeoFeature } from './world-atlas-features.utils';
import { isLngLatInsideBbox } from './world-atlas-features.utils';
import type { MapFlowCategory, MapGeoCountryStats } from '../types/dashboard.types';

export interface PolygonPartCache {
  partIndex: number;
  ring: [number, number][];
  holes: [number, number][][];
  simplified: [number, number][];
  bbox: [[number, number], [number, number]];
  areaScore: number;
}

export interface ScreenBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
  visible: boolean;
}

export interface CardRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export const TARGET_LOCK_IDLE_COLOR = '#22d3ee';
const MAX_SIMPLIFIED_POINTS = 64;
const DEFAULT_BOX_PADDING = 8;
const MIN_BOX_SIZE = 28;
const MAX_BOX_RATIO = 0.72;
const LAT_CLAMP_LIMIT = 82;

const partCacheMap = new WeakMap<CountryGeoFeature, PolygonPartCache[]>();

function toLngLatRing(coords: Position[]): [number, number][] {
  const out: [number, number][] = new Array(coords.length);
  for (let i = 0; i < coords.length; i++) {
    out[i] = [coords[i][0], coords[i][1]];
  }
  return out;
}

function downsampleRing(ring: [number, number][], maxPoints: number): [number, number][] {
  const len = ring.length;
  if (len <= maxPoints) return ring.slice();

  const result: [number, number][] = [];
  const step = (len - 1) / (maxPoints - 1);
  for (let i = 0; i < maxPoints - 1; i++) {
    result.push(ring[Math.round(i * step)]);
  }
  result.push(ring[len - 1]);
  return result;
}

function computeRingBboxAndArea(ring: [number, number][]): {
  bbox: [[number, number], [number, number]];
  areaScore: number;
} {
  let minLng = Infinity;
  let maxLng = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  let area2 = 0;

  for (let i = 0; i < ring.length; i++) {
    const [lng, lat] = ring[i];
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
    if (i + 1 < ring.length) {
      const [nlng, nlat] = ring[i + 1];
      area2 += lng * nlat - nlng * lat;
    }
  }

  return {
    bbox: [
      [minLng, minLat],
      [maxLng, maxLat],
    ],
    areaScore: Math.abs(area2) * 0.5,
  };
}

function buildPolygonParts(feature: CountryGeoFeature): PolygonPartCache[] {
  const geom = feature.geometry;
  if (!geom) return [];

  const rawPolygons: Position[][][] =
    geom.type === 'Polygon'
      ? [geom.coordinates]
      : geom.type === 'MultiPolygon'
        ? geom.coordinates
        : [];

  const parts: PolygonPartCache[] = [];
  for (let p = 0; p < rawPolygons.length; p++) {
    const poly = rawPolygons[p];
    if (!poly.length || poly[0].length < 3) continue;
    const outer = toLngLatRing(poly[0]);
    const holes = poly.slice(1).map(toLngLatRing);
    const { bbox, areaScore } = computeRingBboxAndArea(outer);
    parts.push({
      partIndex: p,
      ring: outer,
      holes,
      simplified: downsampleRing(outer, MAX_SIMPLIFIED_POINTS),
      bbox,
      areaScore,
    });
  }
  return parts;
}

export function getFeaturePolygonParts(feature: CountryGeoFeature): PolygonPartCache[] {
  let cached = partCacheMap.get(feature);
  if (!cached) {
    cached = buildPolygonParts(feature);
    partCacheMap.set(feature, cached);
  }
  return cached;
}

export function getLargestPolygonPart(feature: CountryGeoFeature): PolygonPartCache | null {
  const parts = getFeaturePolygonParts(feature);
  if (!parts.length) return null;
  let best = parts[0];
  for (let i = 1; i < parts.length; i++) {
    if (parts[i].areaScore > best.areaScore) {
      best = parts[i];
    }
  }
  return best;
}

function normalizeLngNear(lng: number, refLng: number): number {
  let d = lng - refLng;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return refLng + d;
}

function pointInRing(lng: number, lat: number, ring: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = normalizeLngNear(ring[i][0], lng);
    const yi = ring[i][1];
    const xj = normalizeLngNear(ring[j][0], lng);
    const yj = ring[j][1];

    const intersect =
      yi > lat !== yj > lat &&
      lng < ((xj - xi) * (lat - yi)) / (yj - yi || 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInPart(lng: number, lat: number, part: PolygonPartCache): boolean {
  if (!isLngLatInsideBbox(lng, lat, part.bbox)) return false;
  if (!pointInRing(lng, lat, part.ring)) return false;
  for (let h = 0; h < part.holes.length; h++) {
    if (pointInRing(lng, lat, part.holes[h])) return false;
  }
  return true;
}

export function pickPolygonPartAt(
  features: CountryGeoFeature[],
  lng: number,
  lat: number
): { feature: CountryGeoFeature; part: PolygonPartCache } | null {
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;
  const normLng = ((((lng + 180) % 360) + 360) % 360) - 180;

  for (let i = 0; i < features.length; i++) {
    const feat = features[i];
    if (!isLngLatInsideBbox(normLng, lat, feat.geoBbox)) continue;
    const parts = getFeaturePolygonParts(feat);
    for (let p = 0; p < parts.length; p++) {
      if (pointInPart(normLng, lat, parts[p])) {
        return { feature: feat, part: parts[p] };
      }
    }
  }
  return null;
}

/**
 * Picks accent color for target-lock brackets:
 * - Dim cyan when country has no recorded traffic.
 * - Otherwise dominant category color from MAP_FLOW_VISUALS (blocked red wins ties).
 */
export function getDominantFlowColor(stats: MapGeoCountryStats | null | undefined): string {
  if (!stats || stats.requests <= 0) return TARGET_LOCK_IDLE_COLOR;

  const counts: Array<{ cat: MapFlowCategory; value: number }> = [
    { cat: 'blocked', value: stats.blocked },
    { cat: 'challenged', value: stats.challenged },
    { cat: 'suspicious', value: stats.suspicious + stats.rateLimited },
    { cat: 'api', value: stats.apiCalls },
    { cat: 'access', value: stats.accessRequests },
  ];

  let bestCat: MapFlowCategory = 'access';
  let bestVal = -1;
  for (let i = 0; i < counts.length; i++) {
    // Strict `>` gives priority to earlier entries on exact tie (`blocked` first).
    if (counts[i].value > bestVal) {
      bestVal = counts[i].value;
      bestCat = counts[i].cat;
    }
  }

  if (bestVal <= 0) return TARGET_LOCK_IDLE_COLOR;
  return MAP_FLOW_VISUALS[bestCat].color;
}

export interface ComputeScreenBoxOptions {
  padding?: number;
  minVisiblePoints?: number;
  totalPoints?: number;
}

/**
 * Computes a clamped on-screen bounding box from already-projected visible points.
 * Handles antimeridian jumps on 2D projections by isolating the largest coherent cluster
 * and caps box dimensions so giant/polar countries stay crisp and readable.
 */
export function computeScreenBox(
  projectedPoints: Array<[number, number]>,
  stageWidth: number,
  stageHeight: number,
  opts: ComputeScreenBoxOptions = {}
): ScreenBox | null {
  const padding = opts.padding ?? DEFAULT_BOX_PADDING;
  const totalPoints = opts.totalPoints ?? projectedPoints.length;
  const minRequired = opts.minVisiblePoints ?? Math.max(3, Math.floor(totalPoints * 0.14));

  if (projectedPoints.length < 2 || projectedPoints.length < minRequired) {
    return null;
  }

  // Split points if horizontal jump exceeds half the stage width (antimeridian wrap)
  const clusters: Array<Array<[number, number]>> = [[]];
  const jumpThreshold = Math.max(160, stageWidth * 0.42);
  clusters[0].push(projectedPoints[0]);
  for (let i = 1; i < projectedPoints.length; i++) {
    const prev = projectedPoints[i - 1];
    const curr = projectedPoints[i];
    if (Math.abs(curr[0] - prev[0]) > jumpThreshold) {
      clusters.push([curr]);
    } else {
      clusters[clusters.length - 1].push(curr);
    }
  }

  let activePoints = clusters[0];
  if (clusters.length > 1) {
    for (let i = 1; i < clusters.length; i++) {
      if (clusters[i].length > activePoints.length) {
        activePoints = clusters[i];
      }
    }
  }

  if (activePoints.length < 2) return null;

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (let i = 0; i < activePoints.length; i++) {
    const [x, y] = activePoints[i];
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }

  if (!Number.isFinite(minX) || !Number.isFinite(minY)) return null;

  const rawW = maxX - minX;
  const rawH = maxY - minY;
  // Require a meaningful projected footprint when a country is barely on the limb
  if (rawW + rawH < 4 && projectedPoints.length < totalPoints * 0.4) {
    return null;
  }

  let left = minX - padding;
  let right = maxX + padding;
  let top = minY - padding;
  let bottom = maxY + padding;

  const cx = (left + right) * 0.5;
  const cy = (top + bottom) * 0.5;

  let width = right - left;
  let height = bottom - top;

  if (width < MIN_BOX_SIZE) {
    width = MIN_BOX_SIZE;
    left = cx - width * 0.5;
    right = cx + width * 0.5;
  }
  if (height < MIN_BOX_SIZE) {
    height = MIN_BOX_SIZE;
    top = cy - height * 0.5;
    bottom = cy + height * 0.5;
  }

  const maxW = Math.max(120, stageWidth * MAX_BOX_RATIO);
  const maxH = Math.max(100, stageHeight * MAX_BOX_RATIO);
  if (width > maxW) {
    width = maxW;
    left = cx - width * 0.5;
    right = cx + width * 0.5;
  }
  if (height > maxH) {
    height = maxH;
    top = cy - height * 0.5;
    bottom = cy + height * 0.5;
  }

  const margin = 8;
  left = Math.max(margin, Math.min(stageWidth - margin - MIN_BOX_SIZE, left));
  right = Math.min(stageWidth - margin, Math.max(left + MIN_BOX_SIZE, right));
  top = Math.max(margin, Math.min(stageHeight - margin - MIN_BOX_SIZE, top));
  bottom = Math.min(stageHeight - margin, Math.max(top + MIN_BOX_SIZE, bottom));

  width = right - left;
  height = bottom - top;

  if (right <= 0 || left >= stageWidth || bottom <= 0 || top >= stageHeight) {
    return null;
  }

  return { left, top, right, bottom, width, height, visible: true };
}

/**
 * Clamps extreme polar latitudes (e.g., Antarctica) before projecting to prevent giant full-width boxes.
 */
export function clampProjectedLat(lat: number): number {
  return Math.max(-LAT_CLAMP_LIMIT, Math.min(LAT_CLAMP_LIMIT, lat));
}

/**
 * Anchors the info card beside the country's target box with a clean horizontal/vertical offset
 * (never floating over the box), flipping left/up near viewport borders.
 */
export function placeAnchoredCard(
  box: ScreenBox | null,
  fallbackAnchor: { x: number; y: number } | null,
  stageWidth: number,
  stageHeight: number,
  cardWidth = 224,
  cardHeight = 132
): CardRect | null {
  const safePad = 14;
  if (!box) {
    if (!fallbackAnchor) return null;
    const x = Math.max(safePad, Math.min(stageWidth - cardWidth - safePad, fallbackAnchor.x + 20));
    const y = Math.max(safePad, Math.min(stageHeight - cardHeight - safePad, fallbackAnchor.y - cardHeight * 0.5));
    return { left: x, top: y, width: cardWidth, height: cardHeight };
  }

  const gap = 24;
  const preferRight = box.right + gap + cardWidth <= stageWidth - safePad;
  const left = preferRight
    ? box.right + gap
    : Math.max(safePad, box.left - gap - cardWidth);

  const centeredTop = box.top + box.height * 0.5 - cardHeight * 0.5;
  const top = Math.max(safePad, Math.min(stageHeight - cardHeight - safePad, centeredTop));

  return { left, top, width: cardWidth, height: cardHeight };
}

/**
 * Computes a clean elbow leader line (diagonal from nearest box corner -> horizontal stub to card edge).
 */
export function computeElbowLeaderPath(box: ScreenBox, card: CardRect): string {
  const cardCenterX = card.left + card.width * 0.5;
  const cardCenterY = card.top + card.height * 0.5;
  const cardOnRight = cardCenterX >= box.left + box.width * 0.5;

  const startX = cardOnRight ? box.right : box.left;
  const startY =
    cardCenterY < box.top + box.height * 0.35
      ? box.top
      : cardCenterY > box.top + box.height * 0.65
        ? box.bottom
        : box.top + box.height * 0.5;

  const endX = cardOnRight ? card.left : card.left + card.width;
  const endY = card.top + Math.min(28, card.height * 0.32);

  const elbowOffset = cardOnRight ? -14 : 14;
  const elbowX = endX + elbowOffset;

  // Ensure diagonal segment goes toward the card side cleanly
  const validElbowX = cardOnRight
    ? Math.max(startX + 4, elbowX)
    : Math.min(startX - 4, elbowX);

  return `M ${startX.toFixed(1)} ${startY.toFixed(1)} L ${validElbowX.toFixed(1)} ${endY.toFixed(1)} L ${endX.toFixed(1)} ${endY.toFixed(1)}`;
}
