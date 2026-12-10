import React from 'react';
import { Check, Copy, Eye, EyeSlash } from '@phosphor-icons/react';

interface MaskedValueFieldProps {
  value: string;
  maskedText: string;
  secondsLeft: number;
  copied: boolean;
  onToggleReveal: () => void;
  onCopy: () => void;
  small?: boolean;
}

/** Read-only field with Reveal and Copy icon buttons inside it. */
export const MaskedValueField: React.FC<MaskedValueFieldProps> = ({
  value,
  maskedText,
  secondsLeft,
  copied,
  onToggleReveal,
  onCopy,
  small = false,
}) => {
  const revealed = secondsLeft > 0;
  return (
    <div className="flex items-center gap-1 rounded-md bg-input border border-default pl-3 pr-1.5 py-1.5">
      <span
        className={`flex-1 min-w-0 font-mono tracking-wider break-all ${
          small ? 'text-[11px] text-fg-secondary' : 'text-xs text-fg-primary'
        }`}
      >
        {revealed ? value : maskedText}
      </span>
      {revealed && (
        <span className="font-mono text-[11px] text-fg-muted tabular-nums shrink-0">
          {secondsLeft}s
        </span>
      )}
      <button
        type="button"
        onClick={onToggleReveal}
        title={revealed ? 'Hide' : 'Reveal (hides after 15s)'}
        aria-label={revealed ? 'Hide' : 'Reveal'}
        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-fg-muted hover:text-fg-primary hover:bg-surface-high cursor-pointer"
      >
        {revealed ? <EyeSlash size={14} /> : <Eye size={14} />}
      </button>
      <button
        type="button"
        onClick={onCopy}
        title="Copy"
        aria-label="Copy"
        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-fg-muted hover:text-fg-primary hover:bg-surface-high cursor-pointer"
      >
        {copied ? <Check size={14} weight="bold" className="text-primary" /> : <Copy size={14} />}
      </button>
    </div>
  );
};
