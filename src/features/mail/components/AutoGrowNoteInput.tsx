import React, { useEffect, useRef, useState } from 'react';
import { ArrowsInSimple, ArrowsOutSimple } from '@phosphor-icons/react';

interface AutoGrowNoteInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  maxLength?: number;
  label?: string;
  icon?: React.ReactNode;
  compact?: boolean;
}

export const AutoGrowNoteInput: React.FC<AutoGrowNoteInputProps> = ({
  value,
  onChange,
  placeholder = 'Why do you need this email? e.g. Spotify billing',
  maxLength = 500,
  label,
  icon,
  compact = false,
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    if (isExpanded) {
      el.style.height = '148px';
      return;
    }
    el.style.height = 'auto';
    const maxPx = 104; // ~5 lines
    const minPx = compact ? 34 : 38;
    el.style.height = `${Math.min(Math.max(minPx, el.scrollHeight), maxPx)}px`;
  }, [value, isExpanded, compact]);

  return (
    <div className="space-y-1">
      {label && (
        <div className="flex items-center justify-between gap-2">
          <label className="inline-flex items-center gap-1.5 font-sans text-xs font-semibold text-fg-primary">
            {icon && <span className="text-fg-muted">{icon}</span>}
            <span>{label}</span>
          </label>
          <span className="font-mono text-[10px] text-fg-muted tabular-nums">
            {value.length}/{maxLength}
          </span>
        </div>
      )}

      <div className="relative">
        <textarea
          ref={textareaRef}
          rows={1}
          value={value}
          maxLength={maxLength}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className={`w-full rounded-md border border-default bg-surface-container pl-3 pr-8 text-xs text-fg-primary placeholder:text-fg-placeholder focus:border-focus focus:outline-none resize-none leading-relaxed overflow-y-auto ${
            compact ? 'py-1.5' : 'py-2'
          }`}
        />

        <button
          type="button"
          onClick={() => setIsExpanded((prev) => !prev)}
          title={isExpanded ? 'Compact note' : 'Expand note editor'}
          aria-label={isExpanded ? 'Compact note' : 'Expand note editor'}
          className="absolute right-2 top-1.5 p-1 rounded text-fg-muted hover:text-fg-primary hover:bg-surface-high cursor-pointer"
        >
          {isExpanded ? <ArrowsInSimple size={12} /> : <ArrowsOutSimple size={12} />}
        </button>
      </div>

      {!label && (
        <div className="flex justify-end font-mono text-[10px] text-fg-muted tabular-nums">
          {value.length}/{maxLength}
        </div>
      )}
    </div>
  );
};
