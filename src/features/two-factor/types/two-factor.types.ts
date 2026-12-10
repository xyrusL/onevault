import type { PasswordCredential } from '../../passwords/types/passwords.types';

export type TwoFactorInputMethod = 'qr-image' | 'camera' | 'manual-url';

export interface TwoFactorTokenItem {
  id: string;
  issuer: string;
  label: string;
  secret: string;
  algorithm: 'SHA1' | 'SHA256' | 'SHA512';
  digits: number;
  period: number;
  otpauthUri: string;
  createdDate: string;
  createdTime: string;
  createdAt?: string;
}

export interface CreateTwoFactorPayload {
  issuer: string;
  label: string;
  secret: string;
  algorithm: 'SHA1' | 'SHA256' | 'SHA512';
  digits: number;
  period: number;
  otpauthUri: string;
}

export interface LiveTotpCode {
  formattedCode: string;
  rawCode: string;
  nextFormattedCode: string;
  nextRawCode: string;
  remainingSeconds: number;
  progressPercent: number;
}

export interface TwoFactorTokenMeta {
  pinned?: boolean;
  lastUsedAt?: string | null;
  recoveryCodes?: string;
  note?: string;
  issuerOverride?: string;
  labelOverride?: string;
}

export interface TwoFactorSettings {
  hideCodesUntilClicked: boolean;
}

export type TwoFactorFilterTab = 'all' | 'pinned' | 'unlinked';

export type TwoFactorViewMode = 'grid' | 'list';

export interface ClockSyncStatus {
  state: 'checking' | 'synced' | 'drifted' | 'unknown';
  driftSeconds: number;
}

export interface TwoFactorCoverageGroup {
  domain: string;
  displayName: string;
  supports2fa: boolean;
  credentials: PasswordCredential[];
}

export interface ParsedImportToken {
  issuer: string;
  label: string;
  secret: string;
  algorithm: 'SHA1' | 'SHA256' | 'SHA512';
  digits: number;
  period: number;
  otpauthUri: string;
  note?: string;
}
