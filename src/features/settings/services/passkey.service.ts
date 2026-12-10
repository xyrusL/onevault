import {
  browserSupportsWebAuthn,
  startAuthentication,
  startRegistration,
} from '@simplewebauthn/browser';
import type {
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/browser';
import { apiRequest } from '../../../shared/services/api-client.service';
import { authService } from '../../auth/services/auth.service';
import type { AuthSession } from '../../auth/types/auth.types';
import type { PasskeyItem, PasskeyStatusResponse } from '../types/passkey.types';

const PASSKEYS_CACHE_KEY = 'onevault.passkeys.cache.v1';

let passkeysMemoryCache: PasskeyItem[] | null = (() => {
  try {
    const raw = localStorage.getItem(PASSKEYS_CACHE_KEY);
    return raw ? (JSON.parse(raw) as PasskeyItem[]) : null;
  } catch {
    return null;
  }
})();

function persistPasskeysCache(items: PasskeyItem[]): void {
  passkeysMemoryCache = items;
  try {
    localStorage.setItem(PASSKEYS_CACHE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

export const passkeyService = {
  getCachedPasskeys(): PasskeyItem[] | null {
    return passkeysMemoryCache;
  },

  setCachedPasskeys(items: PasskeyItem[]): void {
    persistPasskeysCache(items);
  },

  /**
   * Check if the current browser and platform support WebAuthn
   */
  isSupported(): boolean {
    if (typeof window === 'undefined') return false;
    return typeof window.PublicKeyCredential !== 'undefined' && browserSupportsWebAuthn();
  },

  /**
   * Check if any passkey is enrolled in system (public endpoint)
   */
  async checkStatus(): Promise<PasskeyStatusResponse> {
    try {
      return await apiRequest<PasskeyStatusResponse>('/auth/passkey/status', {
        method: 'GET',
        auth: false,
      });
    } catch {
      return { hasPasskeys: false };
    }
  },

  /**
   * Fetch all registered passkeys for current authenticated user
   */
  async listPasskeys(): Promise<PasskeyItem[]> {
    const items = await apiRequest<PasskeyItem[]>('/auth/passkey/list', {
      method: 'GET',
    });
    persistPasskeysCache(items);
    return items;
  },

  /**
   * Register a new passkey using browser biometric or security key
   */
  async registerPasskey(name?: string): Promise<PasskeyItem> {
    if (!this.isSupported()) {
      throw new Error('WebAuthn / Passkeys are not supported by this browser or environment.');
    }

    // 1. Request registration options from the worker
    const options = await apiRequest<PublicKeyCredentialCreationOptionsJSON>(
      '/auth/passkey/register-options',
      {
        method: 'POST',
      }
    );

    // 2. Invoke browser / operating system authenticator prompt
    const credential = await startRegistration({ optionsJSON: options });

    // 3. Verify and store credential on server
    const result = await apiRequest<PasskeyItem>('/auth/passkey/register-verify', {
      method: 'POST',
      body: {
        response: credential,
        name: name?.trim() || undefined,
      },
    });

    return result;
  },

  /**
   * Rename a passkey
   */
  async renamePasskey(credentialId: string, name: string): Promise<PasskeyItem> {
    const updated = await apiRequest<PasskeyItem>(`/auth/passkey/${encodeURIComponent(credentialId)}`, {
      method: 'PATCH',
      body: { name },
    });
    if (passkeysMemoryCache) {
      persistPasskeysCache(
        passkeysMemoryCache.map((p) => (p.id === credentialId ? updated : p))
      );
    }
    return updated;
  },

  /**
   * Delete / Revoke a passkey
   */
  async deletePasskey(credentialId: string): Promise<void> {
    await apiRequest<{ success: boolean }>(`/auth/passkey/${credentialId}`, {
      method: 'DELETE',
    });
    if (passkeysMemoryCache) {
      persistPasskeysCache(passkeysMemoryCache.filter((p) => p.id !== credentialId));
    }
  },

  /**
   * Passwordless sign-in using an enrolled passkey
   */
  async signInWithPasskey(): Promise<AuthSession> {
    if (!this.isSupported()) {
      throw new Error('WebAuthn / Passkeys are not supported on this browser.');
    }

    // 1. Request authentication options from the worker
    const options = await apiRequest<PublicKeyCredentialRequestOptionsJSON>(
      '/auth/passkey/login-options',
      {
        method: 'POST',
        auth: false,
      }
    );

    // 2. Prompt user to select passkey and authenticate with biometric / PIN / key
    const assertion = await startAuthentication({ optionsJSON: options });

    // 3. Send assertion to server for verification
    const session = await apiRequest<AuthSession>('/auth/passkey/login-verify', {
      method: 'POST',
      body: {
        response: assertion,
      },
      auth: false,
    });

    // 4. Save session token
    authService.saveSession(session);
    return session;
  },
};
