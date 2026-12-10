import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowsClockwise,
  DotsThree,
  DownloadSimple,
  Plus,
  UploadSimple,
} from '@phosphor-icons/react';

interface PasswordsHeaderProps {
  onOpenImport: () => void;
  onOpenExport: () => void;
  onOpenGenerator: () => void;
  onOpenCreate: () => void;
}

export const PasswordsHeader: React.FC<PasswordsHeaderProps> = ({
  onOpenImport,
  onOpenExport,
  onOpenGenerator,
  onOpenCreate,
}) => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuWrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        menuWrapperRef.current &&
        !menuWrapperRef.current.contains(e.target as Node)
      ) {
        setIsMenuOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isMenuOpen]);

  return (
    <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 sm:gap-3">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-display text-lg sm:text-xl font-semibold tracking-tight text-fg-primary leading-tight">
            Passwords
          </h1>
          <span
            title="Zero-knowledge vault encrypted with AES-GCM-256"
            className="inline-flex items-center gap-1.5 rounded-sm bg-on-primary border border-default text-primary px-2 py-0.5 text-xs font-semibold cursor-help"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-primary" />
            Vault Unlocked
          </span>
        </div>
        <p className="mt-0.5 text-xs text-fg-secondary">
          Zero-knowledge credential vault synced with OneVault Mail aliases and 2FA tokens.
        </p>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenGenerator}
          className="inline-flex items-center justify-center gap-1.5 rounded-md border border-default bg-surface-container hover:bg-surface-high text-fg-primary px-2.5 sm:px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors duration-100 cursor-pointer"
        >
          <ArrowsClockwise size={13} weight="bold" className="text-secondary shrink-0" />
          <span className="leading-none sm:hidden">Generate</span>
          <span className="leading-none hidden sm:inline">Generate Password</span>
        </button>

        <button
          type="button"
          onClick={onOpenCreate}
          className="group inline-flex items-center justify-center gap-1.5 rounded-md bg-primary hover:bg-primary-container text-on-primary px-2.5 sm:px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors duration-100 cursor-pointer"
        >
          <Plus
            size={13}
            weight="bold"
            className="shrink-0 transition-transform duration-200 group-hover:rotate-90"
          />
          <span className="leading-none sm:hidden">New</span>
          <span className="leading-none hidden sm:inline">New Credential</span>
        </button>

        <div ref={menuWrapperRef} className="relative">
          <button
            type="button"
            onClick={() => setIsMenuOpen((prev) => !prev)}
            aria-label="More vault actions"
            aria-expanded={isMenuOpen}
            aria-haspopup="menu"
            title="Import & Export"
            className="inline-flex items-center justify-center w-8 h-8 rounded-md border border-default bg-surface-container hover:bg-surface-high text-fg-secondary hover:text-fg-primary transition-colors duration-100 cursor-pointer"
          >
            <DotsThree size={18} weight="bold" />
          </button>

          {isMenuOpen && (
            <div
              role="menu"
              className="ov-dropdown-menu absolute right-0 mt-1.5 z-50 w-44 rounded-lg bg-surface-low border border-default p-1 shadow-card"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setIsMenuOpen(false);
                  onOpenImport();
                }}
                className="flex w-full items-center gap-2 rounded-sm px-2.5 py-1.5 text-xs font-medium text-fg-secondary hover:bg-surface-container hover:text-fg-primary cursor-pointer"
              >
                <UploadSimple size={14} weight="bold" className="text-secondary" />
                <span>Import Passwords</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setIsMenuOpen(false);
                  onOpenExport();
                }}
                className="flex w-full items-center gap-2 rounded-sm px-2.5 py-1.5 text-xs font-medium text-fg-secondary hover:bg-surface-container hover:text-fg-primary cursor-pointer"
              >
                <DownloadSimple size={14} weight="bold" className="text-tertiary" />
                <span>Export Vault</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
