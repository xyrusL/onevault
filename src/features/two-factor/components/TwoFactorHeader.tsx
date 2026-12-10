import React, { useEffect, useRef, useState } from 'react';
import {
  DotsThree,
  DownloadSimple,
  Eye,
  EyeSlash,
  MagnifyingGlass,
  Plus,
  UploadSimple,
  X,
} from '@phosphor-icons/react';
import type { ClockSyncStatus } from '../types/two-factor.types';

interface TwoFactorHeaderProps {
  totalTokensCount: number;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  clockSync: ClockSyncStatus;
  onRecheckClock: () => void;
  hideCodesUntilClicked: boolean;
  onToggleHideCodes: () => void;
  onCreateClick: () => void;
  onImportClick: () => void;
  onExportClick: () => void;
}

export const TwoFactorHeader: React.FC<TwoFactorHeaderProps> = ({
  totalTokensCount,
  searchQuery,
  onSearchChange,
  clockSync,
  onRecheckClock,
  hideCodesUntilClicked,
  onToggleHideCodes,
  onCreateClick,
  onImportClick,
  onExportClick,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  const showSearch = totalTokensCount > 5;

  const renderClockIndicator = () => {
    if (clockSync.state === 'drifted') {
      const absDrift = Math.abs(clockSync.driftSeconds);
      return (
        <button
          type="button"
          onClick={onRecheckClock}
          title="Click to re-check device clock against server time"
          className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/35 bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium text-amber-600 dark:text-amber-400 hover:bg-amber-500/15 transition-colors cursor-pointer"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-amber-500 shrink-0" />
          <span>Your clock is {absDrift}s off. Codes may be rejected.</span>
        </button>
      );
    }

    if (clockSync.state === 'synced') {
      return (
        <button
          type="button"
          onClick={onRecheckClock}
          title="Device clock matches server time. Click to re-check."
          className="inline-flex items-center gap-1.5 rounded-full border border-default bg-surface-low px-2.5 py-0.5 text-xs font-medium text-fg-secondary hover:text-fg-primary hover:border-strong transition-colors cursor-pointer"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-primary shrink-0" />
          <span>Clock in sync</span>
        </button>
      );
    }

    return (
      <button
        type="button"
        onClick={onRecheckClock}
        title="Click to check device clock against server time"
        className="inline-flex items-center gap-1.5 rounded-full border border-default bg-surface-low px-2.5 py-0.5 text-xs font-medium text-fg-muted hover:text-fg-primary transition-colors cursor-pointer"
      >
        <span className="h-1.5 w-1.5 rounded-full bg-fg-muted shrink-0" />
        <span>{clockSync.state === 'checking' ? 'Checking clock…' : 'Local clock'}</span>
      </button>
    );
  };

  return (
    <header className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <div className="flex items-center gap-2.5 flex-wrap">
          <h1 className="font-display text-lg sm:text-xl font-semibold tracking-tight text-fg-primary leading-tight">
            2FA
          </h1>
          {renderClockIndicator()}
        </div>
        <p className="mt-0.5 text-xs text-fg-secondary">
          Codes are generated on this device.
        </p>
      </div>

      <div className="flex items-center gap-2 shrink-0 flex-wrap">
        {showSearch && (
          <div className="relative flex items-center flex-1 sm:flex-initial sm:w-52">
            <MagnifyingGlass
              size={14}
              weight="bold"
              className="pointer-events-none absolute left-2.5 text-fg-muted"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search authenticators…"
              aria-label="Search authenticators"
              className="w-full rounded-md border border-default bg-input hover:bg-input-hover focus:bg-surface-solid pl-8 pr-7 py-1.5 text-xs text-fg-primary placeholder:text-fg-placeholder focus:border-focus focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Clear search"
                className="absolute right-2 text-fg-muted hover:text-fg-primary cursor-pointer"
              >
                <X size={12} weight="bold" />
              </button>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={onCreateClick}
          className="group inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md bg-primary hover:bg-primary-container text-on-primary px-3 py-1.5 text-xs font-semibold transition-colors duration-100 cursor-pointer"
        >
          <Plus
            size={14}
            weight="bold"
            className="transition-transform duration-200 group-hover:rotate-90"
          />
          <span className="leading-none">Add 2FA</span>
        </button>

        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label="More 2FA options"
            aria-expanded={menuOpen}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-default bg-surface-low hover:bg-surface-container text-fg-secondary hover:text-fg-primary transition-colors cursor-pointer"
          >
            <DotsThree size={18} weight="bold" />
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 mt-1.5 w-60 rounded-lg border border-default bg-surface-low shadow-card py-1 z-50"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onImportClick();
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-fg-primary hover:bg-surface-container transition-colors cursor-pointer"
              >
                <UploadSimple size={14} weight="duotone" className="text-fg-secondary shrink-0" />
                <div className="min-w-0">
                  <div>Import authenticators…</div>
                  <div className="text-[11px] text-fg-muted">Google Auth, Aegis, 2FAS</div>
                </div>
              </button>

              <button
                type="button"
                role="menuitem"
                disabled={totalTokensCount === 0}
                onClick={() => {
                  setMenuOpen(false);
                  onExportClick();
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-fg-primary hover:bg-surface-container disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <DownloadSimple size={14} weight="duotone" className="text-fg-secondary shrink-0" />
                <div className="min-w-0">
                  <div>Export authenticators…</div>
                  <div className="text-[11px] text-fg-muted">JSON or otpauth:// URIs</div>
                </div>
              </button>

              <div className="my-1 border-t border-subtle" />

              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={hideCodesUntilClicked}
                onClick={() => {
                  onToggleHideCodes();
                }}
                className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-xs font-medium text-fg-primary hover:bg-surface-container transition-colors cursor-pointer"
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  {hideCodesUntilClicked ? (
                    <EyeSlash size={14} weight="duotone" className="text-primary shrink-0" />
                  ) : (
                    <Eye size={14} weight="duotone" className="text-fg-secondary shrink-0" />
                  )}
                  <span className="truncate">Hide codes until clicked</span>
                </span>
                <span
                  className={`inline-flex h-4 w-7 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                    hideCodesUntilClicked ? 'bg-primary' : 'bg-surface-high'
                  }`}
                >
                  <span
                    className={`h-3 w-3 rounded-full bg-white transition-transform ${
                      hideCodesUntilClicked ? 'translate-x-3' : 'translate-x-0'
                    }`}
                  />
                </span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
