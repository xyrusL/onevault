import { Icon } from '@phosphor-icons/react';

export type PortalSectionId =
  | 'dashboard'
  | 'mail'
  | 'domains'
  | 'tmail'
  | 'two-factor'
  | 'passwords'
  | 'notes'
  | 'settings';

export interface PortalNavItem {
  id: PortalSectionId;
  label: string;
  icon: Icon;
}
