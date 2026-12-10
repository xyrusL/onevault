import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CaretDown, Check, MagnifyingGlass, X } from '@phosphor-icons/react';
import { UNLABELED_SERVICE_KEY } from '../utils/mail-service-rules.utils';

export interface ServiceCountOption {
  name: string;
  count: number;
}

interface ServiceMultiSelectProps {
  selected: string[];
  options: ServiceCountOption[];
  unlabeledCount: number;
  onChange: (next: string[]) => void;
}

export const ServiceMultiSelect: React.FC<ServiceMultiSelectProps> = ({
  selected,
  options,
  unlabeledCount,
  onChange,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, [isOpen]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const sorted = [...options].sort(
      (a, b) => b.count - a.count || a.name.localeCompare(b.name)
    );
    if (!q) return sorted;
    return sorted.filter((o) => o.name.toLowerCase().includes(q));
  }, [options, search]);

  const toggle = (name: string) => {
    if (selected.includes(name)) {
      onChange(selected.filter((x) => x !== name));
    } else {
      onChange([...selected, name]);
    }
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((p) => !p)}
        aria-expanded={isOpen}
        className={`inline-flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer min-w-[125px] ${
          selected.length > 0
            ? 'border-primary/50 bg-on-primary/30 text-fg-primary'
            : 'border-default bg-surface-lowest hover:bg-surface-high text-fg-secondary hover:text-fg-primary'
        }`}
      >
        <span className="truncate">
          {selected.length > 0 ? `Services · ${selected.length}` : 'Services'}
        </span>
        <CaretDown size={12} weight="bold" className="shrink-0" />
      </button>

      {isOpen && (
        <div className="ov-dropdown-menu absolute left-0 sm:right-0 sm:left-auto mt-1.5 z-50 w-64 rounded-lg border border-default bg-surface-low p-2 shadow-card space-y-2">
          {/* Search box */}
          <div className="relative">
            <MagnifyingGlass
              size={12}
              className="text-fg-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search services..."
              autoFocus
              className="w-full pl-7 pr-6 py-1 rounded border border-default bg-surface-lowest text-xs text-fg-primary placeholder:text-fg-placeholder focus:border-focus focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-fg-muted hover:text-fg-primary cursor-pointer"
              >
                <X size={10} weight="bold" />
              </button>
            )}
          </div>

          <div className="max-h-56 overflow-y-auto overscroll-contain space-y-0.5 pr-0.5">
            {/* Pinned Unlabeled (n) */}
            <button
              type="button"
              role="checkbox"
              aria-checked={selected.includes(UNLABELED_SERVICE_KEY)}
              onClick={() => toggle(UNLABELED_SERVICE_KEY)}
              className={`w-full flex items-center justify-between gap-2 rounded px-2 py-1.5 text-xs cursor-pointer border-b border-subtle pb-1.5 mb-1 transition-colors ${
                selected.includes(UNLABELED_SERVICE_KEY)
                  ? 'bg-on-primary/20'
                  : 'hover:bg-surface-container'
              }`}
            >
              <span className="inline-flex items-center gap-2 font-medium text-tertiary">
                <span
                  className={`w-4 h-4 rounded-[4px] border flex items-center justify-center transition-colors shrink-0 ${
                    selected.includes(UNLABELED_SERVICE_KEY)
                      ? 'border-primary bg-primary text-on-primary'
                      : 'border-default bg-surface-lowest'
                  }`}
                >
                  {selected.includes(UNLABELED_SERVICE_KEY) && (
                    <Check size={10} weight="bold" />
                  )}
                </span>
                <span>Unlabeled</span>
              </span>
              <span className="font-mono text-[11px] text-fg-muted tabular-nums">
                {unlabeledCount}
              </span>
            </button>

            {filtered.length === 0 ? (
              <div className="py-3 text-center text-[11px] text-fg-muted">
                No matching services
              </div>
            ) : (
              filtered.map((opt) => {
                const isChecked = selected.includes(opt.name);
                return (
                  <button
                    key={opt.name}
                    type="button"
                    role="checkbox"
                    aria-checked={isChecked}
                    onClick={() => toggle(opt.name)}
                    className={`w-full flex items-center justify-between gap-2 rounded px-2 py-1.5 text-xs cursor-pointer transition-colors ${
                      isChecked
                        ? 'bg-on-primary/20'
                        : 'hover:bg-surface-container'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <span
                        className={`w-4 h-4 rounded-[4px] border flex items-center justify-center transition-colors shrink-0 ${
                          isChecked
                            ? 'border-primary bg-primary text-on-primary'
                            : 'border-default bg-surface-lowest'
                        }`}
                      >
                        {isChecked && <Check size={10} weight="bold" />}
                      </span>
                      <span className="truncate text-fg-primary">{opt.name}</span>
                    </span>
                    <span className="font-mono text-[11px] text-fg-muted tabular-nums shrink-0">
                      {opt.count}
                    </span>
                  </button>
                );
              })
            )}
          </div>

          {selected.length > 0 && (
            <div className="pt-1.5 border-t border-subtle flex justify-end">
              <button
                type="button"
                onClick={() => onChange([])}
                className="text-[11px] font-semibold text-fg-secondary hover:text-fg-primary cursor-pointer"
              >
                Clear selected
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
