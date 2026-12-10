/** Sentinel shown in the UI when an address routes internally to OneVault storage (D1) rather than an external email. */
export const NO_FORWARD = 'Vault';

export const isVaultDestination = (target?: string | null): boolean =>
  !target || target === 'Vault' || target === 'None';

export interface MailAccountItem {
  id: string;
  localPart: string;
  domain: string;
  email: string;
  /** `NO_FORWARD` when not forwarding */
  forwardTo: string;
  note: string;
  createdAt: string;
  createdDate: string;
  createdTime: string;
}

export interface CreateMailPayload {
  localPart: string;
  domain: string;
  forwardTo: string;
  note?: string;
}

export interface UpdateMailPayload {
  forwardTo: string;
  note: string;
}

export interface MailDomain {
  id: string;
  name: string;
  status: string;
}

export interface ForwardTarget {
  email: string;
  verified: boolean;
}

export interface CreateSubdomainPayload {
  rootDomain: string;
  subdomain: string;
}

export interface CreatedSubdomainItem {
  id: string;
  zoneId: string;
  rootDomain: string;
  subdomain: string;
  fullDomain: string;
  dnsStatus: string;
  createdAt: string;
}

export type MailViewMode = 'folders' | 'aliases' | 'activity';

export type MailActivityTypeFilter =
  | 'all'
  | 'login-code'
  | 'security-alert'
  | 'order'
  | 'marketing';

export type MailTimeRangeFilter = 'all' | '24h' | '7d' | '30d';

export interface MailAliasControl {
  paused: boolean;
  blockedSenders: string[];
  expiresAt: string | null;
}

export type MailSortColumn = 'alias' | 'folder' | 'lastMail' | 'volume' | 'status';
export type MailSortDirection = 'asc' | 'desc';

export interface MailFolderInfo {
  fullDomain: string;
  rootDomain: string;
  subdomainPart: string | null;
  isRoot: boolean;
  totalEmails: number;
}

export type ServiceBadgeStyle = 'icon' | 'both' | 'name';

export type MailSortOrder = 'newest' | 'oldest' | 'email-asc' | 'email-desc';

export type MailStatusFilter = 'all' | 'active' | 'forwarding' | 'vault' | 'paused' | 'dormant' | 'attention';
export type MailActivityFilter = 'all' | 'with-activity' | 'no-activity';

export interface MailFilterState {
  status: MailStatusFilter;
  activity: MailActivityFilter;
  domains: string[];
  services: string[];
}

export const DEFAULT_MAIL_FILTERS: MailFilterState = {
  status: 'all',
  activity: 'all',
  domains: [],
  services: [],
};

