-- Migration 0018: D1 cache for Cloudflare DNS records and audit log for domain record changes
CREATE TABLE IF NOT EXISTS domain_records_cache (
  zone_key TEXT PRIMARY KEY,
  zone_id TEXT,
  records_json TEXT NOT NULL,
  counts_json TEXT NOT NULL,
  fetched_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS domain_dns_audit (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  zone_name TEXT NOT NULL,
  record_id TEXT,
  record_name TEXT NOT NULL,
  record_type TEXT NOT NULL,
  action TEXT NOT NULL,
  before_json TEXT,
  after_json TEXT,
  actor TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_domain_dns_audit_created_at ON domain_dns_audit(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_domain_dns_audit_zone ON domain_dns_audit(zone_name, created_at DESC);
