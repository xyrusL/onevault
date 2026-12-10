import React, { useEffect, useRef, useState } from 'react';
import { SlidersHorizontal } from '@phosphor-icons/react';
import {
  DEFAULT_THRESHOLDS,
  HEALTH_STATES,
  type LatencyThresholds,
} from './api-health-status.utils';

interface ThresholdsPopoverProps {
  thresholds: LatencyThresholds;
  onChange: (next: LatencyThresholds) => void;
  onReset: () => void;
}

export const ThresholdsPopover: React.FC<ThresholdsPopoverProps> = ({
  thresholds,
  onChange,
  onReset,
}) => {
  const [open, setOpen] = useState(false);
  const [fastVal, setFastVal] = useState(String(thresholds.fastMaxMs));
  const [normalVal, setNormalVal] = useState(String(thresholds.normalMaxMs));
  const [slowVal, setSlowVal] = useState(String(thresholds.slowMaxMs));
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setFastVal(String(thresholds.fastMaxMs));
    setNormalVal(String(thresholds.normalMaxMs));
    setSlowVal(String(thresholds.slowMaxMs));
  }, [thresholds]);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, [open]);

  const tryApply = (f: string, n: string, s: string) => {
    const fastMaxMs = Number(f);
    const normalMaxMs = Number(n);
    const slowMaxMs = Number(s);
    if (
      Number.isFinite(fastMaxMs) &&
      Number.isFinite(normalMaxMs) &&
      Number.isFinite(slowMaxMs) &&
      fastMaxMs >= 10 &&
      normalMaxMs > fastMaxMs &&
      slowMaxMs > normalMaxMs
    ) {
      onChange({
        fastMaxMs: Math.round(fastMaxMs),
        normalMaxMs: Math.round(normalMaxMs),
        slowMaxMs: Math.round(slowMaxMs),
      });
    }
  };

  const invalid =
    !(Number(fastVal) >= 10 && Number(normalVal) > Number(fastVal) && Number(slowVal) > Number(normalVal));

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((p) => !p)}
        aria-expanded={open}
        className="inline-flex items-center gap-1 rounded border border-default bg-surface-lowest hover:bg-surface-container px-2 py-0.5 font-sans text-[11px] font-medium text-fg-secondary hover:text-fg-primary cursor-pointer transition-colors duration-100"
      >
        <SlidersHorizontal size={12} weight="bold" />
        <span>Thresholds</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Latency thresholds"
          className="absolute right-0 mt-1.5 z-40 w-72 rounded-md border border-default bg-surface-low p-3 space-y-2.5"
        >
          <div className="flex items-center justify-between border-b border-default pb-1.5">
            <span className="font-sans text-xs font-semibold text-fg-primary">
              Latency Thresholds (ms)
            </span>
            <button
              type="button"
              onClick={() => {
                onReset();
                setFastVal(String(DEFAULT_THRESHOLDS.fastMaxMs));
                setNormalVal(String(DEFAULT_THRESHOLDS.normalMaxMs));
                setSlowVal(String(DEFAULT_THRESHOLDS.slowMaxMs));
              }}
              className="font-mono text-[10px] text-fg-secondary hover:text-fg-primary underline cursor-pointer"
            >
              Reset
            </button>
          </div>

          <div className="space-y-2 text-[11px]">
            <label className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-fg-secondary">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: HEALTH_STATES.fast.hex }}
                />
                <span>Fast (&lt; ms)</span>
              </span>
              <input
                type="number"
                min={10}
                value={fastVal}
                onChange={(e) => {
                  setFastVal(e.target.value);
                  tryApply(e.target.value, normalVal, slowVal);
                }}
                className="w-20 rounded border border-default bg-surface-lowest px-2 py-0.5 text-right font-mono text-xs text-fg-primary focus:outline-none focus:border-zinc-400"
              />
            </label>

            <label className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-fg-secondary">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: HEALTH_STATES.normal.hex }}
                />
                <span>Normal (&le; ms)</span>
              </span>
              <input
                type="number"
                min={20}
                value={normalVal}
                onChange={(e) => {
                  setNormalVal(e.target.value);
                  tryApply(fastVal, e.target.value, slowVal);
                }}
                className="w-20 rounded border border-default bg-surface-lowest px-2 py-0.5 text-right font-mono text-xs text-fg-primary focus:outline-none focus:border-zinc-400"
              />
            </label>

            <label className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-fg-secondary">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: HEALTH_STATES.slow.hex }}
                />
                <span>Slow (&le; ms)</span>
              </span>
              <input
                type="number"
                min={30}
                value={slowVal}
                onChange={(e) => {
                  setSlowVal(e.target.value);
                  tryApply(fastVal, normalVal, e.target.value);
                }}
                className="w-20 rounded border border-default bg-surface-lowest px-2 py-0.5 text-right font-mono text-xs text-fg-primary focus:outline-none focus:border-zinc-400"
              />
            </label>

            <div className="flex items-center justify-between text-fg-muted pt-1 border-t border-default">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: HEALTH_STATES['very-slow'].hex }}
                />
                <span>Very slow</span>
              </span>
              <span className="font-mono">&gt; {thresholds.slowMaxMs} ms</span>
            </div>

            <div className="flex items-center justify-between text-fg-muted">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: HEALTH_STATES.down.hex }}
                />
                <span>Down</span>
              </span>
              <span className="font-mono">Error / Timeout</span>
            </div>
          </div>

          {invalid && (
            <p className="font-mono text-[10px] text-red-400">
              Values must increase: Fast &lt; Normal &lt; Slow (min 10 ms).
            </p>
          )}
        </div>
      )}
    </div>
  );
};
