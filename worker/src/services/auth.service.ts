import { HttpError } from '../lib/http-error';
import type { Env } from '../types/env.types';

const encoder = new TextEncoder();
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

interface SessionPayload {
  email: string;
  exp: number;
  iat?: number;
  jti?: string;
}

function toBase64Url(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let bin = '';
  for (const b of arr) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(value: string): Uint8Array {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(padded + '='.repeat((4 - (padded.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

async function hmacKey(secret: string, usage: 'sign' | 'verify') {
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    [usage]
  );
}

/** Constant-time string comparison via HMAC of both values. */
async function safeEqual(a: string, b: string, secret: string): Promise<boolean> {
  const key = await hmacKey(secret, 'sign');
  const [ha, hb] = await Promise.all([
    crypto.subtle.sign('HMAC', key, encoder.encode(a)),
    crypto.subtle.sign('HMAC', key, encoder.encode(b)),
  ]);
  const va = new Uint8Array(ha);
  const vb = new Uint8Array(hb);
  let diff = 0;
  for (let i = 0; i < va.length; i++) diff |= va[i] ^ vb[i];
  return diff === 0;
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(text));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function getSessionSecret(env: Env): string {
  return env.SESSION_SECRET || 'onevault-auth-salt';
}

function summarizeSessionDevice(ua?: string): string {
  if (!ua) return 'Browser session';
  let os = 'Desktop';
  if (/Windows/i.test(ua)) os = 'Windows PC';
  else if (/Macintosh|Mac OS X/i.test(ua)) os = 'Mac';
  else if (/iPhone/i.test(ua)) os = 'iPhone';
  else if (/iPad/i.test(ua)) os = 'iPad';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/Linux/i.test(ua)) os = 'Linux';

  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = 'Safari';

  return `${os} (${browser})`;
}

function generateRecoveryKeyCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(20);
  crypto.getRandomValues(bytes);
  const chars = Array.from(bytes, (b) => alphabet[b % alphabet.length]);
  const groups: string[] = [];
  for (let i = 0; i < chars.length; i += 4) {
    groups.push(chars.slice(i, i + 4).join(''));
  }
  return `OVLT-${groups.join('-')}`;
}

function normalizeRecoveryKey(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

const revokedJtiCache = new Set<string>();

export interface AdminSessionDto {
  id: string;
  deviceLabel: string;
  ipAddress: string | null;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

export const authService = {
  async ensureSecuritySchema(env: Env): Promise<void> {
    if (!env.DB) return;
    try {
      await env.DB.prepare(
        `CREATE TABLE IF NOT EXISTS admin_security_meta (
          id                       TEXT PRIMARY KEY,
          password_changed_at      TEXT,
          recovery_key_hash        TEXT,
          recovery_key_hint        TEXT,
          recovery_key_created_at  TEXT,
          updated_at               TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
        )`
      ).run();
      await env.DB.prepare(
        `CREATE TABLE IF NOT EXISTS admin_sessions (
          id            TEXT PRIMARY KEY,
          email         TEXT NOT NULL,
          user_agent    TEXT,
          device_label  TEXT NOT NULL,
          ip_address    TEXT,
          created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
          last_seen_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
          expires_at    TEXT NOT NULL,
          revoked_at    TEXT
        )`
      ).run();
    } catch {
      // ignore lazy schema check errors
    }
  },
  async verifyCredentials(env: Env, email: string, password: string) {
    const normalizedEmail = email.trim().toLowerCase();
    const sessionSecret = getSessionSecret(env);

    // 1. Check D1 admin_users database table
    if (env.DB) {
      try {
        const user = await env.DB.prepare(
          'SELECT password_hash FROM admin_users WHERE lower(email) = ?'
        )
          .bind(normalizedEmail)
          .first<{ password_hash: string }>();

        if (user && user.password_hash) {
          const hashedInput = await sha256Hex(password);
          const isHashMatch = await safeEqual(user.password_hash, hashedInput, sessionSecret);
          const isPlainMatch = await safeEqual(user.password_hash, password, sessionSecret);
          if (isHashMatch || isPlainMatch) {
            return true;
          }
          return false;
        }
      } catch (err) {
        console.warn('D1 auth query failed or table not found:', err);
      }
    }

    // 2. Fallback to env variables (ADMIN_EMAIL & ADMIN_PASSWORD) - only for initial bootstrap if DB is empty
    if (env.ADMIN_EMAIL && env.ADMIN_PASSWORD) {
      if (env.DB) {
        const count = await env.DB.prepare('SELECT count(*) as c FROM admin_users')
          .first<{ c: number }>()
          .catch(() => null);
        if (count && count.c > 0) {
          return false;
        }
      }

      const emailOk = await safeEqual(
        normalizedEmail,
        env.ADMIN_EMAIL.trim().toLowerCase(),
        sessionSecret
      );
      const passOk = await safeEqual(password, env.ADMIN_PASSWORD, sessionSecret);
      return emailOk && passOk;
    }

    return false;
  },

  async createToken(
    env: Env,
    email: string,
    meta?: { userAgent?: string; ip?: string }
  ): Promise<string> {
    const nowSec = Math.floor(Date.now() / 1000);
    const expSec = nowSec + SESSION_TTL_SECONDS;
    const jti = crypto.randomUUID().slice(0, 12);
    const payload: SessionPayload = {
      email,
      iat: nowSec,
      exp: expSec,
      jti,
    };
    const body = toBase64Url(encoder.encode(JSON.stringify(payload)));
    const key = await hmacKey(getSessionSecret(env), 'sign');
    const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(body));

    if (env.DB) {
      await this.ensureSecuritySchema(env);
      const nowIso = new Date(nowSec * 1000).toISOString();
      const expiresIso = new Date(expSec * 1000).toISOString();
      const deviceLabel = summarizeSessionDevice(meta?.userAgent);
      await env.DB.prepare(
        `INSERT OR REPLACE INTO admin_sessions (id, email, user_agent, device_label, ip_address, created_at, last_seen_at, expires_at, revoked_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL)`
      )
        .bind(
          jti,
          email.trim().toLowerCase(),
          meta?.userAgent || null,
          deviceLabel,
          meta?.ip || null,
          nowIso,
          nowIso,
          expiresIso
        )
        .run()
        .catch(() => {});
    }

    return `${body}.${toBase64Url(sig)}`;
  },

  async verifyToken(env: Env, token: string): Promise<SessionPayload | null> {
    const [body, sig] = token.split('.');
    if (!body || !sig) return null;

    try {
      const key = await hmacKey(getSessionSecret(env), 'verify');
      const valid = await crypto.subtle.verify(
        'HMAC',
        key,
        fromBase64Url(sig),
        encoder.encode(body)
      );
      if (!valid) return null;

      const payload = JSON.parse(
        new TextDecoder().decode(fromBase64Url(body))
      ) as SessionPayload;
      if (payload.exp < Math.floor(Date.now() / 1000)) return null;

      if (payload.jti) {
        if (revokedJtiCache.has(payload.jti)) return null;
        if (env.DB) {
          const row = await env.DB.prepare(
            `SELECT revoked_at FROM admin_sessions WHERE id = ?`
          )
            .bind(payload.jti)
            .first<{ revoked_at: string | null }>()
            .catch(() => null);
          if (row && row.revoked_at) {
            revokedJtiCache.add(payload.jti);
            return null;
          }
        }
      }

      return payload;
    } catch {
      return null;
    }
  },

  async getAccount(env: Env, currentEmail: string) {
    let email = currentEmail;
    let role = 'admin';
    let createdAt = new Date().toISOString();
    let passwordChangedAt: string | null = null;
    let hasRecoveryKey = false;
    let recoveryKeyHint: string | null = null;
    let recoveryKeyCreatedAt: string | null = null;

    if (env.DB) {
      await this.ensureSecuritySchema(env);
      const user = await env.DB.prepare(
        'SELECT id, email, role, created_at FROM admin_users LIMIT 1'
      ).first<{ id: string; email: string; role: string; created_at: string }>();

      if (user) {
        email = user.email;
        role = user.role;
        createdAt = user.created_at;
      }

      const meta = await env.DB.prepare(
        `SELECT password_changed_at, recovery_key_hash, recovery_key_hint, recovery_key_created_at
         FROM admin_security_meta WHERE id = 'default'`
      )
        .first<{
          password_changed_at: string | null;
          recovery_key_hash: string | null;
          recovery_key_hint: string | null;
          recovery_key_created_at: string | null;
        }>()
        .catch(() => null);

      if (meta) {
        passwordChangedAt = meta.password_changed_at;
        hasRecoveryKey = Boolean(meta.recovery_key_hash);
        recoveryKeyHint = meta.recovery_key_hint;
        recoveryKeyCreatedAt = meta.recovery_key_created_at;
      }
    }

    return {
      email,
      role,
      createdAt,
      passwordChangedAt: passwordChangedAt || createdAt,
      hasRecoveryKey,
      recoveryKeyHint,
      recoveryKeyCreatedAt,
    };
  },

  async updateAccount(
    env: Env,
    currentEmail: string,
    payload: {
      currentPassword: string;
      newEmail?: string;
      newPassword?: string;
      userAgent?: string;
      ip?: string;
    }
  ) {
    if (!payload.currentPassword) {
      throw new HttpError(400, 'Current password is required to verify identity.');
    }

    const isCurrentOk = await this.verifyCredentials(env, currentEmail, payload.currentPassword);
    if (!isCurrentOk) {
      throw new HttpError(401, 'Current password is incorrect.');
    }

    const updatedEmail = payload.newEmail
      ? payload.newEmail.trim().toLowerCase()
      : currentEmail.trim().toLowerCase();

    if (env.DB) {
      await this.ensureSecuritySchema(env);

      // Check if newEmail is already taken by another account
      if (payload.newEmail && payload.newEmail.toLowerCase() !== currentEmail.toLowerCase()) {
        const existing = await env.DB.prepare(
          'SELECT id FROM admin_users WHERE lower(email) = ? AND lower(email) != ?'
        )
          .bind(updatedEmail, currentEmail.toLowerCase())
          .first();
        if (existing) {
          throw new HttpError(409, 'An account with that email already exists.');
        }
      }

      // Find user by email or fallback to first admin account (usr_admin_default)
      const targetUser = await env.DB.prepare(
        'SELECT id FROM admin_users WHERE lower(email) = ? LIMIT 1'
      )
        .bind(currentEmail.toLowerCase())
        .first<{ id: string }>();

      const targetId = targetUser?.id || 'usr_admin_default';

      if (payload.newPassword) {
        const newHash = await sha256Hex(payload.newPassword);
        const updateRes = await env.DB.prepare(
          'UPDATE admin_users SET email = ?, password_hash = ? WHERE id = ?'
        )
          .bind(updatedEmail, newHash, targetId)
          .run();

        if (!updateRes.meta.changes) {
          await env.DB.prepare(
            'INSERT INTO admin_users (id, email, password_hash, role) VALUES (?, ?, ?, ?)'
          )
            .bind(targetId, updatedEmail, newHash, 'admin')
            .run();
        }

        const nowIso = new Date().toISOString();
        await env.DB.prepare(
          `INSERT INTO admin_security_meta (id, password_changed_at, updated_at)
           VALUES ('default', ?, ?)
           ON CONFLICT(id) DO UPDATE SET password_changed_at = excluded.password_changed_at, updated_at = excluded.updated_at`
        )
          .bind(nowIso, nowIso)
          .run()
          .catch(() => {});
      } else if (payload.newEmail) {
        const updateRes = await env.DB.prepare(
          'UPDATE admin_users SET email = ? WHERE id = ?'
        )
          .bind(updatedEmail, targetId)
          .run();

        if (!updateRes.meta.changes) {
          const currentHash = await sha256Hex(payload.currentPassword);
          await env.DB.prepare(
            'INSERT INTO admin_users (id, email, password_hash, role) VALUES (?, ?, ?, ?)'
          )
            .bind(targetId, updatedEmail, currentHash, 'admin')
            .run();
        }
      }

      // Automatically migrate any enrolled passkeys to the new email
      if (payload.newEmail && payload.newEmail.toLowerCase() !== currentEmail.toLowerCase()) {
        try {
          await env.DB.prepare(
            'UPDATE passkeys SET user_id = ? WHERE lower(user_id) = ?'
          )
            .bind(updatedEmail, currentEmail.toLowerCase())
            .run();
        } catch {
          // ignore if passkeys table doesn't exist
        }
      }
    }

    const token = await this.createToken(env, updatedEmail, {
      userAgent: payload.userAgent,
      ip: payload.ip,
    });
    return {
      email: updatedEmail,
      token,
      message: payload.newPassword
        ? 'Master password updated successfully.'
        : 'Email address updated successfully.',
    };
  },

  async listSessions(
    env: Env,
    currentEmail: string,
    currentJti?: string,
    meta?: { userAgent?: string; ip?: string }
  ): Promise<AdminSessionDto[]> {
    if (!env.DB) return [];
    await this.ensureSecuritySchema(env);
    const nowIso = new Date().toISOString();

    if (currentJti) {
      const existing = await env.DB.prepare(
        `SELECT id FROM admin_sessions WHERE id = ?`
      )
        .bind(currentJti)
        .first<{ id: string }>()
        .catch(() => null);

      if (!existing) {
        const expIso = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString();
        await env.DB.prepare(
          `INSERT INTO admin_sessions (id, email, user_agent, device_label, ip_address, created_at, last_seen_at, expires_at, revoked_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL)`
        )
          .bind(
            currentJti,
            currentEmail.trim().toLowerCase(),
            meta?.userAgent || null,
            summarizeSessionDevice(meta?.userAgent),
            meta?.ip || null,
            nowIso,
            nowIso,
            expIso
          )
          .run()
          .catch(() => {});
      } else {
        await env.DB.prepare(
          `UPDATE admin_sessions SET last_seen_at = ? WHERE id = ?`
        )
          .bind(nowIso, currentJti)
          .run()
          .catch(() => {});
      }
    }

    const { results } = await env.DB.prepare(
      `SELECT id, device_label, ip_address, created_at, last_seen_at, expires_at
       FROM admin_sessions
       WHERE revoked_at IS NULL AND expires_at >= ?
       ORDER BY last_seen_at DESC`
    )
      .bind(nowIso)
      .all<{
        id: string;
        device_label: string;
        ip_address: string | null;
        created_at: string;
        last_seen_at: string;
        expires_at: string;
      }>();

    return (results || []).map((row) => ({
      id: row.id,
      deviceLabel: row.device_label,
      ipAddress: row.ip_address,
      createdAt: row.created_at,
      lastSeenAt: row.last_seen_at,
      expiresAt: row.expires_at,
      isCurrent: Boolean(currentJti && row.id === currentJti),
    }));
  },

  async revokeOtherSessions(env: Env, currentJti?: string): Promise<number> {
    if (!env.DB) return 0;
    await this.ensureSecuritySchema(env);
    const nowIso = new Date().toISOString();

    const { results } = await env.DB.prepare(
      `SELECT id FROM admin_sessions WHERE revoked_at IS NULL AND id != ?`
    )
      .bind(currentJti || '')
      .all<{ id: string }>();

    for (const row of results || []) {
      revokedJtiCache.add(row.id);
    }

    const res = await env.DB.prepare(
      `UPDATE admin_sessions SET revoked_at = ? WHERE revoked_at IS NULL AND id != ?`
    )
      .bind(nowIso, currentJti || '')
      .run();

    return res.meta.changes || 0;
  },

  async revokeSession(env: Env, sessionId: string, currentJti?: string): Promise<void> {
    if (!env.DB) return;
    if (currentJti && sessionId === currentJti) {
      throw new HttpError(400, 'Use Sign Out to end your current session.');
    }
    await this.ensureSecuritySchema(env);
    revokedJtiCache.add(sessionId);
    const res = await env.DB.prepare(
      `UPDATE admin_sessions SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL`
    )
      .bind(new Date().toISOString(), sessionId)
      .run();
    if (!res.meta.changes) {
      throw new HttpError(404, 'Session not found or already revoked.');
    }
  },

  async generateRecoveryKey(
    env: Env,
    currentEmail: string,
    currentPassword: string
  ): Promise<{ recoveryKey: string; hint: string; createdAt: string }> {
    const ok = await this.verifyCredentials(env, currentEmail, currentPassword);
    if (!ok) {
      throw new HttpError(401, 'Current master password is incorrect.');
    }

    const recoveryKey = generateRecoveryKeyCode();
    const keyHash = await sha256Hex(normalizeRecoveryKey(recoveryKey));
    const hint = `••••-${recoveryKey.slice(-4)}`;
    const nowIso = new Date().toISOString();

    if (env.DB) {
      await this.ensureSecuritySchema(env);
      await env.DB.prepare(
        `INSERT INTO admin_security_meta (id, recovery_key_hash, recovery_key_hint, recovery_key_created_at, updated_at)
         VALUES ('default', ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           recovery_key_hash = excluded.recovery_key_hash,
           recovery_key_hint = excluded.recovery_key_hint,
           recovery_key_created_at = excluded.recovery_key_created_at,
           updated_at = excluded.updated_at`
      )
        .bind(keyHash, hint, nowIso, nowIso)
        .run();
    }

    return {
      recoveryKey,
      hint,
      createdAt: nowIso,
    };
  },

  async resetPasswordWithRecoveryKey(
    env: Env,
    email: string,
    recoveryKey: string,
    newPassword: string,
    meta?: { userAgent?: string; ip?: string }
  ): Promise<{ token: string; email: string }> {
    if (!env.DB) {
      throw new HttpError(500, 'Database is not configured.');
    }
    await this.ensureSecuritySchema(env);

    const normalizedEmail = email.trim().toLowerCase();
    const user = await env.DB.prepare(
      'SELECT id, email FROM admin_users WHERE lower(email) = ? LIMIT 1'
    )
      .bind(normalizedEmail)
      .first<{ id: string; email: string }>();

    if (!user) {
      throw new HttpError(401, 'Invalid email or recovery key.');
    }

    const secMeta = await env.DB.prepare(
      `SELECT recovery_key_hash FROM admin_security_meta WHERE id = 'default'`
    ).first<{ recovery_key_hash: string | null }>();

    if (!secMeta?.recovery_key_hash) {
      throw new HttpError(400, 'No recovery key is configured for this vault.');
    }

    const candidateHash = await sha256Hex(normalizeRecoveryKey(recoveryKey));
    const valid = await safeEqual(
      secMeta.recovery_key_hash,
      candidateHash,
      getSessionSecret(env)
    );
    if (!valid) {
      throw new HttpError(401, 'Invalid email or recovery key.');
    }

    if (newPassword.length < 6) {
      throw new HttpError(400, 'New password must be at least 6 characters.');
    }

    const newHash = await sha256Hex(newPassword);
    const nowIso = new Date().toISOString();

    await env.DB.prepare(
      'UPDATE admin_users SET password_hash = ? WHERE id = ?'
    )
      .bind(newHash, user.id)
      .run();

    await env.DB.prepare(
      `UPDATE admin_security_meta SET password_changed_at = ?, updated_at = ? WHERE id = 'default'`
    )
      .bind(nowIso, nowIso)
      .run();

    const token = await this.createToken(env, user.email, meta);
    return { token, email: user.email };
  },
};
