-- 004_living_twin_atlas_experiments.sql
-- Stage 3: PHI-free CRM Job Telemetry, Layered PostGIS Atlas, Controlled Experiments & Ask Pimento Logs.

CREATE TABLE IF NOT EXISTS crm_job_records (
  job_id TEXT NOT NULL,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  location_id TEXT NOT NULL REFERENCES locations(id) ON DELETE RESTRICT,
  source_channel TEXT NOT NULL,
  lead_created_at TIMESTAMPTZ NOT NULL,
  booked_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  collected_revenue_usd NUMERIC(12, 2) NOT NULL DEFAULT 0,
  direct_job_cost_usd NUMERIC(12, 2) NOT NULL DEFAULT 0,
  month_key CHAR(7) NOT NULL,
  PRIMARY KEY (tenant_id, job_id)
);

CREATE TABLE IF NOT EXISTS atlas_layers (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  region TEXT NOT NULL,
  layer_type TEXT NOT NULL CHECK (layer_type IN ('search_demand', 'competitor_density', 'review_velocity', 'territory_coverage', 'seasonality', 'job_profitability')),
  source TEXT NOT NULL,
  freshness_iso TIMESTAMPTZ NOT NULL,
  resolution TEXT NOT NULL,
  coverage_pct NUMERIC(5, 2) NOT NULL,
  status TEXT NOT NULL,
  gap_disclosure TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS atlas_cells (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  layer_id TEXT NOT NULL REFERENCES atlas_layers(id) ON DELETE CASCADE,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  cell_id TEXT NOT NULL,
  label TEXT NOT NULL,
  geom GEOGRAPHY(Point, 4326) NOT NULL,
  value NUMERIC(14, 4),
  unit TEXT NOT NULL,
  has_gap BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE INDEX IF NOT EXISTS idx_atlas_cells_geom ON atlas_cells USING GIST (geom);

CREATE TABLE IF NOT EXISTS experiments (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  title TEXT NOT NULL,
  hypothesis TEXT NOT NULL,
  baseline_metric TEXT NOT NULL,
  control_window TEXT NOT NULL,
  attribution_limits TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('running', 'won', 'failed', 'inconclusive')),
  verified_result TEXT NOT NULL,
  evidence_status TEXT NOT NULL,
  started_at TIMESTAMPTZ NOT NULL,
  completed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS ask_pimento_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  question TEXT NOT NULL,
  cited_evidence_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  cited_ledger_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  routed_to_approval BOOLEAN NOT NULL DEFAULT FALSE,
  blocked_by_policy BOOLEAN NOT NULL DEFAULT FALSE,
  policy_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE crm_job_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm_job_records FORCE ROW LEVEL SECURITY;
CREATE POLICY crm_job_records_tenant_isolation ON crm_job_records
  USING (tenant_id = current_setting('app.current_tenant_id', true));

ALTER TABLE atlas_layers ENABLE ROW LEVEL SECURITY;
ALTER TABLE atlas_layers FORCE ROW LEVEL SECURITY;
CREATE POLICY atlas_layers_tenant_isolation ON atlas_layers
  USING (tenant_id = current_setting('app.current_tenant_id', true));

ALTER TABLE experiments ENABLE ROW LEVEL SECURITY;
ALTER TABLE experiments FORCE ROW LEVEL SECURITY;
CREATE POLICY experiments_tenant_isolation ON experiments
  USING (tenant_id = current_setting('app.current_tenant_id', true));
