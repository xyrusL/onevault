import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import type { RefObject } from 'react';
import {
  computeElbowLeaderPath,
  placeAnchoredCard,
  type ScreenBox,
} from '../../utils/map-target-lock.utils';

export interface TargetLockFrameData {
  code: string;
  color: string;
  box: ScreenBox | null;
  anchor: { x: number; y: number } | null;
  hasTooltip: boolean;
}

export interface TargetLockOverlayHandle {
  setPrimaryTarget: (target: TargetLockFrameData | null) => void;
  setSecondaryTarget: (target: TargetLockFrameData | null) => void;
  triggerPinPulse: () => void;
  setInteracting: (interacting: boolean) => void;
  syncLayout: () => void;
}

interface MapTargetLockOverlayProps {
  tooltipRef: RefObject<HTMLDivElement | null>;
  stageSizeRef: RefObject<{ width: number; height: number }>;
  reducedMotion: boolean;
  lowQuality: boolean;
}

interface AnimatedSlot {
  active: TargetLockFrameData | null;
  lastVisible: TargetLockFrameData | null;
  phase: 'idle' | 'entering' | 'steady' | 'leaving';
  phaseStartMs: number;
  pulseStartMs: number;
}

interface SlotDomRefs {
  group: SVGGElement | null;
  cornersPath: SVGPathElement | null;
  ticksPath: SVGPathElement | null;
  leaderPath: SVGPathElement | null;
  tagBg: SVGRectElement | null;
  tagText: SVGTextElement | null;
}

const CORNER_LEN = 12;
const TICK_LEN = 4;
const ENTER_DURATION_MS = 150;
const LEAVE_DURATION_MS = 100;
const PULSE_DURATION_MS = 180;

function easeOutCubic(t: number): number {
  const inv = 1 - Math.max(0, Math.min(1, t));
  return 1 - inv * inv * inv;
}

function buildCornersPath(left: number, top: number, right: number, bottom: number): string {
  const c = Math.min(CORNER_LEN, (right - left) * 0.34, (bottom - top) * 0.34);
  return [
    `M ${left.toFixed(1)} ${(top + c).toFixed(1)} L ${left.toFixed(1)} ${top.toFixed(1)} L ${(left + c).toFixed(1)} ${top.toFixed(1)}`,
    `M ${(right - c).toFixed(1)} ${top.toFixed(1)} L ${right.toFixed(1)} ${top.toFixed(1)} L ${right.toFixed(1)} ${(top + c).toFixed(1)}`,
    `M ${left.toFixed(1)} ${(bottom - c).toFixed(1)} L ${left.toFixed(1)} ${bottom.toFixed(1)} L ${(left + c).toFixed(1)} ${bottom.toFixed(1)}`,
    `M ${(right - c).toFixed(1)} ${bottom.toFixed(1)} L ${right.toFixed(1)} ${bottom.toFixed(1)} L ${right.toFixed(1)} ${(bottom - c).toFixed(1)}`,
  ].join(' ');
}

function buildMidTicksPath(left: number, top: number, right: number, bottom: number): string {
  const mx = (left + right) * 0.5;
  const my = (top + bottom) * 0.5;
  const t = TICK_LEN;
  return [
    `M ${mx.toFixed(1)} ${(top - t * 0.5).toFixed(1)} L ${mx.toFixed(1)} ${(top + t * 0.5).toFixed(1)}`,
    `M ${mx.toFixed(1)} ${(bottom - t * 0.5).toFixed(1)} L ${mx.toFixed(1)} ${(bottom + t * 0.5).toFixed(1)}`,
    `M ${(left - t * 0.5).toFixed(1)} ${my.toFixed(1)} L ${(left + t * 0.5).toFixed(1)} ${my.toFixed(1)}`,
    `M ${(right - t * 0.5).toFixed(1)} ${my.toFixed(1)} L ${(right + t * 0.5).toFixed(1)} ${my.toFixed(1)}`,
  ].join(' ');
}

function createEmptySlot(): AnimatedSlot {
  return {
    active: null,
    lastVisible: null,
    phase: 'idle',
    phaseStartMs: 0,
    pulseStartMs: 0,
  };
}

export const MapTargetLockOverlay = forwardRef<TargetLockOverlayHandle, MapTargetLockOverlayProps>(
  ({ tooltipRef, stageSizeRef, reducedMotion, lowQuality }, ref) => {
    const svgRef = useRef<SVGSVGElement | null>(null);
    const primaryDomRef = useRef<SlotDomRefs>({
      group: null,
      cornersPath: null,
      ticksPath: null,
      leaderPath: null,
      tagBg: null,
      tagText: null,
    });
    const secondaryDomRef = useRef<SlotDomRefs>({
      group: null,
      cornersPath: null,
      ticksPath: null,
      leaderPath: null,
      tagBg: null,
      tagText: null,
    });

    const primarySlotRef = useRef<AnimatedSlot>(createEmptySlot());
    const secondarySlotRef = useRef<AnimatedSlot>(createEmptySlot());
    const interactingRef = useRef(false);
    const rafIdRef = useRef<number | null>(null);
    const staticModeRef = useRef(reducedMotion || lowQuality);

    useEffect(() => {
      staticModeRef.current = reducedMotion || lowQuality;
    }, [reducedMotion, lowQuality]);

    const applyTooltipPosition = (
      data: TargetLockFrameData | null,
      stageW: number,
      stageH: number
    ): ReturnType<typeof placeAnchoredCard> => {
      const tip = tooltipRef.current;
      if (!tip || !data || !data.hasTooltip || stageW <= 0 || stageH <= 0) {
        return null;
      }
      const rect = tip.getBoundingClientRect();
      const cardW = rect.width > 40 ? rect.width : 224;
      const cardH = rect.height > 20 ? rect.height : 124;
      const placed = placeAnchoredCard(
        data.box && data.box.visible ? data.box : null,
        data.anchor,
        stageW,
        stageH,
        cardW,
        cardH
      );
      if (placed) {
        tip.style.transform = `translate3d(${Math.round(placed.left)}px, ${Math.round(placed.top)}px, 0)`;
        tip.style.borderColor = `${data.color}5c`;
      }
      return placed;
    };

    const renderSlot = (
      slot: AnimatedSlot,
      dom: SlotDomRefs,
      now: number,
      baseOpacity: number,
      strokeWidth: number,
      stageW: number,
      stageH: number,
      controlsTooltip: boolean
    ): boolean => {
      const g = dom.group;
      if (!g) return false;

      if (interactingRef.current) {
        g.style.display = 'none';
        return slot.active !== null || slot.phase === 'leaving';
      }

      const staticMode = staticModeRef.current;
      let scale = 1;
      let opacity = 0;
      let keepRunning = false;

      if (slot.phase === 'entering') {
        if (staticMode) {
          slot.phase = 'steady';
          opacity = baseOpacity;
        } else {
          const p = Math.min(1, (now - slot.phaseStartMs) / ENTER_DURATION_MS);
          const eased = easeOutCubic(p);
          scale = 1.4 - 0.4 * eased;
          opacity = baseOpacity * (0.25 + 0.75 * eased);
          if (p >= 1) {
            slot.phase = 'steady';
            scale = 1;
            opacity = baseOpacity;
          } else {
            keepRunning = true;
          }
        }
      } else if (slot.phase === 'steady') {
        opacity = baseOpacity;
      } else if (slot.phase === 'leaving') {
        if (staticMode) {
          slot.phase = 'idle';
          slot.lastVisible = null;
          opacity = 0;
        } else {
          const p = Math.min(1, (now - slot.phaseStartMs) / LEAVE_DURATION_MS);
          const eased = easeOutCubic(p);
          opacity = baseOpacity * (1 - eased);
          if (p >= 1) {
            slot.phase = 'idle';
            slot.lastVisible = null;
            opacity = 0;
          } else {
            keepRunning = true;
          }
        }
      }

      if (slot.pulseStartMs > 0 && !staticMode && slot.phase !== 'leaving' && slot.phase !== 'idle') {
        const pp = (now - slot.pulseStartMs) / PULSE_DURATION_MS;
        if (pp < 1) {
          const bump = Math.sin(pp * Math.PI) * 0.16;
          scale += bump;
          keepRunning = true;
        } else {
          slot.pulseStartMs = 0;
        }
      }

      const data = slot.active ?? slot.lastVisible;
      if (!data || opacity <= 0.005 || stageW <= 0 || stageH <= 0) {
        g.style.display = 'none';
        return keepRunning;
      }

      const placedCard = controlsTooltip ? applyTooltipPosition(data, stageW, stageH) : null;

      if (!data.box || !data.box.visible) {
        g.style.display = 'none';
        return keepRunning || slot.active !== null;
      }

      g.style.display = 'inline';
      g.style.opacity = opacity.toFixed(3);

      const b = data.box;
      const cx = (b.left + b.right) * 0.5;
      const cy = (b.top + b.bottom) * 0.5;
      const halfW = b.width * 0.5 * scale;
      const halfH = b.height * 0.5 * scale;
      const l = cx - halfW;
      const r = cx + halfW;
      const t = cy - halfH;
      const bot = cy + halfH;

      if (dom.cornersPath) {
        dom.cornersPath.setAttribute('d', buildCornersPath(l, t, r, bot));
        dom.cornersPath.setAttribute('stroke', data.color);
        dom.cornersPath.setAttribute('stroke-width', String(strokeWidth));
      }

      if (dom.ticksPath) {
        dom.ticksPath.setAttribute('d', buildMidTicksPath(l, t, r, bot));
        dom.ticksPath.setAttribute('stroke', data.color);
      }

      if (dom.tagBg && dom.tagText) {
        const tagW = Math.max(22, data.code.length * 7 + 8);
        const tagX = l;
        const tagY = Math.max(2, t - 15);
        dom.tagBg.setAttribute('x', tagX.toFixed(1));
        dom.tagBg.setAttribute('y', tagY.toFixed(1));
        dom.tagBg.setAttribute('width', tagW.toFixed(1));
        dom.tagBg.setAttribute('stroke', data.color);
        dom.tagText.setAttribute('x', (tagX + tagW * 0.5).toFixed(1));
        dom.tagText.setAttribute('y', (tagY + 9.5).toFixed(1));
        dom.tagText.setAttribute('fill', data.color);
        if (dom.tagText.textContent !== data.code) {
          dom.tagText.textContent = data.code;
        }
      }

      if (dom.leaderPath) {
        if (placedCard && scale <= 1.06) {
          dom.leaderPath.style.display = 'inline';
          dom.leaderPath.setAttribute('d', computeElbowLeaderPath(b, placedCard));
          dom.leaderPath.setAttribute('stroke', data.color);
        } else {
          dom.leaderPath.style.display = 'none';
        }
      }

      return keepRunning || slot.active !== null;
    };

    const scheduleFrame = () => {
      if (rafIdRef.current !== null) return;
      const tick = (now: number) => {
        rafIdRef.current = null;
        const { width, height } = stageSizeRef.current;

        const hasSecondaryTooltip =
          secondarySlotRef.current.active !== null && secondarySlotRef.current.active.hasTooltip;

        const needPrimary = renderSlot(
          primarySlotRef.current,
          primaryDomRef.current,
          now,
          0.95,
          1.5,
          width,
          height,
          !hasSecondaryTooltip
        );

        const needSecondary = renderSlot(
          secondarySlotRef.current,
          secondaryDomRef.current,
          now,
          0.62,
          1.25,
          width,
          height,
          hasSecondaryTooltip
        );

        if (needPrimary || needSecondary) {
          rafIdRef.current = requestAnimationFrame(tick);
        }
      };

      rafIdRef.current = requestAnimationFrame(tick);
    };

    const updateSlot = (slot: AnimatedSlot, target: TargetLockFrameData | null) => {
      const now = performance.now();
      if (!target) {
        if (slot.active !== null && slot.phase !== 'leaving' && slot.phase !== 'idle') {
          slot.lastVisible = slot.active;
          slot.active = null;
          slot.phase = 'leaving';
          slot.phaseStartMs = now;
        } else if (slot.phase === 'idle') {
          slot.active = null;
        }
      } else {
        const prevCode = slot.active?.code ?? null;
        slot.active = target;
        slot.lastVisible = target;
        if (prevCode !== target.code || slot.phase === 'idle' || slot.phase === 'leaving') {
          slot.phase = 'entering';
          slot.phaseStartMs = now;
        }
      }
      scheduleFrame();
    };

    useImperativeHandle(ref, () => ({
      setPrimaryTarget(target) {
        updateSlot(primarySlotRef.current, target);
      },
      setSecondaryTarget(target) {
        updateSlot(secondarySlotRef.current, target);
      },
      triggerPinPulse() {
        primarySlotRef.current.pulseStartMs = performance.now();
        scheduleFrame();
      },
      setInteracting(interacting) {
        interactingRef.current = interacting;
        scheduleFrame();
      },
      syncLayout() {
        scheduleFrame();
      },
    }));

    useEffect(() => {
      return () => {
        if (rafIdRef.current !== null) {
          cancelAnimationFrame(rafIdRef.current);
          rafIdRef.current = null;
        }
      };
    }, []);

    return (
      <svg
        ref={svgRef}
        className="pointer-events-none absolute inset-0 z-25 h-full w-full overflow-visible"
        aria-hidden="true"
      >
        <g
          ref={(el) => {
            primaryDomRef.current.group = el;
          }}
          style={{ display: 'none' }}
        >
          <path
            ref={(el) => {
              primaryDomRef.current.leaderPath = el;
            }}
            fill="none"
            strokeWidth={1}
            strokeOpacity={0.68}
            strokeLinecap="square"
            strokeLinejoin="miter"
          />
          <path
            ref={(el) => {
              primaryDomRef.current.cornersPath = el;
            }}
            fill="none"
            strokeWidth={1.5}
            strokeLinecap="square"
            strokeLinejoin="miter"
          />
          <path
            ref={(el) => {
              primaryDomRef.current.ticksPath = el;
            }}
            fill="none"
            strokeWidth={1}
            strokeOpacity={0.65}
            strokeLinecap="square"
          />
          <rect
            ref={(el) => {
              primaryDomRef.current.tagBg = el;
            }}
            height={13}
            rx={2}
            fill="#060908"
            fillOpacity={0.92}
            strokeWidth={1}
            strokeOpacity={0.75}
          />
          <text
            ref={(el) => {
              primaryDomRef.current.tagText = el;
            }}
            textAnchor="middle"
            fontSize={9}
            fontFamily="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
            fontWeight={600}
            letterSpacing="0.08em"
          />
        </g>

        <g
          ref={(el) => {
            secondaryDomRef.current.group = el;
          }}
          style={{ display: 'none' }}
        >
          <path
            ref={(el) => {
              secondaryDomRef.current.leaderPath = el;
            }}
            fill="none"
            strokeWidth={1}
            strokeOpacity={0.5}
            strokeDasharray="3 3"
            strokeLinecap="square"
          />
          <path
            ref={(el) => {
              secondaryDomRef.current.cornersPath = el;
            }}
            fill="none"
            strokeWidth={1.25}
            strokeLinecap="square"
            strokeLinejoin="miter"
          />
          <path
            ref={(el) => {
              secondaryDomRef.current.ticksPath = el;
            }}
            fill="none"
            strokeWidth={1}
            strokeOpacity={0.45}
            strokeLinecap="square"
          />
          <rect
            ref={(el) => {
              secondaryDomRef.current.tagBg = el;
            }}
            height={13}
            rx={2}
            fill="#060908"
            fillOpacity={0.9}
            strokeWidth={1}
            strokeOpacity={0.6}
          />
          <text
            ref={(el) => {
              secondaryDomRef.current.tagText = el;
            }}
            textAnchor="middle"
            fontSize={9}
            fontFamily="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
            fontWeight={600}
            letterSpacing="0.08em"
          />
        </g>
      </svg>
    );
  }
);

MapTargetLockOverlay.displayName = 'MapTargetLockOverlay';
