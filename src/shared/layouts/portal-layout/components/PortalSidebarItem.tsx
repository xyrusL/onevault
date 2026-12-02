import React from 'react';
import { PortalNavItem } from '../types/portal-navigation.types';

interface PortalSidebarItemProps {
  item: PortalNavItem;
  isActive: boolean;
  isCollapsed: boolean;
  onSelect: () => void;
}

export const PortalSidebarItem: React.FC<PortalSidebarItemProps> = ({
  item,
  isActive,
  isCollapsed,
  onSelect,
}) => {
  const IconComponent = item.icon;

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
      <IconComponent
        size={17}
        weight={isActive ? 'fill' : 'duotone'}
        className="shrink-0"
      />

      {!isCollapsed && (
        <span className="truncate text-[15px] font-medium tracking-tight">
          {item.label}
        </span>
      )}

      {/* Instant smooth floating tooltip when sidebar is collapsed */}
      {isCollapsed && (
        <span className="pointer-events-none absolute left-[calc(100%+10px)] top-1/2 -translate-y-1/2 z-50 whitespace-nowrap rounded-md bg-surface-low border border-default px-2.5 py-1 text-xs font-medium text-fg-primary shadow-card opacity-0 -translate-x-1.5 transition-all duration-150 group-hover:opacity-100 group-hover:translate-x-0">
          {item.label}
        </span>
      )}
    </button>
  );
};
