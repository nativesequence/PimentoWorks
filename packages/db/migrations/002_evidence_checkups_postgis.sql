-- 002_evidence_checkups_postgis.sql
-- Evidence records, 5x5 PostGIS MarketCells, CheckupReports, Invitations & R2 artifact refs.

CREATE TABLE IF NOT EXISTS collection_runs (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  tier TEXT NOT NULL CHECK (tier IN ('tier1_prescreen', 'tier2_full')),
  status TEXT NOT NULL CHECK (status IN ('queued', 'running', 'completed', 'partial', 'failed')),
  budget_cap_usd NUMERIC(8, 4) NOT NULL,
  total_spent_usd NUMERIC(8, 4) NOT NULL DEFAULT 0 CHECK (total_spent_usd <= budget_cap_usd),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS evidence_records (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  run_id TEXT NOT NULL REFERENCES collection_runs(id) ON DELETE RESTRICT,
  pillar TEXT NOT NULL,
  title TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('demo', 'observed', 'modeled', 'verified', 'unavailable')),
  source TEXT NOT NULL,
  collected_at TIMESTAMPTZ NOT NULL,
  collection_method TEXT NOT NULL,
  limitations TEXT NOT NULL,
  cost_usd NUMERIC(8, 4) NOT NULL DEFAULT 0,
  raw_artifact_key TEXT
);

CREATE TABLE IF NOT EXISTS market_cells (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  run_id TEXT NOT NULL REFERENCES collection_runs(id) ON DELETE RESTRICT,
  cell_index INTEGER NOT NULL CHECK (cell_index BETWEEN 0 AND 24),
  label TEXT NOT NULL,
  geom GEOGRAPHY(Point, 4326) NOT NULL,
  keyword TEXT NOT NULL,
  rank INTEGER CHECK (rank IS NULL OR rank BETWEEN 1 AND 100),
  top_competitors JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL CHECK (status IN ('demo', 'observed', 'unavailable')),
  collected_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_market_cells_geom ON market_cells USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_market_cells_tenant_run ON market_cells (tenant_id, run_id);

CREATE TABLE IF NOT EXISTS checkup_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  run_id TEXT NOT NULL REFERENCES collection_runs(id) ON DELETE RESTRICT,
  schema_version TEXT NOT NULL DEFAULT '1.0.0',
  data_origin TEXT NOT NULL CHECK (data_origin IN ('demo', 'observed')),
  redacted_by TEXT,
  redacted_at TIMESTAMPTZ,
  is_locked_baseline BOOLEAN NOT NULL DEFAULT FALSE,
  payload JSONB NOT NULL,
  r2_json_key TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  report_id UUID NOT NULL REFERENCES checkup_reports(id) ON DELETE RESTRICT,
  token_sha256 TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE collection_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE collection_runs FORCE ROW LEVEL SECURITY;
CREATE POLICY collection_runs_tenant_isolation ON collection_runs
  USING (tenant_id = current_setting('app.current_tenant_id', true));

ALTER TABLE evidence_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE evidence_records FORCE ROW LEVEL SECURITY;
CREATE POLICY evidence_records_tenant_isolation ON evidence_records
  USING (tenant_id = current_setting('app.current_tenant_id', true));

ALTER TABLE market_cells ENABLE ROW LEVEL SECURITY;
ALTER TABLE market_cells FORCE ROW LEVEL SECURITY;
CREATE POLICY market_cells_tenant_isolation ON market_cells
  USING (tenant_id = current_setting('app.current_tenant_id', true));

ALTER TABLE checkup_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE checkup_reports FORCE ROW LEVEL SECURITY;
CREATE POLICY checkup_reports_tenant_isolation ON checkup_reports
  USING (tenant_id = current_setting('app.current_tenant_id', true));

ALTER TABLE invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE invitations FORCE ROW LEVEL SECURITY;
CREATE POLICY invitations_tenant_isolation ON invitations
  USING (tenant_id = current_setting('app.current_tenant_id', true));
