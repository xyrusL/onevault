import { apiRequest } from '../../../shared/services/api-client.service';
import { authService } from '../../auth/services/auth.service';
import type {
  ActiveSession,
  AdminAccount,
  ImportConflictMode,
  ImportSummary,
  RecoveryKeyResult,
  ResetVaultScope,
  SiteConnectionInfo,
  UpdateAccountPayload,
  UpdateAccountResponse,
  VaultExportData,
  VaultStats,
} from '../types/settings.types';

interface SettingsCacheSnapshot {
  account: AdminAccount | null;
  stats: VaultStats | null;
  sessions: ActiveSession[] | null;
  connection: SiteConnectionInfo | null;
}

const CACHE_STORAGE_KEY = 'onevault.settings.cache.v1';

let memoryCache: SettingsCacheSnapshot | null = (() => {
  try {
    const raw = localStorage.getItem(CACHE_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as SettingsCacheSnapshot) : null;
  } catch {
    return null;
  }
})();

function persistCache(partial: Partial<SettingsCacheSnapshot>): void {
  memoryCache = {
    account: partial.account !== undefined ? partial.account : (memoryCache?.account ?? null),
    stats: partial.stats !== undefined ? partial.stats : (memoryCache?.stats ?? null),
    sessions: partial.sessions !== undefined ? partial.sessions : (memoryCache?.sessions ?? null),
    connection: partial.connection !== undefined ? partial.connection : (memoryCache?.connection ?? null),
  };
  try {
    localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(memoryCache));
  } catch {
    // Ignore storage quota errors
  }
}

export const settingsService = {
  getCachedAccount(): AdminAccount | null {
    return memoryCache?.account ?? null;
  },

  getCachedVaultStats(): VaultStats | null {
    return memoryCache?.stats ?? null;
  },

  getCachedSessions(): ActiveSession[] | null {
    return memoryCache?.sessions ?? null;
  },

  getCachedConnection(): SiteConnectionInfo | null {
    return memoryCache?.connection ?? null;
  },

  clearCache(): void {
    memoryCache = null;
    try {
      localStorage.removeItem(CACHE_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  },

  /** Fetch current authenticated administrator account profile */
  async getAccount(): Promise<AdminAccount> {
    const data = await apiRequest<AdminAccount>('/auth/account');
    persistCache({ account: data });
    return data;
  },

  /** Update administrator email and/or password with current password verification */
  async updateAccount(payload: UpdateAccountPayload): Promise<UpdateAccountResponse> {
    const res = await apiRequest<UpdateAccountResponse>('/auth/account', {
      method: 'PATCH',
      body: payload,
    });

    if (res.token && res.email) {
      authService.saveSession({
        token: res.token,
        email: res.email,
      });
    }

    if (res.email && memoryCache?.account) {
      persistCache({
        account: {
          ...memoryCache.account,
          email: res.email,
        },
      });
    }

    return res;
  },

  /** Verify current master password (used before sensitive plain exports) */
  async verifyMasterPassword(password: string): Promise<boolean> {
    const res = await apiRequest<{ verified: boolean }>('/credentials/passwords/verify-export', {
      method: 'POST',
      body: { password },
    });
    return Boolean(res?.verified);
  },

  /** List active sessions */
  async listSessions(): Promise<ActiveSession[]> {
    const list = await apiRequest<ActiveSession[]>('/auth/sessions');
    persistCache({ sessions: list });
    return list;
  },

  /** Sign out all sessions except the current device */
  async revokeOtherSessions(): Promise<{ revokedCount: number; sessions: ActiveSession[] }> {
    const res = await apiRequest<{ revokedCount: number; sessions: ActiveSession[] }>(
      '/auth/sessions/revoke-others',
      { method: 'POST' }
    );
    persistCache({ sessions: res.sessions });
    return res;
  },

  /** Revoke a specific session */
  async revokeSession(sessionId: string): Promise<void> {
    await apiRequest<{ success: boolean }>(`/auth/sessions/${encodeURIComponent(sessionId)}`, {
      method: 'DELETE',
    });
    if (memoryCache?.sessions) {
      persistCache({
        sessions: memoryCache.sessions.filter((s) => s.id !== sessionId),
      });
    }
  },

  /** Generate a new recovery key (verifies master password) */
  async generateRecoveryKey(currentPassword: string): Promise<RecoveryKeyResult> {
    const res = await apiRequest<RecoveryKeyResult>('/auth/recovery-key/generate', {
      method: 'POST',
      body: { currentPassword },
    });
    if (memoryCache?.account) {
      persistCache({
        account: {
          ...memoryCache.account,
          hasRecoveryKey: true,
        },
      });
    }
    return res;
  },

  /** Get stats breakdown of items across all collections */
  async getVaultStats(): Promise<VaultStats> {
    const data = await apiRequest<VaultStats>('/backup/stats');
    persistCache({ stats: data });
    return data;
  },

  /** Export the entire raw vault data payload from the server */
  async exportVaultData(): Promise<VaultExportData> {
    return apiRequest<VaultExportData>('/backup/export');
  },

  /** Submit vault collections to server for merge, skip, or replace */
  async importVaultData(
    data: VaultExportData,
    conflictMode: ImportConflictMode = 'merge'
  ): Promise<ImportSummary> {
    return apiRequest<ImportSummary>('/backup/import', {
      method: 'POST',
      body: { data, conflictMode },
    });
  },

  /** Danger zone: reset vault or selected collection scope */
  async resetVault(payload: {
    currentPassword: string;
    scope: ResetVaultScope;
    confirmText: string;
  }): Promise<{ deletedRecords: number; scope: ResetVaultScope }> {
    return apiRequest<{ deletedRecords: number; scope: ResetVaultScope }>('/backup/reset', {
      method: 'POST',
      body: payload,
    });
  },

  /** Lightweight zero-DB edge heartbeat to measure live site connection latency */
  async pingSiteConnection(): Promise<SiteConnectionInfo> {
    const started = performance.now();
    try {
      const res = await apiRequest<{
        status: string;
        timestamp: string;
        colo?: string;
        httpProtocol?: string;
      }>('/dashboard/ping');
      const info: SiteConnectionInfo = {
        status: 'online',
        latencyMs: Math.max(1, Math.round(performance.now() - started)),
        colo: res.colo || 'local',
        httpProtocol: res.httpProtocol || 'HTTP',
        checkedAt: res.timestamp || new Date().toISOString(),
      };
      persistCache({ connection: info });
      return info;
    } catch {
      const info: SiteConnectionInfo = {
        status: 'offline',
        latencyMs: null,
        colo: '—',
        httpProtocol: '—',
        checkedAt: new Date().toISOString(),
      };
      persistCache({ connection: info });
      return info;
    }
  },
};
