import type { PasswordCredential } from '../../passwords/types/passwords.types';
import { extractHostname } from '../../passwords/utils/password-strength.utils';
import type { TwoFactorCoverageGroup } from '../types/two-factor.types';

/**
 * Curated map of common domains/subdomains known to support TOTP 2FA.
 */
export const TWO_FACTOR_SUPPORTED_DOMAINS: Record<string, string> = {
  'accounts.google.com': 'Google',
  'google.com': 'Google',
  'mail.google.com': 'Google',
  'github.com': 'GitHub',
  'gitlab.com': 'GitLab',
  'bitbucket.org': 'Bitbucket',
  'cloudflare.com': 'Cloudflare',
  'dash.cloudflare.com': 'Cloudflare',
  'microsoft.com': 'Microsoft',
  'login.live.com': 'Microsoft',
  'login.microsoftonline.com': 'Microsoft',
  'apple.com': 'Apple',
  'icloud.com': 'iCloud',
  'amazon.com': 'Amazon',
  'aws.amazon.com': 'AWS',
  'console.aws.amazon.com': 'AWS',
  'discord.com': 'Discord',
  'slack.com': 'Slack',
  'stripe.com': 'Stripe',
  'dashboard.stripe.com': 'Stripe',
  'paypal.com': 'PayPal',
  'binance.com': 'Binance',
  'coinbase.com': 'Coinbase',
  'kraken.com': 'Kraken',
  'dropbox.com': 'Dropbox',
  'notion.so': 'Notion',
  'figma.com': 'Figma',
  'vercel.com': 'Vercel',
  'netlify.com': 'Netlify',
  'app.netlify.com': 'Netlify',
  'digitalocean.com': 'DigitalOcean',
  'cloud.digitalocean.com': 'DigitalOcean',
  'npmjs.com': 'npm',
  'docker.com': 'Docker',
  'hub.docker.com': 'Docker',
  'x.com': 'X (Twitter)',
  'twitter.com': 'X (Twitter)',
  'facebook.com': 'Facebook',
  'instagram.com': 'Instagram',
  'reddit.com': 'Reddit',
  'linkedin.com': 'LinkedIn',
  'steampowered.com': 'Steam',
  'store.steampowered.com': 'Steam',
  'twitch.tv': 'Twitch',
  'proton.me': 'Proton',
  'account.proton.me': 'Proton',
  'bitwarden.com': 'Bitwarden',
  'vault.bitwarden.com': 'Bitwarden',
  '1password.com': '1Password',
  'openai.com': 'OpenAI',
  'auth.openai.com': 'OpenAI',
  'chatgpt.com': 'OpenAI',
  'anthropic.com': 'Anthropic',
  'console.anthropic.com': 'Anthropic',
  'claude.ai': 'Claude',
  'shopify.com': 'Shopify',
  'zoom.us': 'Zoom',
  'porkbun.com': 'Porkbun',
  'namecheap.com': 'Namecheap',
  'godaddy.com': 'GoDaddy',
  'supabase.com': 'Supabase',
  'railway.app': 'Railway',
  'heroku.com': 'Heroku',
  'atlassian.com': 'Atlassian',
  'id.atlassian.com': 'Atlassian',
  'adobe.com': 'Adobe',
  'epicgames.com': 'Epic Games',
  'roblox.com': 'Roblox',
  'uber.com': 'Uber',
  'wise.com': 'Wise',
};

function findSupportedDisplayName(domain: string): string | null {
  if (!domain) return null;
  if (TWO_FACTOR_SUPPORTED_DOMAINS[domain]) {
    return TWO_FACTOR_SUPPORTED_DOMAINS[domain];
  }
  const parts = domain.split('.');
  if (parts.length > 2) {
    const apex = parts.slice(-2).join('.');
    if (TWO_FACTOR_SUPPORTED_DOMAINS[apex]) {
      return TWO_FACTOR_SUPPORTED_DOMAINS[apex];
    }
  }
  return null;
}

export function extractCredentialDomain(cred: PasswordCredential): string {
  const host = extractHostname(cred.websiteUrl || '');
  if (host) return host.replace(/^www\./, '').toLowerCase();
  const cleanSite = (cred.siteName || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9.-]/g, '');
  return cleanSite || 'other';
}

export function groupUnprotectedLogins(
  credentials: PasswordCredential[],
  validTokenIds: Set<string>
): {
  supported: TwoFactorCoverageGroup[];
  other: TwoFactorCoverageGroup[];
  protectedCount: number;
  totalCount: number;
} {
  let protectedCount = 0;
  const groupMap = new Map<string, TwoFactorCoverageGroup>();

  for (const cred of credentials) {
    const isProtected = Boolean(
      cred.linkedTwoFactorId && validTokenIds.has(cred.linkedTwoFactorId)
    );
    if (isProtected) {
      protectedCount++;
      continue;
    }

    const domain = extractCredentialDomain(cred);
    const supportedName = findSupportedDisplayName(domain);
    const existing = groupMap.get(domain);

    if (existing) {
      existing.credentials.push(cred);
    } else {
      groupMap.set(domain, {
        domain,
        displayName: supportedName || cred.siteName || domain,
        supports2fa: Boolean(supportedName),
        credentials: [cred],
      });
    }
  }

  const allGroups = Array.from(groupMap.values()).sort(
    (a, b) =>
      b.credentials.length - a.credentials.length ||
      a.domain.localeCompare(b.domain)
  );

  return {
    supported: allGroups.filter((g) => g.supports2fa),
    other: allGroups.filter((g) => !g.supports2fa),
    protectedCount,
    totalCount: credentials.length,
  };
}

export function suggestMatchingCredentials(
  issuer: string,
  label: string,
  credentials: PasswordCredential[],
  excludeLinked = false
): PasswordCredential[] {
  const normIssuer = issuer.trim().toLowerCase();
  const normLabel = label.trim().toLowerCase();
  const issuerTokens = normIssuer.split(/[^a-z0-9]+/).filter((t) => t.length >= 2);
  const labelUser = normLabel.split('@')[0] || '';

  const pool = excludeLinked
    ? credentials.filter((c) => !c.linkedTwoFactorId)
    : credentials;

  const scored = pool.map((cred) => {
    let score = 0;
    const site = (cred.siteName || '').toLowerCase();
    const host = extractCredentialDomain(cred);
    const user = (cred.username || '').toLowerCase();

    if (normIssuer) {
      if (site === normIssuer || host === normIssuer || host.startsWith(`${normIssuer}.`)) {
        score += 60;
      } else if (site.includes(normIssuer) || host.includes(normIssuer)) {
        score += 40;
      } else {
        for (const tok of issuerTokens) {
          if (site.includes(tok) || host.includes(tok)) {
            score += 20;
          }
        }
      }
    }

    if (normLabel && user) {
      if (user === normLabel) {
        score += 50;
      } else if (user.includes(normLabel) || normLabel.includes(user)) {
        score += 30;
      } else if (labelUser.length >= 3 && user.includes(labelUser)) {
        score += 15;
      }
    }

    if (!cred.linkedTwoFactorId) {
      score += 5;
    }

    return { cred, score };
  });

  scored.sort(
    (a, b) =>
      b.score - a.score ||
      a.cred.siteName.localeCompare(b.cred.siteName)
  );

  return scored.map((entry) => entry.cred);
}
