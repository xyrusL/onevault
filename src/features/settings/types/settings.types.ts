export type SettingsSectionId = 'account' | 'data-backup';

export interface AdminAccount {
  email: string;
  role: string;
  createdAt: string;
  passwordChangedAt?: string | null;
  hasRecoveryKey?: boolean;
  recoveryKeyHint?: string | null;
  recoveryKeyCreatedAt?: string | null;
}

export interface UpdateAccountPayload {
  currentPassword: string;
  newEmail?: string;
  newPassword?: string;
}

export interface UpdateAccountResponse {
  email: string;
  token: string;
  message: string;
}

export interface ActiveSession {
  id: string;
  deviceLabel: string;
  ipAddress: string | null;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

export interface RecoveryKeyResult {
  recoveryKey: string;
  hint: string;
  createdAt: string;
}

export interface VaultStats {
  passwordCredentials?: number;
  notes?: number;
  noteFolders?: number;
  twoFactorTokens?: number;
  mailAccounts?: number;
  mailSubdomains?: number;
  mailMessages?: number;
  customDomains?: number;
  domainDnsRecords?: number;
  domainsCount?: number;
  passkeys?: number;
  total: number;
  [key: string]: number | undefined;
}

export type BackupFormat = 'ovault' | 'json' | 'csv';
export type ImportConflictMode = 'merge' | 'skip' | 'replace';
export type ImportPresetId = 'auto' | 'chrome' | 'bitwarden' | '1password' | 'lastpass';
export type ResetVaultScope = 'all' | 'passwords' | 'mail' | 'notes' | 'two-factor';

export interface CollectionStats {
  added: number;
  updated: number;
  skipped: number;
}

export interface ImportSummary {
  added: number;
  updated: number;
  skipped: number;
  totalProcessed: number;
  breakdown: Record<string, CollectionStats>;
}

export interface VaultExportData {
  version: 2;
  app: 'OneVault';
  exportedAt: string;
  hostname?: string;
  counts: VaultStats;
  collections: Record<string, any[]>;
}

export interface ValidationDiagnostics {
  isValid: boolean;
  totalRecords: number;
  collectionCounts: Record<string, number>;
  warnings: string[];
  errors: string[];
}

export interface CollectionDiff {
  key: string;
  existingCount: number;
  incomingCount: number;
  newCount: number;
  newerCount: number;
  sameCount: number;
}

export interface ImportDiffSummary {
  collections: CollectionDiff[];
  totalNew: number;
  totalNewer: number;
  totalSame: number;
  totalChanges: number;
}

export type AutoLockMinutes = 0 | 5 | 15 | 30 | 60;
export type ClipboardClearSeconds = 0 | 15 | 30 | 60;
export type BackupReminderDays = 0 | 7 | 30 | 90;

export interface SiteConnectionInfo {
  status: 'online' | 'offline' | 'checking';
  latencyMs: number | null;
  colo: string;
  httpProtocol: string;
  checkedAt: string | null;
}

export interface UserPreferences {
  autoLockMinutes: AutoLockMinutes;
  clipboardClearSeconds: ClipboardClearSeconds;
  defaultForwardTarget: string;
  backupReminderDays: BackupReminderDays;
  lastBackupAt: string | null;
  lastBackupCount: number | null;
  lastBackupFormat: BackupFormat | null;
  lastImportAt: string | null;
  lastImportAdded: number | null;
  lastImportUpdated: number | null;
  lastImportSkipped: number | null;
  lastImportMode: ImportConflictMode | null;
}
