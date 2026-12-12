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
CREATE TABLE IF NOT EXISTS members (
 location TEXT NOT NULL, label TEXT NOT NULL COLLATE NOCASE, role TEXT NOT NULL,
 principal TEXT, invite TEXT UNIQUE, expires INTEGER,
 PRIMARY KEY (location,label), UNIQUE(location,principal)
);
CREATE INDEX IF NOT EXISTS members_by_user ON members(principal,location);
CREATE VIEW IF NOT EXISTS access_list AS
 SELECT id,owner AS principal,'owner' AS role,'Owner' AS label FROM locations
 UNION ALL SELECT id,assistant,'operator','Operator' FROM locations WHERE assistant IS NOT NULL
 UNION ALL SELECT location,principal,role,label FROM members WHERE principal IS NOT NULL;
CREATE TABLE IF NOT EXISTS snapshots (
 location TEXT NOT NULL, at INTEGER NOT NULL, state TEXT NOT NULL, PRIMARY KEY(location,at)
);
CREATE TABLE IF NOT EXISTS segments (
 location TEXT NOT NULL, pointer TEXT NOT NULL, part INTEGER NOT NULL, body TEXT NOT NULL,
 PRIMARY KEY(location,pointer,part)
);
CREATE TABLE IF NOT EXISTS activity (
 location TEXT NOT NULL, at INTEGER NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS activity_by_location ON activity(location,at);
CREATE TABLE IF NOT EXISTS inquiry_index (
 location TEXT NOT NULL, id TEXT NOT NULL, stage TEXT NOT NULL, due INTEGER, first_at INTEGER NOT NULL,
 assignee TEXT, estimate INTEGER NOT NULL, invoice INTEGER NOT NULL, PRIMARY KEY(location,id)
);
CREATE INDEX IF NOT EXISTS by_due ON inquiry_index(location,stage,due);
CREATE INDEX IF NOT EXISTS by_cohort ON inquiry_index(location,first_at);
CREATE TABLE IF NOT EXISTS location_status (
 location TEXT PRIMARY KEY, name TEXT NOT NULL, sync_at INTEGER, issue TEXT, skipped INTEGER,
 busy INTEGER, connected INTEGER, paused INTEGER, providers INTEGER, delay INTEGER
);
