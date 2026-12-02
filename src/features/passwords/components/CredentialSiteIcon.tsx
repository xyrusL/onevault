import React from 'react';
import { TwoFactorIssuerIcon } from '../../two-factor/components/TwoFactorIssuerIcon';
import { resolveIssuerTheme } from '../../two-factor/utils/two-factor-icon.utils';
import { extractHostname } from '../utils/password-strength.utils';

interface CredentialSiteIconProps {
  siteName: string;
  websiteUrl?: string;
  size?: 'sm' | 'md' | 'lg';
}

export const CredentialSiteIcon: React.FC<CredentialSiteIconProps> = ({
  siteName,
  websiteUrl = '',
  size = 'md',
}) => {
  const host = extractHostname(websiteUrl);
  const identifier = siteName.trim() || host || 'Vault';
  const theme = resolveIssuerTheme(identifier);

  const boxSize =
    size === 'sm' ? 'w-7 h-7' : size === 'lg' ? 'w-9 h-9' : 'w-8 h-8';

  return (
    <span
      className={`${boxSize} rounded-md border flex items-center justify-center shrink-0 ${theme.bg} ${theme.border} ${theme.text}`}
    >
      <TwoFactorIssuerIcon issuer={identifier} size={size} />
    </span>
  );
};
