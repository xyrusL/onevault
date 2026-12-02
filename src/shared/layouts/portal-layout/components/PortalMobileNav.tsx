import React from 'react';
import { PORTAL_NAV_ITEMS } from '../config/navigation.config';
import { PortalSectionId } from '../types/portal-navigation.types';

interface PortalMobileNavProps {
  activeSection: PortalSectionId;
  onSelectSection: (section: PortalSectionId) => void;
}

/**
 * Dedicated Mobile Bottom Navigation Bar (App Dock)
 *
 * Appears only on mobile devices (< md screen width) to give OneVault
 * a native mobile app feel. Renders the 6 core portal modules with
 * touch-optimized targets and active state indicators.
 */
export const PortalMobileNav: React.FC<PortalMobileNavProps> = ({
  activeSection,
  onSelectSection,
}) => {
  return (
    <nav
      aria-label="Mobile Navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-surface-lowest border-t border-default px-2 py-1 select-none shadow-lg transition-transform duration-200"
      style={{ paddingBottom: 'max(0.35rem, env(safe-area-inset-bottom))' }}
    >
      <div className="flex items-center justify-around gap-1 max-w-md mx-auto">
        {PORTAL_NAV_ITEMS.map((item) => {
          const isActive = activeSection === item.id;
          const Icon = item.icon;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectSection(item.id)}
              aria-label={item.label}
              className={`flex flex-col items-center justify-center flex-1 py-1 px-1 rounded-md transition-colors duration-100 cursor-pointer ${
                isActive
                  ? 'text-primary font-semibold'
                  : 'text-fg-muted hover:text-fg-primary'
              }`}
            >
              <div
                className={`flex h-6 w-6 items-center justify-center rounded-md border transition-colors duration-100 ${
                  isActive
                    ? 'bg-on-primary border-primary/40 text-primary'
                    : 'border-transparent text-fg-secondary hover:bg-surface-container'
                }`}
              >
                <Icon size={16} weight={isActive ? 'fill' : 'duotone'} />
              </div>

              <span
                className={`text-xs mt-0.5 tracking-tight truncate leading-tight ${
                  isActive ? 'text-primary font-semibold' : 'text-fg-muted'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
