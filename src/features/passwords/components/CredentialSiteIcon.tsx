import React from 'react';
import { TwoFactorIssuerIcon } from '../../two-factor/components/TwoFactorIssuerIcon';
import {
  resolveIssuerTheme,
  type IssuerTheme,
} from '../../two-factor/utils/two-factor-icon.utils';
import {
  extractHostname,
  getAvatarLetter,
} from '../utils/password-strength.utils';

interface CredentialSiteIconProps {
  siteName: string;
  websiteUrl?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

const FALLBACK_PALETTES: IssuerTheme[] = [
  { bg: 'bg-emerald-500/12', border: 'border-emerald-500/25', text: 'text-emerald-400' },
  { bg: 'bg-sky-500/12', border: 'border-sky-500/25', text: 'text-sky-400' },
  { bg: 'bg-amber-500/12', border: 'border-amber-500/25', text: 'text-amber-400' },
  { bg: 'bg-violet-500/12', border: 'border-violet-500/25', text: 'text-violet-400' },
  { bg: 'bg-rose-500/12', border: 'border-rose-500/25', text: 'text-rose-400' },
  { bg: 'bg-cyan-500/12', border: 'border-cyan-500/25', text: 'text-cyan-400' },
  { bg: 'bg-orange-500/12', border: 'border-orange-500/25', text: 'text-orange-400' },
];

function resolveSiteTheme(identifier: string): IssuerTheme {
  const base = resolveIssuerTheme(identifier);
  // If resolveIssuerTheme returned its default indigo fallback, pick a deterministic tint per site
  if (base.bg === 'bg-indigo-500/10' && !identifier.toLowerCase().includes('disc') && !identifier.toLowerCase().includes('slack')) {
    let hash = 0;
    for (let i = 0; i < identifier.length; i++) {
      hash = (hash * 31 + identifier.charCodeAt(i)) >>> 0;
    }
    return FALLBACK_PALETTES[hash % FALLBACK_PALETTES.length];
  }
  return base;
}

export const CredentialSiteIcon: React.FC<CredentialSiteIconProps> = ({
  siteName,
  websiteUrl = '',
  size = 'md',
}) => {
  const host = extractHostname(websiteUrl);
  const identifier = siteName.trim() || host || 'Vault';
  const theme = resolveSiteTheme(identifier);
  const letter = getAvatarLetter(siteName, websiteUrl);

  const boxSize =
    size === 'xs'
      ? 'w-6 h-6'
      : size === 'sm'
        ? 'w-7 h-7'
        : size === 'lg'
          ? 'w-9 h-9'
          : 'w-8 h-8';

  const iconSize = size === 'xs' ? 'sm' : size;

  return (
    <span
      className={`${boxSize} rounded-md border flex items-center justify-center shrink-0 ${theme.bg} ${theme.border} ${theme.text}`}
    >
      <TwoFactorIssuerIcon
        issuer={identifier}
        size={iconSize}
        fallbackLetter={letter}
      />
    </span>
  );
};
