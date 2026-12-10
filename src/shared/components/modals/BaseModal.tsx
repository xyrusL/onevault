import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from '@phosphor-icons/react';

export type ModalTone = 'default' | 'primary' | 'secondary' | 'tertiary' | 'error';
export type ModalIconVariant = 'tinted' | 'solid';

export interface BaseModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  iconTone?: ModalTone;
  iconVariant?: ModalIconVariant;
  iconClassName?: string;
  children: React.ReactNode;
  headerActions?: React.ReactNode;
  footer?: React.ReactNode;
  maxWidthClass?: string;
  bodyClassName?: string;
}

const ICON_TONE_CLASSES: Record<ModalTone, string> = {
  default: 'bg-[var(--modal-section-bg)] border-[var(--modal-border)] text-fg-primary',
  primary: 'bg-on-primary border-primary/40 text-primary',
  secondary: 'bg-on-secondary border-secondary/40 text-secondary',
  tertiary: 'bg-on-tertiary border-tertiary/40 text-tertiary',
  error: 'bg-error-container/70 border-error/40 text-error',
};

const SOLID_ICON_TONE_CLASSES: Record<ModalTone, string> = {
  default: 'bg-[var(--modal-section-bg)] border-[var(--modal-border)] text-fg-primary',
  primary: 'bg-emerald-600 border-emerald-500 text-white',
  secondary: 'bg-sky-600 border-sky-500 text-white',
  tertiary: 'bg-amber-600 border-amber-500 text-white',
  error: 'bg-red-600 border-red-500 text-white',
};

/**
 * BaseModal
 *
 * Site-wide reusable modal shell stored in `src/shared/components/modals/`.
 * Connected directly to centralized `--modal-*` CSS theme tokens in `tokens.css`
 * so theme updates apply to every modal automatically.
 */
export const BaseModal: React.FC<BaseModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  icon,
  iconTone = 'default',
  iconVariant = 'tinted',
  iconClassName,
  children,
  headerActions,
  footer,
  maxWidthClass = 'max-w-md',
  bodyClassName = 'p-4',
}) => {
  useEffect(() => {
    if (!isOpen) return;

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      className="fixed inset-0 z-[9999] flex items-start sm:items-center justify-center px-3 pt-6 pb-4 sm:px-4 sm:py-5 overflow-y-auto"
    >
      {/* Full-Viewport Backdrop */}
      <div
        onClick={onClose}
        style={{ backgroundColor: 'var(--modal-backdrop)' }}
        className="fixed inset-0 transition-opacity duration-200 animate-portal-view"
      />

      {/* Modal Dialog Surface (top-aligned/upward on mobile, centered on sm+) */}
      <div
        style={{ borderRadius: 'var(--modal-radius)' }}
        className={`relative z-10 w-full ${maxWidthClass} max-h-[calc(100dvh-2.5rem)] sm:max-h-[90dvh] sm:my-auto flex flex-col bg-[var(--modal-bg)] border border-[var(--modal-border)] shadow-card animate-portal-view overflow-hidden`}
      >
        {/* Modal Header */}
        <div className="flex shrink-0 items-center justify-between gap-2.5 bg-[var(--modal-header-bg)] border-b border-[var(--modal-border)] px-4 py-2.5">
          <div className="flex items-center gap-2 min-w-0">
            {icon && (
              <div
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md border ${
                  iconClassName
                    ? iconClassName
                    : iconVariant === 'solid'
                      ? SOLID_ICON_TONE_CLASSES[iconTone]
                      : ICON_TONE_CLASSES[iconTone]
                }`}
              >
                {icon}
              </div>
            )}
            <div className="min-w-0 flex flex-col justify-center">
              <h2
                id="modal-title"
                className="font-display text-base font-semibold tracking-tight text-fg-primary truncate leading-tight"
              >
                {title}
              </h2>
              {subtitle && (
                <div className="font-mono text-xs text-fg-secondary truncate mt-0.5 leading-tight">
                  {subtitle}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {headerActions}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-fg-muted hover:bg-[var(--modal-section-bg)] hover:text-fg-primary transition-colors cursor-pointer"
            >
              <X size={14} weight="bold" />
            </button>
          </div>
        </div>

        {/* Modal Body Content */}
        <div
          className={`flex-1 ${
            bodyClassName && /\boverflow(-[xy])?-(auto|hidden|scroll|visible)\b/.test(bodyClassName)
              ? ''
              : 'overflow-y-auto'
          } text-sm text-fg-primary ${bodyClassName || 'p-4'}`}
        >
          {children}
        </div>

        {/* Optional Modal Footer */}
        {footer && (
          <div className="flex shrink-0 items-center justify-end gap-2 border-t border-[var(--modal-border)] bg-[var(--modal-footer-bg)] px-4 py-2.5">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
