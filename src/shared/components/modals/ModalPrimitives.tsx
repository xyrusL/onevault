import React from 'react';
import type { ModalTone } from './BaseModal';

interface ModalContainerProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * Standard theme-connected section card inside modals.
 */
export const ModalSection: React.FC<ModalContainerProps> = ({
  children,
  className = '',
}) => (
  <div
    className={`rounded-md border border-[var(--modal-border)] bg-[var(--modal-section-bg)] p-3 ${className}`}
  >
    {children}
  </div>
);

/**
 * Inset high-contrast well inside modals (for summaries, code, or logs).
 */
export const ModalWell: React.FC<ModalContainerProps> = ({
  children,
  className = '',
}) => (
  <div
    className={`rounded-md border border-[var(--modal-border)] bg-[var(--modal-well-bg)] p-3 ${className}`}
  >
    {children}
  </div>
);

const BADGE_TONE_CLASSES: Record<ModalTone, string> = {
  default: 'bg-[var(--modal-section-bg)] border-[var(--modal-border)] text-fg-secondary',
  primary: 'bg-on-primary border-primary/40 text-primary',
  secondary: 'bg-on-secondary border-secondary/40 text-secondary',
  tertiary: 'bg-on-tertiary border-tertiary/40 text-tertiary',
  error: 'bg-error-container/70 border-error/40 text-error',
};

interface ModalBadgeProps {
  children: React.ReactNode;
  tone?: ModalTone;
  className?: string;
}

export const ModalBadge: React.FC<ModalBadgeProps> = ({
  children,
  tone = 'default',
  className = '',
}) => (
  <span
    className={`inline-flex items-center gap-1 rounded-sm border px-2 py-0.5 font-mono text-[10px] font-semibold ${BADGE_TONE_CLASSES[tone]} ${className}`}
  >
    {children}
  </span>
);

const STAT_VALUE_CLASSES: Record<ModalTone, string> = {
  default: 'text-fg-primary',
  primary: 'text-primary',
  secondary: 'text-secondary',
  tertiary: 'text-tertiary',
  error: 'text-error',
};

interface ModalStatTileProps {
  label: string;
  value: React.ReactNode;
  tone?: ModalTone;
  className?: string;
}

export const ModalStatTile: React.FC<ModalStatTileProps> = ({
  label,
  value,
  tone = 'default',
  className = '',
}) => (
  <div
    className={`rounded-md border border-[var(--modal-border)] bg-[var(--modal-section-bg)] p-2.5 ${className}`}
  >
    <div className="font-mono text-[10px] uppercase tracking-wider text-fg-muted">
      {label}
    </div>
    <div
      className={`mt-0.5 font-mono text-xs font-semibold tabular-nums truncate ${STAT_VALUE_CLASSES[tone]}`}
    >
      {value}
    </div>
  </div>
);

type ModalAlertTone = 'info' | 'success' | 'warning' | 'error';

const ALERT_TONE_CLASSES: Record<ModalAlertTone, string> = {
  info: 'bg-on-secondary/45 border-secondary/35 text-secondary',
  success: 'bg-on-primary/45 border-primary/35 text-primary',
  warning: 'bg-on-tertiary/45 border-tertiary/35 text-tertiary',
  error: 'bg-error-container/45 border-error/40 text-error',
};

interface ModalAlertProps {
  tone?: ModalAlertTone;
  title?: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export const ModalAlert: React.FC<ModalAlertProps> = ({
  tone = 'info',
  title,
  icon,
  children,
  className = '',
}) => (
  <div
    className={`rounded-md border p-3 text-xs leading-relaxed ${ALERT_TONE_CLASSES[tone]} ${className}`}
  >
    {(icon || title) && (
      <div className="flex items-center gap-1.5 font-mono text-[11px] font-semibold mb-1">
        {icon}
        {title && <span>{title}</span>}
      </div>
    )}
    <div className="text-fg-primary">{children}</div>
  </div>
);

type ModalButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

const BUTTON_VARIANT_CLASSES: Record<ModalButtonVariant, string> = {
  primary: 'bg-primary text-on-primary hover:bg-primary-container border border-transparent font-semibold',
  secondary: 'bg-[var(--modal-section-bg)] border border-[var(--modal-border)] text-fg-primary hover:bg-surface-high font-medium',
  ghost: 'bg-transparent border border-transparent text-fg-secondary hover:bg-[var(--modal-section-bg)] hover:text-fg-primary font-medium',
  danger: 'bg-error-container/80 border border-error/40 text-on-error-container hover:bg-error hover:text-on-error font-semibold',
};

interface ModalButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ModalButtonVariant;
  size?: 'sm' | 'md';
}

export const ModalButton: React.FC<ModalButtonProps> = ({
  variant = 'secondary',
  size = 'md',
  className = '',
  type = 'button',
  children,
  ...rest
}) => (
  <button
    type={type}
    className={`inline-flex items-center justify-center gap-1.5 rounded-md transition-colors duration-100 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
      size === 'sm' ? 'px-2.5 py-1 text-[11px]' : 'px-3.5 py-1.5 text-xs'
    } ${BUTTON_VARIANT_CLASSES[variant]} ${className}`}
    {...rest}
  >
    {children}
  </button>
);
