-- 0015_create_cloudflare_firewall_events.sql
-- Persists Cloudflare firewallEventsAdaptive records ingested by the Worker so
-- events have stable IDs, rich metadata, 24h related-activity queries, and deep-link support.

CREATE TABLE IF NOT EXISTS cloudflare_firewall_events (
  id TEXT PRIMARY KEY,
  zone_id TEXT,
  zone_name TEXT,
  ray_id TEXT,
  action TEXT NOT NULL,
  source TEXT,
  rule_id TEXT,
  rule_name TEXT,
  description TEXT,
  kind TEXT,
  client_ip TEXT NOT NULL,
  client_country_code TEXT,
  client_asn TEXT,
  client_asn_description TEXT,
  user_agent TEXT,
  host TEXT,
  path TEXT,
  http_method TEXT,
  http_protocol TEXT,
  scheme TEXT,
  has_query INTEGER NOT NULL DEFAULT 0,
  query_masked TEXT,
  colo_code TEXT,
  edge_response_status INTEGER,
  score INTEGER,
  occurred_at TEXT NOT NULL,
  raw_json TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_cf_fw_events_occurred_at
  ON cloudflare_firewall_events (occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_cf_fw_events_ip_time
  ON cloudflare_firewall_events (client_ip, occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_cf_fw_events_host_time
  ON cloudflare_firewall_events (host, occurred_at DESC);
