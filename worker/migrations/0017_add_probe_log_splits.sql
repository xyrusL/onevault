-- 0017_add_probe_log_splits.sql
-- Adds Worker vs D1 timing split and explicit probe outcome ('ok' | 'error' | 'timeout') to probe_log.

ALTER TABLE probe_log ADD COLUMN worker_ms REAL;
ALTER TABLE probe_log ADD COLUMN d1_ms REAL;
ALTER TABLE probe_log ADD COLUMN result TEXT NOT NULL DEFAULT 'ok';
