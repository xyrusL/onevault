import React from 'react';
import { ClockCountdown, Key, Plus, ShieldCheck } from '@phosphor-icons/react';

interface TwoFactorHeaderProps {
  onCreateClick: () => void;
  onOpenGeneratorClick: () => void;
  totalTokensCount: number;
}

export const TwoFactorHeader: React.FC<TwoFactorHeaderProps> = ({
  onCreateClick,
  onOpenGeneratorClick,
  totalTokensCount,
}) => {
  return (
    <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
      <div className="min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <h1 className="font-display text-lg sm:text-xl font-semibold tracking-tight text-fg-primary leading-tight">
            2FA
          </h1>
          <span className="inline-flex items-center gap-1.5 rounded-sm bg-on-secondary border border-secondary/35 text-secondary px-2 py-0.5 text-[11px] font-semibold tabular-nums">
            <span className="h-1.5 w-1.5 rounded-full bg-secondary animate-pulse" />
            TOTP Active ({totalTokensCount})
          </span>
          <span className="hidden sm:inline-flex items-center gap-1 rounded-sm bg-on-primary border border-default text-primary px-2 py-0.5 text-[11px] font-medium">
            <ShieldCheck size={11} weight="bold" />
            RFC 6238 Compliant
          </span>
        </div>
        <p className="mt-0.5 text-xs text-fg-secondary">
          Time-based one-time passwords (TOTP) processed client-side with zero edge storage.
        </p>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <div className="hidden lg:inline-flex items-center gap-1.5 rounded-md border border-default bg-surface-low px-2.5 py-1.5 font-mono text-[11px] text-fg-secondary">
          <ClockCountdown size={14} weight="duotone" className="text-secondary shrink-0" />
          <span>
            Clock: <strong className="text-fg-primary font-semibold">30s Local Ticker</strong>
          </span>
        </div>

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
          <span className="leading-none">New 2FA</span>
        </button>

        <button
          type="button"
          onClick={onOpenGeneratorClick}
          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md border border-default bg-surface-container hover:bg-surface-high text-fg-primary px-3 py-1.5 text-xs font-semibold transition-colors duration-100 cursor-pointer"
        >
          <Key size={14} weight="duotone" className="text-secondary" />
          <span className="leading-none">Generate Code</span>
        </button>
      </div>
    </header>
  );
};
