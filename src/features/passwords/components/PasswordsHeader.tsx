import React from 'react';
import {
  ArrowsClockwise,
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
  return (
    <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 sm:gap-3">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-display text-lg sm:text-xl font-semibold tracking-tight text-fg-primary leading-tight">
            Passwords
          </h1>
          <span className="inline-flex items-center gap-1.5 rounded-sm bg-on-primary border border-default text-primary px-2 py-0.5 text-[11px] font-semibold">
            <span className="h-1.5 w-1.5 rounded-full bg-primary" />
            Vault Unlocked
          </span>
          <span className="inline-flex items-center rounded-sm bg-surface-container border border-default px-2 py-0.5 font-mono text-[11px] text-secondary">
            AES-GCM-256
          </span>
        </div>
        <p className="mt-0.5 text-xs text-fg-secondary">
          Zero-knowledge credential vault synced with OneVault Mail aliases and 2FA tokens.
        </p>
      </div>

      <div className="grid grid-cols-4 gap-1.5 sm:flex sm:items-center sm:gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenImport}
          className="inline-flex items-center justify-center gap-1 sm:gap-1.5 rounded-md border border-default bg-surface-container hover:bg-surface-high text-fg-primary px-2 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold whitespace-nowrap shrink-0 transition-colors duration-100 cursor-pointer"
        >
          <UploadSimple size={13} weight="bold" className="text-secondary shrink-0" />
          <span className="leading-none">Import</span>
        </button>

        <button
          type="button"
          onClick={onOpenExport}
          className="inline-flex items-center justify-center gap-1 sm:gap-1.5 rounded-md border border-default bg-surface-container hover:bg-surface-high text-fg-primary px-2 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold whitespace-nowrap shrink-0 transition-colors duration-100 cursor-pointer"
        >
          <DownloadSimple size={13} weight="bold" className="text-tertiary shrink-0" />
          <span className="leading-none">Export</span>
        </button>

        <button
          type="button"
          onClick={onOpenGenerator}
          className="inline-flex items-center justify-center gap-1 sm:gap-1.5 rounded-md border border-default bg-surface-container hover:bg-surface-high text-fg-primary px-2 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold whitespace-nowrap shrink-0 transition-colors duration-100 cursor-pointer"
        >
          <ArrowsClockwise size={13} weight="bold" className="text-secondary shrink-0" />
          <span className="leading-none sm:hidden">Generate</span>
          <span className="leading-none hidden sm:inline">Generate Password</span>
        </button>

        <button
          type="button"
          onClick={onOpenCreate}
          className="group inline-flex items-center justify-center gap-1 sm:gap-1.5 rounded-md bg-primary hover:bg-primary-container text-on-primary px-2 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold whitespace-nowrap shrink-0 transition-colors duration-100 cursor-pointer"
        >
          <Plus
            size={13}
            weight="bold"
            className="shrink-0 transition-transform duration-200 group-hover:rotate-90"
          />
          <span className="leading-none sm:hidden">New</span>
          <span className="leading-none hidden sm:inline">New Credential</span>
        </button>
      </div>
    </header>
  );
};
