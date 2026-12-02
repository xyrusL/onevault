import React from 'react';
import {
  EnvelopeSimple,
  Globe,
  Key,
  Lightning,
  NotePencil,
} from '@phosphor-icons/react';
import type { PortalSectionId } from '../../../shared/layouts/portal-layout';

interface QuickActionsLaunchpadProps {
  onNavigate?: (section: PortalSectionId) => void;
}

export const QuickActionsLaunchpad: React.FC<QuickActionsLaunchpadProps> = ({
  onNavigate,
}) => {
  const actions = [
    {
      label: 'New Email Alias',
      mobileLabel: 'New Email',
      description: 'Create Cloudflare routing rule',
      icon: <EnvelopeSimple size={16} weight="duotone" className="text-secondary" />,
      section: 'mail' as const,
      hoverClass: 'hover:border-secondary hover:bg-surface-high',
    },
    {
      label: 'Add Credential',
      mobileLabel: 'Credentials',
      description: 'Save password or 2FA token',
      icon: <Key size={16} weight="duotone" className="text-tertiary" />,
      section: 'passwords' as const,
      hoverClass: 'hover:border-tertiary hover:bg-surface-high',
    },
    {
      label: 'New Encrypted Note',
      mobileLabel: 'New Note',
      description: 'Rich-text note with checklists',
      icon: <NotePencil size={16} weight="duotone" className="text-primary" />,
      section: 'notes' as const,
      hoverClass: 'hover:border-primary hover:bg-surface-high',
    },
    {
      label: 'Domain Manager',
      mobileLabel: 'Domains',
      description: 'Manage DNS records & subdomains',
      icon: <Globe size={16} weight="duotone" className="text-primary" />,
      section: 'domains' as const,
      hoverClass: 'hover:border-primary hover:bg-surface-high',
    },
  ];

  return (
    <section
      aria-label="Quick Actions Launchpad"
      className="bg-surface-low border border-default rounded-lg p-3 sm:p-3.5 flex flex-col gap-2 sm:gap-2.5"
    >
      <header className="flex items-center gap-2">
        <Lightning size={15} weight="fill" className="text-tertiary" />
        <h2 className="font-display text-md font-semibold text-fg-primary">
          Quick Actions Launchpad
        </h2>
      </header>

      <div className="grid grid-cols-4 sm:grid-cols-2 lg:grid-cols-4 gap-1.5 sm:gap-2.5 items-stretch">
        {actions.map((act) => (
          <button
            key={act.label}
            type="button"
            onClick={() => onNavigate?.(act.section)}
            className={`bg-surface-container border border-default rounded-md p-2 sm:p-2.5 flex flex-col sm:flex-row items-center justify-center sm:justify-start gap-1.5 sm:gap-2.5 text-center sm:text-left transition-colors duration-100 cursor-pointer min-w-0 ${act.hoverClass}`}
          >
            <span className="w-8 h-8 rounded-md bg-surface-lowest border border-default flex items-center justify-center shrink-0">
              {act.icon}
            </span>
            <div className="min-w-0 w-full flex flex-col gap-0.5">
              <span className="sm:hidden text-xs font-semibold text-fg-primary truncate leading-tight">
                {act.mobileLabel}
              </span>
              <span className="hidden sm:block text-sm font-semibold text-fg-primary truncate">
                {act.label}
              </span>
              <span className="hidden sm:block text-xs text-fg-secondary truncate">
                {act.description}
              </span>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
};
