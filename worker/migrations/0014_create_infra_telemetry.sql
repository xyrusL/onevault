-- 0014_create_infra_telemetry.sql
-- Real traffic + probe telemetry powering the Infrastructure "mission control" monitor.
-- request_log : one row per API request (written by the request-log middleware)
-- probe_log   : one row per subsystem probe (written by the scheduled Worker / manual probe)

CREATE TABLE IF NOT EXISTS request_log (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  ts          INTEGER NOT NULL,              -- epoch milliseconds
  route       TEXT    NOT NULL,              -- normalized path, e.g. /api/notes/:id
  method      TEXT    NOT NULL,
  status      INTEGER NOT NULL,
  duration_ms INTEGER NOT NULL,              -- worker-measured request duration
  pop         TEXT    NOT NULL DEFAULT 'unknown', -- Cloudflare colo (edge POP)
  ip_hash     TEXT    NOT NULL               -- salted SHA-256 prefix, never the raw IP
);

CREATE INDEX IF NOT EXISTS idx_request_log_ts ON request_log (ts);
CREATE INDEX IF NOT EXISTS idx_request_log_route_ts ON request_log (route, ts);

CREATE TABLE IF NOT EXISTS probe_log (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  ts          INTEGER NOT NULL,              -- epoch milliseconds
  target      TEXT    NOT NULL,              -- 'd1' | 'api:<group>' | 'external:cloudflare'
  ok          INTEGER NOT NULL,              -- 1 = success, 0 = failure
  latency_ms  REAL    NOT NULL,
  detail      TEXT
);

CREATE INDEX IF NOT EXISTS idx_probe_log_ts ON probe_log (ts);
CREATE INDEX IF NOT EXISTS idx_probe_log_target_ts ON probe_log (target, ts);
