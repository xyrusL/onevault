-- 0012_create_password_credentials.sql
-- Stores encrypted/managed login credentials in `onevault-storage` D1 database.

CREATE TABLE IF NOT EXISTS password_credentials (
  id                   TEXT PRIMARY KEY,
  site_name            TEXT NOT NULL,
  website_url          TEXT NOT NULL DEFAULT '',
  username             TEXT NOT NULL DEFAULT '',
  password             TEXT NOT NULL,
  notes                TEXT NOT NULL DEFAULT '',
  linked_two_factor_id TEXT,
  is_favorite          INTEGER NOT NULL DEFAULT 0,
  created_at           TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at           TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_password_credentials_updated_at
  ON password_credentials (updated_at DESC);
