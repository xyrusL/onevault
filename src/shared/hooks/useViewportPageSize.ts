import { RefObject, useCallback, useEffect, useState } from 'react';

export interface UseViewportPageSizeOptions {
  /** Ref to the outer table/list container card */
  containerRef: RefObject<HTMLElement | null>;
  /** Estimated desktop row height in px when no row is measured yet */
  rowHeight?: number;
  /** Estimated mobile card/row height in px when no row is measured yet */
  mobileRowHeight?: number;
  /** Viewport width breakpoint below which mobile layout applies (default: 640) */
  mobileBreakpoint?: number;
  /** Height in px reserved for the table header / toolbar inside the container */
  headerReserve?: number;
  /** Optional mobile-specific header reserve in px (defaults to headerReserve) */
  mobileHeaderReserve?: number;
  /** Height in px reserved for pagination bar and any card footer inside the container */
  footerReserve?: number;
  /** Optional mobile-specific footer reserve in px (defaults to footerReserve) */
  mobileFooterReserve?: number;
  /** Minimum rows per page (default: 4) */
  minRows?: number;
  /** Maximum rows per page (default: 24) */
  maxRows?: number;
  /** Optional CSS selector inside containerRef to measure actual rendered row height */
  rowSelector?: string;
}

/**
 * Dynamically calculates how many table/list rows fit cleanly inside the
 * remaining viewport height from `containerRef`'s top edge down to the bottom
 * of the screen, eliminating cut-off rows and off-screen pagination bars.
 */
export function useViewportPageSize({
  containerRef,
  rowHeight = 52,
  mobileRowHeight = 68,
  mobileBreakpoint = 640,
  headerReserve = 40,
  mobileHeaderReserve,
  footerReserve = 46,
  mobileFooterReserve,
  minRows = 4,
  maxRows = 24,
  rowSelector,
}: UseViewportPageSizeOptions): number {
  const compute = useCallback((): number => {
    if (typeof window === 'undefined') return Math.max(minRows, 8);

    const isMobile = window.innerWidth < mobileBreakpoint;
    const bottomViewportPadding = isMobile ? 56 : 12;
    const effectiveHeaderReserve = isMobile ? (mobileHeaderReserve ?? headerReserve) : headerReserve;
    const effectiveFooterReserve = isMobile ? (mobileFooterReserve ?? footerReserve) : footerReserve;
    const el = containerRef.current;

    let topOffset = isMobile ? 220 : 180;
    let measuredRowHeight = isMobile ? mobileRowHeight : rowHeight;

    if (el) {
      const rect = el.getBoundingClientRect();
      if (rect.top > 0) {
        topOffset = rect.top;
      }

      if (rowSelector) {
        const sampleRow = el.querySelector(rowSelector) as HTMLElement | null;
        if (sampleRow) {
          const h = sampleRow.getBoundingClientRect().height;
          if (h >= 24 && h <= 160) {
            measuredRowHeight = h;
          }
        }
      }
    }

    const availableForRows =
      window.innerHeight -
      topOffset -
      effectiveHeaderReserve -
      effectiveFooterReserve -
      bottomViewportPadding;

    const fit = Math.floor(availableForRows / measuredRowHeight);
    return Math.max(minRows, Math.min(fit, maxRows));
  }, [
    containerRef,
    rowHeight,
    mobileRowHeight,
    mobileBreakpoint,
    headerReserve,
    mobileHeaderReserve,
    footerReserve,
    mobileFooterReserve,
    minRows,
    maxRows,
    rowSelector,
  ]);

  const [pageSize, setPageSize] = useState<number>(compute);

  useEffect(() => {
    let rafId = 0;

    const scheduleCompute = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        const next = compute();
        setPageSize((prev) => (prev !== next ? next : prev));
      });
    };

    // Initial measurement after layout settles
    scheduleCompute();

    window.addEventListener('resize', scheduleCompute);

    let observer: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(scheduleCompute);
      observer.observe(document.documentElement);
      if (containerRef.current) {
        observer.observe(containerRef.current);
      }
    }

    let mutationObserver: MutationObserver | undefined;
    if (typeof MutationObserver !== 'undefined' && containerRef.current) {
      mutationObserver = new MutationObserver(scheduleCompute);
      mutationObserver.observe(containerRef.current, {
        childList: true,
        subtree: true,
      });
    }

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', scheduleCompute);
      observer?.disconnect();
      mutationObserver?.disconnect();
    };
  }, [compute, containerRef]);

  return pageSize;
}
