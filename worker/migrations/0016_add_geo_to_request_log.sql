-- 0016_add_geo_to_request_log.sql
-- Adds request country code and coarse lat/lng (never raw IPs) to request_log
-- so the Dashboard > Map tab reflects real origin countries and traffic categories.

ALTER TABLE request_log ADD COLUMN country TEXT;
ALTER TABLE request_log ADD COLUMN lat REAL;
ALTER TABLE request_log ADD COLUMN lng REAL;

CREATE INDEX IF NOT EXISTS idx_request_log_country_ts
  ON request_log (country, ts);
