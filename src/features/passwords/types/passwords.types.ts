export type PasswordTabId = 'all' | '2fa' | 'reused' | 'fav';

export type PasswordSortField = 'siteName' | 'username' | 'health' | 'updatedAt';

export type SortDirection = 'asc' | 'desc';

export type PasswordStrengthLevel = 'strong' | 'reused' | 'weak';

export type ImportSourceFormat =
  | 'auto'
  | 'google'
  | 'chrome'
  | 'edge'
  | 'firefox'
  | '1password'
  | 'bitwarden'
  | 'icloud'
  | 'keepass'
  | 'ovault';

export type ExportFormat =
  | 'ovault'
  | 'edge-csv'
  | 'chrome-csv'
  | 'google-csv'
  | 'firefox-csv'
  | '1password-csv'
  | 'bitwarden-json'
  | 'bitwarden-csv'
  | 'icloud-csv'
  | 'keepass-csv';

export type DuplicateMode = 'skip' | 'overwrite';

export interface PasswordCredential {
  id: string;
  siteName: string;
  websiteUrl: string;
  username: string;
  password: string;
  notes: string;
  linkedTwoFactorId: string | null;
  isFavorite: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreatePasswordPayload {
  siteName: string;
  websiteUrl?: string;
  username?: string;
  password: string;
  notes?: string;
  linkedTwoFactorId?: string | null;
  isFavorite?: boolean;
}

export interface UpdatePasswordPayload {
  siteName?: string;
  websiteUrl?: string;
  username?: string;
  password?: string;
  notes?: string;
  linkedTwoFactorId?: string | null;
  isFavorite?: boolean;
}

export interface PasswordStrengthInfo {
  level: PasswordStrengthLevel;
  label: string;
  reason: string;
  entropyBits: number;
  reuseCount: number;
}

export interface VaultHealthSummary {
  total: number;
  strong: number;
  reused: number;
  weak: number;
  healthPercent: number;
  actionableCount: number;
}

export type PasswordGeneratorMode = 'random' | 'passphrase';

export interface PasswordGeneratorOptions {
  length: number;
  uppercase: boolean;
  lowercase: boolean;
  numbers: boolean;
  symbols: boolean;
}

export interface PassphraseGeneratorOptions {
  wordCount: number;
  capitalize: boolean;
  includeNumber: boolean;
  separator: '-' | '.' | '_' | '@' | '';
}

export interface ParsedImportCredential {
  siteName: string;
  websiteUrl: string;
  username: string;
  password: string;
  notes: string;
}

export interface BulkImportResult {
  added: number;
  updated: number;
  skipped: number;
  total: number;
}
