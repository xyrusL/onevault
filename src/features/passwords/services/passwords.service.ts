import { apiClient, apiRequest } from '../../../shared/services/api-client.service';
import type {
  BulkImportResult,
  CreatePasswordPayload,
  DuplicateMode,
  ParsedImportCredential,
  PasswordCredential,
  UpdatePasswordPayload,
} from '../types/passwords.types';

const CACHE_STORAGE_KEY = 'onevault.passwords.cache.v1';

let memoryCache: PasswordCredential[] | null = (() => {
  try {
    const raw = localStorage.getItem(CACHE_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as PasswordCredential[]) : null;
  } catch {
    return null;
  }
})();

function persistCache(items: PasswordCredential[]) {
  memoryCache = items;
  try {
    localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

export const passwordsService = {
  /** Returns last known D1 credentials synchronously so UI renders without flashing. */
  getCached(): PasswordCredential[] | null {
    return memoryCache;
  },

  /** Fetches all credentials from `onevault-storage` D1 via `/api/credentials/passwords`. */
  async list(): Promise<PasswordCredential[]> {
    const items = await apiRequest<PasswordCredential[]>('/credentials/passwords');
    persistCache(items);
    return items;
  },

  /** Creates a new credential in D1 via `POST /api/credentials/passwords`. */
  async create(payload: CreatePasswordPayload): Promise<PasswordCredential> {
    const created = await apiRequest<PasswordCredential>('/credentials/passwords', {
      method: 'POST',
      body: payload,
    });
    persistCache([created, ...(memoryCache ?? [])]);
    return created;
  },

  /**
   * Optimistically updates a credential in memory/localStorage and enqueues
   * a debounced Local-First PATCH write via `apiClient.syncPatch()`.
   */
  async update(id: string, payload: UpdatePasswordPayload): Promise<PasswordCredential> {
    const current = memoryCache ?? [];
    const existing = current.find((item) => item.id === id);
    const updated: PasswordCredential = existing
      ? { ...existing, ...payload, updatedAt: new Date().toISOString() }
      : ({} as PasswordCredential);

    if (existing) {
      persistCache(current.map((item) => (item.id === id ? updated : item)));
    }

    await apiClient.syncPatch<PasswordCredential>(
      `/credentials/passwords/${encodeURIComponent(id)}`,
      payload,
      `password_${id}`,
      updated
    );
    return updated;
  },

  async toggleFavorite(credential: PasswordCredential): Promise<PasswordCredential> {
    return this.update(credential.id, { isFavorite: !credential.isFavorite });
  },

  async remove(id: string): Promise<void> {
    await apiRequest<void>(`/credentials/passwords/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (memoryCache) {
      persistCache(memoryCache.filter((item) => item.id !== id));
    }
  },

  async bulkImport(
    items: ParsedImportCredential[],
    duplicateMode: DuplicateMode
  ): Promise<BulkImportResult> {
    const result = await apiRequest<BulkImportResult>('/credentials/passwords/import', {
      method: 'POST',
      body: { items, duplicateMode },
    });
    await this.list();
    return result;
  },

  async verifyExportPassword(password: string): Promise<boolean> {
    const res = await apiRequest<{ verified: boolean }>('/credentials/passwords/verify-export', {
      method: 'POST',
      body: { password },
    });
    return Boolean(res?.verified);
  },
};
