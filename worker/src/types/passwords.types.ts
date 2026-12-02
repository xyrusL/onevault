export interface PasswordCredentialRecord {
  id: string;
  site_name: string;
  website_url: string;
  username: string;
  password: string;
  notes: string;
  linked_two_factor_id: string | null;
  is_favorite: number;
  created_at: string;
  updated_at: string;
}

export interface PasswordCredentialDto {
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

export interface CreatePasswordInput {
  siteName: string;
  websiteUrl?: string;
  username?: string;
  password: string;
  notes?: string;
  linkedTwoFactorId?: string | null;
  isFavorite?: boolean;
}

export interface UpdatePasswordInput {
  siteName?: string;
  websiteUrl?: string;
  username?: string;
  password?: string;
  notes?: string;
  linkedTwoFactorId?: string | null;
  isFavorite?: boolean;
}

export type DuplicateImportMode = 'skip' | 'overwrite';

export interface BulkImportPasswordsInput {
  items: CreatePasswordInput[];
  duplicateMode?: DuplicateImportMode;
}

export interface BulkImportPasswordsResult {
  added: number;
  updated: number;
  skipped: number;
  total: number;
}
