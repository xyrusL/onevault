import type {
  ImportConflictMode,
  ImportSummary,
  UserPreferences,
} from '../types/settings.types';

const PREFERENCES_STORAGE_KEY = 'onevault.settings.preferences.v1';

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  autoLockMinutes: 15,
  clipboardClearSeconds: 30,
  defaultForwardTarget: '',
  backupReminderDays: 30,
  lastBackupAt: null,
  lastBackupCount: null,
  lastBackupFormat: null,
  lastImportAt: null,
  lastImportAdded: null,
  lastImportUpdated: null,
  lastImportSkipped: null,
  lastImportMode: null,
};

function readPreferences(): UserPreferences {
  try {
    const raw = localStorage.getItem(PREFERENCES_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_USER_PREFERENCES };
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    return {
      ...DEFAULT_USER_PREFERENCES,
      ...parsed,
    };
  } catch {
    return { ...DEFAULT_USER_PREFERENCES };
  }
}

function writePreferences(next: UserPreferences): void {
  try {
    localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(next));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('onevault-preferences-updated', { detail: next })
      );
    }
  } catch {
    // ignore storage errors
  }
}

export const preferencesService = {
  getPreferences(): UserPreferences {
    return readPreferences();
  },

  updatePreferences(patch: Partial<UserPreferences>): UserPreferences {
    const next: UserPreferences = {
      ...readPreferences(),
      ...patch,
    };
    writePreferences(next);
    return next;
  },

  recordBackupCompleted(count: number, format: UserPreferences['lastBackupFormat']): UserPreferences {
    return this.updatePreferences({
      lastBackupAt: new Date().toISOString(),
      lastBackupCount: count,
      lastBackupFormat: format,
    });
  },

  recordImportCompleted(summary: ImportSummary, mode: ImportConflictMode): UserPreferences {
    return this.updatePreferences({
      lastImportAt: new Date().toISOString(),
      lastImportAdded: summary.added,
      lastImportUpdated: summary.updated,
      lastImportSkipped: summary.skipped,
      lastImportMode: mode,
    });
  },
};
