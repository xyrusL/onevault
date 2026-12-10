import {
  EnvelopeSimple,
  GearSix,
  Globe,
  Key,
  NotePencil,
  Password,
  SquaresFour,
} from '@phosphor-icons/react';
import { PortalNavItem } from '../types/portal-navigation.types';

export const PORTAL_NAV_ITEMS: PortalNavItem[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    icon: SquaresFour,
  },
  {
    id: 'mail',
    label: 'Mail',
    icon: EnvelopeSimple,
  },
  {
    id: 'domains',
    label: 'Domains',
    icon: Globe,
  },
  {
    id: 'two-factor',
    label: '2FA',
    icon: Key,
  },
  {
    id: 'passwords',
    label: 'Passwords',
    icon: Password,
  },
  {
    id: 'notes',
    label: 'Notes',
    icon: NotePencil,
  },
  {
    id: 'settings',
    label: 'Settings',
    icon: GearSix,
  },
];
