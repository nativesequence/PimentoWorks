CREATE TABLE IF NOT EXISTS locations (
 id TEXT PRIMARY KEY, owner TEXT NOT NULL, version INTEGER NOT NULL,
 state TEXT NOT NULL, config TEXT, next_poll INTEGER NOT NULL DEFAULT 0,
 invite TEXT, expires INTEGER, assistant TEXT
);
CREATE INDEX IF NOT EXISTS by_owner ON locations(owner);
CREATE INDEX IF NOT EXISTS by_operator ON locations(assistant);
CREATE INDEX IF NOT EXISTS by_poll ON locations(next_poll);
CREATE TABLE IF NOT EXISTS devices (
 endpoint_key TEXT PRIMARY KEY, principal TEXT NOT NULL,
 endpoint TEXT NOT NULL, last_alert TEXT, sent_at INTEGER DEFAULT 0
);
CREATE INDEX IF NOT EXISTS by_principal ON devices(principal);
