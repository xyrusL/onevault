-- Migration 0013: Settings security metadata & active sessions tracking

CREATE TABLE IF NOT EXISTS admin_security_meta (
  id                       TEXT PRIMARY KEY,
  password_changed_at      TEXT,
  recovery_key_hash        TEXT,
  recovery_key_hint        TEXT,
  recovery_key_created_at  TEXT,
  updated_at               TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS admin_sessions (
  id            TEXT PRIMARY KEY,
  email         TEXT NOT NULL,
  user_agent    TEXT,
  device_label  TEXT NOT NULL,
  ip_address    TEXT,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  last_seen_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  expires_at    TEXT NOT NULL,
  revoked_at    TEXT
);

CREATE INDEX IF NOT EXISTS idx_admin_sessions_email ON admin_sessions(email);
CREATE INDEX IF NOT EXISTS idx_admin_sessions_expires ON admin_sessions(expires_at);
