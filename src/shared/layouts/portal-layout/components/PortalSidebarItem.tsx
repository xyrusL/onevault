import React from 'react';
import { PortalNavItem } from '../types/portal-navigation.types';

interface PortalSidebarItemProps {
  item: PortalNavItem;
  isActive: boolean;
  isCollapsed: boolean;
  badge?: number | string;
  badgeTone?: 'error' | 'warning' | 'neutral';
  onSelect: () => void;
}

const BADGE_CLASSES = {
  error: 'bg-error-container/80 text-error border-error/30',
  warning: 'bg-on-tertiary/80 text-tertiary border-tertiary/30',
  neutral: 'bg-surface-container text-fg-secondary border-default',
} as const;

export const PortalSidebarItem: React.FC<PortalSidebarItemProps> = ({
  item,
  isActive,
  isCollapsed,
  badge,
  badgeTone = 'neutral',
  onSelect,
}) => {
  const IconComponent = item.icon;
  const hasBadge = badge !== undefined && badge !== '' && badge !== 0;

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`group relative flex w-full items-center rounded-md border transition-colors duration-100 cursor-pointer ${
        isCollapsed ? 'justify-center p-1.5' : 'gap-2 px-2.5 py-1.5'
      } ${
        isActive
          ? 'bg-fg-primary text-canvas border-transparent font-semibold'
          : 'border-transparent text-fg-secondary hover:bg-surface-container hover:text-fg-primary'
      }`}
    >
      <span className="relative shrink-0">
        <IconComponent
          size={17}
          weight={isActive ? 'fill' : 'duotone'}
          className="shrink-0"
        />
        {isCollapsed && hasBadge && (
          <span
            aria-hidden="true"
            className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-error ring-2 ring-surface-lowest"
          />
        )}
      </span>

      {!isCollapsed && (
        <span className="truncate text-md font-medium tracking-tight">
          {item.label}
        </span>
      )}

      {!isCollapsed && hasBadge && (
        <span
          className={`ml-auto rounded-full border px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none tabular-nums shrink-0 ${
            isActive
              ? 'bg-canvas/15 text-canvas border-canvas/25'
              : BADGE_CLASSES[badgeTone]
          }`}
        >
          {badge}
        </span>
      )}

      {/* Instant smooth floating tooltip when sidebar is collapsed */}
      {isCollapsed && (
        <span className="pointer-events-none absolute left-[calc(100%+10px)] top-1/2 -translate-y-1/2 z-50 whitespace-nowrap rounded-md bg-surface-low border border-default px-2.5 py-1 text-xs font-medium text-fg-primary shadow-card opacity-0 -translate-x-1.5 transition-all duration-150 group-hover:opacity-100 group-hover:translate-x-0">
          {item.label}
          {hasBadge ? ` (${badge})` : ''}
        </span>
      )}
    </button>
  );
};
