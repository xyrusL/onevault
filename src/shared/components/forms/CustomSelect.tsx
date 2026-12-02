import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CaretDown, Check } from '@phosphor-icons/react';

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  badge?: string;
  icon?: React.ReactNode;
}

interface CustomSelectProps<T extends string = string> {
  id?: string;
  value: T;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
  icon?: React.ReactNode;
  placeholder?: string;
  maxHeightClass?: string;
  disabled?: boolean;
}

interface MenuPosition {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeightPx: number;
  openUpward: boolean;
}

/**
 * CustomSelect
 *
 * Site-wide reusable custom dropdown component replacing native `<select>` / `<option>`.
 * Renders its floating listbox via `createPortal` so it can overflow freely outside
 * modals, cards, and scrollable containers without clipping.
 */
export function CustomSelect<T extends string = string>({
  id,
  value,
  options,
  onChange,
  icon,
  placeholder = 'Select option',
  maxHeightClass = 'max-h-48',
  disabled = false,
}: CustomSelectProps<T>) {
  const [isOpen, setIsOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<MenuPosition | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const selectedOptionRef = useRef<HTMLButtonElement>(null);

  const selectedOption = options.find((opt) => opt.value === value);

  const updatePosition = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUpward = spaceBelow < 180 && spaceAbove > spaceBelow;
    const availableSpace = openUpward ? spaceAbove : spaceBelow;
    const maxHeightPx = Math.max(120, Math.min(188, availableSpace));

    setMenuPos({
      top: openUpward ? undefined : rect.bottom + 6,
      bottom: openUpward ? window.innerHeight - rect.top + 6 : undefined,
      left: rect.left,
      width: rect.width,
      maxHeightPx,
      openUpward,
    });
  }, []);

  useLayoutEffect(() => {
    if (!isOpen) return;
    updatePosition();
  }, [isOpen, updatePosition]);

  useEffect(() => {
    if (isOpen && selectedOptionRef.current) {
      selectedOptionRef.current.scrollIntoView({ block: 'nearest' });
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      const inTrigger = containerRef.current?.contains(target);
      const inMenu = menuRef.current?.contains(target);
      if (!inTrigger && !inMenu) {
        setIsOpen(false);
      }
    };

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setIsOpen(false);
      }
    };

    const handleReposition = (e: Event) => {
      // Ignore scroll events originating inside the dropdown menu itself
      if (e.type === 'scroll' && menuRef.current?.contains(e.target as Node)) {
        return;
      }
      updatePosition();
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape, true);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape, true);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [isOpen, updatePosition]);

  return (
    <div ref={containerRef} className="relative w-full select-none">
      {/* Trigger Button */}
      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={() => {
          if (!disabled) setIsOpen((prev) => !prev);
        }}
        className={`group flex w-full items-center justify-between gap-2 rounded-md bg-surface-container px-3 py-2 text-sm text-fg-primary border transition-colors duration-100 ${
          disabled
            ? 'border-subtle opacity-75 cursor-not-allowed'
            : isOpen
              ? 'border-focus bg-surface-low ring-2 ring-accent-ring cursor-pointer'
              : 'border-default hover:border-strong hover:bg-surface-high cursor-pointer'
        }`}
      >
        <span className="flex items-center gap-2.5 min-w-0 truncate">
          {(icon || selectedOption?.icon) && (
            <span className="inline-flex items-center justify-center text-fg-muted group-hover:text-fg-secondary shrink-0">
              {icon ?? selectedOption?.icon}
            </span>
          )}
          <span className="truncate font-medium leading-none">
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </span>

        {!disabled && (
          <CaretDown
            size={14}
            weight="bold"
            className={`shrink-0 text-fg-muted group-hover:text-fg-primary transition-transform duration-200 ${
              isOpen ? 'rotate-180 text-fg-primary' : ''
            }`}
          />
        )}
      </button>

      {/* Portaled Floating Options Menu (never clipped by modal or scroll containers) */}
      {isOpen &&
        !disabled &&
        menuPos &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            style={{
              position: 'fixed',
              top: menuPos.top,
              bottom: menuPos.bottom,
              left: menuPos.left,
              width: menuPos.width,
              transformOrigin: menuPos.openUpward ? 'bottom center' : 'top center',
            }}
            className="ov-dropdown-menu z-[10000] rounded-lg bg-surface-low border border-default p-1 shadow-card"
          >
            <div
              style={{ maxHeight: `${menuPos.maxHeightPx}px` }}
              className={`${maxHeightClass} overflow-y-auto overscroll-contain space-y-0.5 pr-0.5`}
            >
              {options.map((opt) => {
                const isSelected = opt.value === value;
                return (
                  <button
                    key={opt.value}
                    ref={isSelected ? selectedOptionRef : undefined}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onChange(opt.value);
                      setIsOpen(false);
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-sm px-2.5 py-1.5 text-xs transition-colors duration-100 cursor-pointer ${
                      isSelected
                        ? 'bg-fg-primary text-canvas font-semibold'
                        : 'text-fg-secondary hover:bg-surface-container hover:text-fg-primary font-medium'
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate leading-none">
                      {opt.icon && (
                        <span className="inline-flex items-center justify-center shrink-0">
                          {opt.icon}
                        </span>
                      )}
                      <span className="truncate">{opt.label}</span>
                      {opt.badge && (
                        <span
                          className={`rounded-sm px-1.5 py-0.5 font-mono text-[10px] ${
                            isSelected
                              ? 'bg-canvas/15 text-canvas'
                              : 'bg-surface-container text-fg-muted'
                          }`}
                        >
                          {opt.badge}
                        </span>
                      )}
                    </span>

                    {isSelected && (
                      <Check size={13} weight="bold" className="shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
