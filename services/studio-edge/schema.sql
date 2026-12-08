-- D1 schema for the Pimento Works edge Worker.
-- Apply with: npx wrangler d1 execute pimento-edge --remote --file=services/studio-edge/schema.sql

-- Plan claims and self-serve checkup requests. ip_hash is a salted, truncated hash used only for rate limits.
CREATE TABLE IF NOT EXISTS inquiries (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('claim', 'lead')),
  created_at TEXT NOT NULL,
  business TEXT NOT NULL,
  contact_name TEXT,
  email TEXT NOT NULL,
  phone TEXT,
  website TEXT,
  channel TEXT,
  source TEXT NOT NULL,
  payload TEXT NOT NULL,
  ip_hash TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS inquiries_created ON inquiries (created_at);
CREATE INDEX IF NOT EXISTS inquiries_ip ON inquiries (ip_hash, created_at);

-- Private-link read receipts: one row per browser tab session. No IPs, no cookies.
CREATE TABLE IF NOT EXISTS view_sessions (
  sid TEXT PRIMARY KEY,
  report_id TEXT NOT NULL,
  tenant_id TEXT NOT NULL,
  started_at TEXT NOT NULL,
  last_at TEXT NOT NULL,
  total_ms INTEGER NOT NULL DEFAULT 0,
  sections TEXT NOT NULL DEFAULT '{}',
  alerted_open INTEGER NOT NULL DEFAULT 0,
  alerted_hot INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS view_sessions_report ON view_sessions (report_id, last_at);
CREATE INDEX IF NOT EXISTS view_sessions_last ON view_sessions (last_at);

-- AI answer spend per UTC day (budget cap) and per caller per day (abuse cap).
CREATE TABLE IF NOT EXISTS ask_spend (
  day TEXT PRIMARY KEY,
  usd REAL NOT NULL DEFAULT 0,
  calls INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS ask_ip (
  day TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, ip_hash)
);

-- Growth Room Web Push subscriptions (endpoint only; pushes carry no payload).
CREATE TABLE IF NOT EXISTS push_subs (
  endpoint TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS push_subs_tenant ON push_subs (tenant_id);

-- Phone test runs on Cloudflare Browser Run, per UTC day and caller, to stay inside the daily allowance.
CREATE TABLE IF NOT EXISTS browser_runs (
  day TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, ip_hash)
);
