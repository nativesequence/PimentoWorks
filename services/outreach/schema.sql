-- D1 schema for the Pimento Works Outreach Desk.
-- It lives in the same D1 database as the edge Worker (pimento-edge), so the desk can read
-- private-checkup read receipts (view_sessions) for the prospects it contacted.
-- Apply with: npx wrangler d1 execute pimento-edge --remote --file=services/outreach/schema.sql

-- One row per business we might contact. No consumer data: these are businesses and their
-- published business contact address. Findings are copied from a human-reviewed checkup.
CREATE TABLE IF NOT EXISTS outreach_prospects (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  business TEXT NOT NULL,
  vertical TEXT NOT NULL,
  city TEXT,
  website TEXT,
  domain TEXT,
  phone TEXT,
  place_id TEXT,
  rating REAL,
  review_count INTEGER,
  first_name TEXT,
  email TEXT,
  email_source TEXT,
  stage TEXT NOT NULL DEFAULT 'new' CHECK (stage IN (
    'new', 'researched', 'ready', 'in_sequence', 'replied', 'booked', 'proposal', 'won', 'lost', 'paused', 'suppressed'
  )),
  fit_score INTEGER,
  fit_reasons TEXT NOT NULL DEFAULT '[]',
  keyword TEXT,
  report_id TEXT,
  report_origin TEXT CHECK (report_origin IS NULL OR report_origin IN ('observed', 'demo')),
  report_collected_at TEXT,
  report_reviewed_at TEXT,
  report_reviewed_by TEXT,
  findings TEXT NOT NULL DEFAULT '[]',
  link_expires_at TEXT,
  source TEXT NOT NULL,
  notes TEXT,
  snoozed_until TEXT,
  gmail_thread_id TEXT,
  last_rfc_message_id TEXT,
  last_reply_at TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS outreach_prospects_place ON outreach_prospects (place_id) WHERE place_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS outreach_prospects_stage ON outreach_prospects (stage, updated_at);
CREATE INDEX IF NOT EXISTS outreach_prospects_domain ON outreach_prospects (domain);
CREATE INDEX IF NOT EXISTS outreach_prospects_email ON outreach_prospects (email);
CREATE INDEX IF NOT EXISTS outreach_prospects_report ON outreach_prospects (report_id);

-- Every email the desk will ever send. Nothing leaves without a human approval (approved_at).
CREATE TABLE IF NOT EXISTS outreach_messages (
  id TEXT PRIMARY KEY,
  prospect_id TEXT NOT NULL REFERENCES outreach_prospects (id),
  touch INTEGER NOT NULL CHECK (touch BETWEEN 1 AND 3),
  status TEXT NOT NULL CHECK (status IN ('draft', 'approved', 'sending', 'sent', 'failed', 'cancelled')),
  subject TEXT NOT NULL,
  body_text TEXT NOT NULL,
  cited TEXT NOT NULL DEFAULT '[]',
  lint TEXT NOT NULL DEFAULT '[]',
  author TEXT NOT NULL CHECK (author IN ('template', 'ai', 'human')),
  ai_model TEXT,
  ai_cost_usd REAL,
  created_at TEXT NOT NULL,
  approved_at TEXT,
  approved_by TEXT,
  send_after TEXT,
  sent_at TEXT,
  gmail_message_id TEXT,
  rfc_message_id TEXT,
  error TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS outreach_messages_live_touch ON outreach_messages (prospect_id, touch) WHERE status != 'cancelled';
CREATE INDEX IF NOT EXISTS outreach_messages_due ON outreach_messages (status, send_after);
CREATE INDEX IF NOT EXISTS outreach_messages_sent ON outreach_messages (sent_at);

-- Replies, bounces and auto-replies found in the Gmail threads.
CREATE TABLE IF NOT EXISTS outreach_replies (
  id TEXT PRIMARY KEY,
  prospect_id TEXT NOT NULL,
  received_at TEXT NOT NULL,
  intent TEXT NOT NULL,
  confidence REAL NOT NULL,
  classifier TEXT NOT NULL,
  snippet TEXT NOT NULL,
  draft_body TEXT,
  draft_cited TEXT NOT NULL DEFAULT '[]',
  reply_sent_at TEXT,
  handled_at TEXT
);
CREATE INDEX IF NOT EXISTS outreach_replies_prospect ON outreach_replies (prospect_id, received_at);
CREATE INDEX IF NOT EXISTS outreach_replies_open ON outreach_replies (handled_at, received_at);

-- Append-only activity log per prospect (the timeline in the console and the MCP lookups).
CREATE TABLE IF NOT EXISTS outreach_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  prospect_id TEXT NOT NULL,
  at TEXT NOT NULL,
  type TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS outreach_events_prospect ON outreach_events (prospect_id, at);
CREATE INDEX IF NOT EXISTS outreach_events_type ON outreach_events (type, at);

-- Permanent do-not-contact list. Checked on every draft, approval and send.
CREATE TABLE IF NOT EXISTS outreach_suppressions (
  key TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('email', 'domain')),
  reason TEXT NOT NULL,
  source TEXT NOT NULL,
  added_at TEXT NOT NULL
);

-- Paid API spend per UTC day (AI drafting, reply reading, Google Places), against explicit caps.
CREATE TABLE IF NOT EXISTS outreach_spend (
  day TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('ai', 'places')),
  usd REAL NOT NULL DEFAULT 0,
  calls INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, kind)
);

-- Small settings and state: encrypted Gmail token, warm-up start, last sync times, alerts sent.
CREATE TABLE IF NOT EXISTS outreach_kv (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
