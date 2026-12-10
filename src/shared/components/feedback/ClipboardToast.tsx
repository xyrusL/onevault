import React from 'react';
import { Check, X } from '@phosphor-icons/react';

interface ClipboardToastProps {
  message: string;
  remainingSeconds: number | null;
  totalSeconds?: number;
  onClearNow?: () => void;
  onDismiss: () => void;
}

export const ClipboardToast: React.FC<ClipboardToastProps> = ({
  message,
  remainingSeconds,
  totalSeconds = 30,
  onClearNow,
  onDismiss,
}) => {
  const safeTotal = totalSeconds > 0 ? totalSeconds : 30;
  const progressPct =
    remainingSeconds !== null
      ? Math.max(0, Math.min(100, (remainingSeconds / safeTotal) * 100))
      : null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-16 md:bottom-4 right-4 z-[9999] w-72 rounded-lg bg-surface-low border border-default shadow-card overflow-hidden"
    >
      <div className="flex items-center justify-between gap-2 px-3 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-5 h-5 rounded-full bg-on-primary text-primary flex items-center justify-center shrink-0">
            <Check size={12} weight="bold" />
          </span>
          <div className="min-w-0">
            <p className="font-sans text-xs font-semibold text-fg-primary truncate">
              {remainingSeconds !== null
                ? `Copied, clears in ${remainingSeconds}s`
                : message}
            </p>
            {remainingSeconds !== null && (
              <p className="font-mono text-[11px] text-fg-muted truncate">
                {message}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {remainingSeconds !== null && onClearNow && (
            <button
              type="button"
              onClick={onClearNow}
              className="rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold text-fg-secondary hover:text-fg-primary hover:bg-surface-container cursor-pointer"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss notification"
            className="p-0.5 rounded text-fg-muted hover:text-fg-primary hover:bg-surface-container cursor-pointer"
          >
            <X size={13} />
          </button>
        </div>
      </div>

      {progressPct !== null && (
        <div className="h-0.5 w-full bg-surface-container">
          <div
            className="h-full bg-primary transition-all duration-1000 linear"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      )}
    </div>
  );
};
