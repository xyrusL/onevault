export type MapQualityPreference = 'auto' | 'high' | 'medium' | 'low';
export type MapQualityLevel = 'high' | 'medium' | 'low';

export interface MapQualityConfig {
  level: MapQualityLevel;
  maxPixelRatio: number;
  maxArcs: number;
  maxPackets: number;
  maxLabels: number;
  arcCurveResolution: number;
  arcCircularResolution: number;
  useTubeArcs: boolean;
  showHalo: boolean;
  showRadarSweep: boolean;
  spinEasing: boolean;
}

const QUALITY_STORAGE_KEY = 'onevault.map.quality.v1';

export function readStoredQualityPreference(): MapQualityPreference {
  try {
    const raw = localStorage.getItem(QUALITY_STORAGE_KEY);
    if (raw === 'auto' || raw === 'high' || raw === 'medium' || raw === 'low') {
      return raw;
    }
  } catch {
    // Ignore storage errors
  }
  return 'auto';
}

export function writeStoredQualityPreference(pref: MapQualityPreference): void {
  try {
    localStorage.setItem(QUALITY_STORAGE_KEY, pref);
  } catch {
    // Ignore storage errors
  }
}

export function isLowPowerOrLargeDisplay(): boolean {
  if (typeof window === 'undefined') return false;
  const largeScreen = window.innerWidth >= 1600 || window.innerHeight >= 1000;
  const lowCores =
    typeof navigator !== 'undefined' &&
    typeof navigator.hardwareConcurrency === 'number' &&
    navigator.hardwareConcurrency <= 4;
  return largeScreen || lowCores;
}

export function getQualityConfig(level: MapQualityLevel): MapQualityConfig {
  const highDpr = isLowPowerOrLargeDisplay() ? 1.5 : 2;
  if (level === 'low') {
    return {
      level: 'low',
      maxPixelRatio: 1,
      maxArcs: 36,
      maxPackets: 72,
      maxLabels: 8,
      arcCurveResolution: 12,
      arcCircularResolution: 0,
      useTubeArcs: false,
      showHalo: false,
      showRadarSweep: false,
      spinEasing: false,
    };
  }
  if (level === 'medium') {
    return {
      level: 'medium',
      maxPixelRatio: 1.25,
      maxArcs: 55,
      maxPackets: 150,
      maxLabels: 12,
      arcCurveResolution: 18,
      arcCircularResolution: 4,
      useTubeArcs: true,
      showHalo: true,
      showRadarSweep: true,
      spinEasing: true,
    };
  }
  return {
    level: 'high',
    maxPixelRatio: highDpr,
    maxArcs: 85,
    maxPackets: 300,
    maxLabels: 15,
    arcCurveResolution: 28,
    arcCircularResolution: 6,
    useTubeArcs: true,
    showHalo: true,
    showRadarSweep: true,
    spinEasing: true,
  };
}

/**
 * Rolling 2s frame-time monitor for adaptive quality stepping:
 * - > 24ms avg (over ~2s) -> step down (high -> medium -> low)
 * - < 12ms avg continuously for 10s -> step up (low -> medium -> high)
 * - > 50ms avg at low -> switch to static snapshot mode
 */
export class FrameQualityMonitor {
  private samples: Array<{ ts: number; dt: number }> = [];
  private fastSinceMs: number | null = null;
  private lastStepMs = 0;

  reset(): void {
    this.samples.length = 0;
    this.fastSinceMs = null;
    this.lastStepMs = performance.now();
  }

  record(
    nowMs: number,
    dtMs: number,
    currentLevel: MapQualityLevel,
    autoEnabled: boolean
  ): { nextLevel: MapQualityLevel; triggerStaticFallback: boolean } {
    if (!autoEnabled || dtMs <= 0 || dtMs > 500) {
      return { nextLevel: currentLevel, triggerStaticFallback: false };
    }

    this.samples.push({ ts: nowMs, dt: dtMs });
    const cutoff = nowMs - 2000;
    while (this.samples.length > 0 && this.samples[0].ts < cutoff) {
      this.samples.shift();
    }

    if (this.samples.length < 20 || nowMs - this.lastStepMs < 2200) {
      return { nextLevel: currentLevel, triggerStaticFallback: false };
    }

    let sum = 0;
    for (let i = 0; i < this.samples.length; i++) sum += this.samples[i].dt;
    const avg = sum / this.samples.length;

    if (avg > 50 && currentLevel === 'low') {
      this.lastStepMs = nowMs;
      this.fastSinceMs = null;
      return { nextLevel: 'low', triggerStaticFallback: true };
    }

    if (avg > 24) {
      this.fastSinceMs = null;
      if (currentLevel === 'high') {
        this.lastStepMs = nowMs;
        return { nextLevel: 'medium', triggerStaticFallback: false };
      }
      if (currentLevel === 'medium') {
        this.lastStepMs = nowMs;
        return { nextLevel: 'low', triggerStaticFallback: false };
      }
      return { nextLevel: currentLevel, triggerStaticFallback: false };
    }

    if (avg < 12) {
      if (this.fastSinceMs === null) {
        this.fastSinceMs = nowMs;
      } else if (nowMs - this.fastSinceMs >= 10_000) {
        this.fastSinceMs = null;
        this.lastStepMs = nowMs;
        if (currentLevel === 'low') {
          return { nextLevel: 'medium', triggerStaticFallback: false };
        }
        if (currentLevel === 'medium') {
          return { nextLevel: 'high', triggerStaticFallback: false };
        }
      }
    } else {
      this.fastSinceMs = null;
    }

    return { nextLevel: currentLevel, triggerStaticFallback: false };
  }
}
