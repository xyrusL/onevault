import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowsClockwise,
  ClockCounterClockwise,
  Globe,
  Keyboard,
  Plus,
} from '@phosphor-icons/react';
import { formatRelativeTime } from './shared/HudPrimitives';

interface DomainsHeaderProps {
  onRefresh: () => void;
  isRefreshing: boolean;
  latestFetchedAt: string | null;
  onOpenRecentChanges: () => void;
  recentChangesCount: number;
  onAddRecord: () => void;
  canAddRecord: boolean;
}

const SHORTCUTS = [
  { key: 'N', desc: 'New record' },
  { key: '/', desc: 'Focus search' },
  { key: 'E', desc: 'Edit focused row' },
  { key: 'Esc', desc: 'Close or clear' },
];

export const DomainsHeader: React.FC<DomainsHeaderProps> = ({
  onRefresh,
  isRefreshing,
  latestFetchedAt,
  onOpenRecentChanges,
  recentChangesCount,
  onAddRecord,
  canAddRecord,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 10_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!shortcutsOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setShortcutsOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShortcutsOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKey);
    };
  }, [shortcutsOpen]);

  const updatedLabel = formatRelativeTime(latestFetchedAt, nowMs);

  return (
    <header className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
      <div className="flex items-start gap-2.5">
        <div
          className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-sm border"
          style={{
            backgroundColor: 'var(--dom-control, #1A2029)',
            borderColor: 'var(--dom-border, #2B3544)',
            color: 'var(--dom-accent, #22D3EE)',
          }}
        >
          <Globe size={18} weight="duotone" />
        </div>
        <div>
          <h1
            className="font-display text-lg sm:text-xl font-bold tracking-tight leading-tight"
            style={{ color: 'var(--dom-text-primary, #E8EAED)' }}
          >
            Domain Management
          </h1>
          <p
            className="text-xs mt-0.5"
            style={{ color: 'var(--dom-text-secondary, #A0A7B1)' }}
          >
            Manage websites, mail and DNS records for your domains.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative" ref={popoverRef}>
          <button
            type="button"
            onClick={() => setShortcutsOpen((o) => !o)}
            aria-expanded={shortcutsOpen}
            aria-label="Keyboard shortcuts"
            title="Keyboard shortcuts"
            className="inline-flex items-center justify-center rounded-md border border-[var(--dom-border)] bg-[var(--dom-control)] p-1.5 text-[var(--dom-text-secondary)] hover:bg-[var(--dom-control-hover)] hover:text-[var(--dom-text-primary)] transition-colors duration-120 cursor-pointer"
          >
            <Keyboard size={15} weight="regular" />
          </button>

          {shortcutsOpen && (
            <div
              role="dialog"
              aria-label="Keyboard shortcuts"
              className="absolute right-0 top-9 z-40 w-56 rounded-md border border-[var(--dom-border)] bg-[var(--dom-panel)] p-3 space-y-2 shadow-card"
            >
              <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--dom-text-secondary)]">
                Keyboard shortcuts
              </div>
              <div className="space-y-1.5">
                {SHORTCUTS.map((s) => (
                  <div key={s.key} className="flex items-center justify-between text-xs">
                    <span className="text-[var(--dom-text-secondary)]">{s.desc}</span>
                    <kbd className="rounded-sm bg-[var(--dom-control)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--dom-text-primary)]">
                      {s.key}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenRecentChanges}
          className="inline-flex items-center gap-1.5 rounded-md border border-[var(--dom-border)] bg-[var(--dom-control)] px-2.5 py-1.5 text-xs font-medium text-[var(--dom-text-secondary)] hover:bg-[var(--dom-control-hover)] hover:text-[var(--dom-text-primary)] transition-colors duration-120 cursor-pointer"
        >
          <ClockCounterClockwise size={14} weight="regular" style={{ color: 'var(--dom-accent)' }} />
          <span>Recent changes</span>
          {recentChangesCount > 0 && (
            <span className="rounded-sm bg-[var(--dom-surface)] px-1.5 py-0.2 font-mono text-[10px] tabular-nums text-[var(--dom-text-primary)]">
              {recentChangesCount}
            </span>
          )}
        </button>

        <div className="inline-flex items-center rounded-md border border-[var(--dom-border)] bg-[var(--dom-control)] overflow-hidden">
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            aria-label="Refresh DNS records"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[var(--dom-text-secondary)] hover:bg-[var(--dom-control-hover)] hover:text-[var(--dom-text-primary)] transition-colors duration-120 cursor-pointer disabled:opacity-50"
          >
            <ArrowsClockwise
              size={14}
              weight="regular"
              className={isRefreshing ? 'animate-spin' : ''}
              style={isRefreshing ? { color: 'var(--dom-accent)' } : undefined}
            />
            <span>Refresh</span>
          </button>
          <span className="border-l border-[var(--dom-border-subtle)] px-2 py-1.5 font-mono text-[11px] text-[var(--dom-text-secondary)] tabular-nums">
            {updatedLabel}
          </span>
        </div>

        <button
          type="button"
          onClick={onAddRecord}
          disabled={!canAddRecord}
          className="inline-flex items-center gap-1.5 rounded-md bg-[var(--dom-text-primary)] px-3 py-1.5 text-xs font-semibold text-[var(--dom-canvas)] hover:opacity-90 transition-opacity duration-120 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <Plus size={14} weight="bold" />
          <span>Add record</span>
        </button>
      </div>
    </header>
  );
};
