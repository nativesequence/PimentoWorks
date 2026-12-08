-- 003_growth_ledger_pulse_briefs.sql
-- Stage 2: Append-only Growth Ledger, Pulse monitoring, Approvals, Weekly Briefs & Margin Telemetry.

CREATE TABLE IF NOT EXISTS growth_ledger (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  location_id TEXT REFERENCES locations(id) ON DELETE RESTRICT,
  pillar TEXT NOT NULL,
  hypothesis TEXT NOT NULL,
  approval_id TEXT NOT NULL,
  approved_by TEXT NOT NULL,
  actor TEXT NOT NULL,
  authority_level TEXT NOT NULL CHECK (authority_level IN ('L0_OBSERVE', 'L1_RECOMMEND', 'L2_PREPARE', 'L3_EXECUTE')),
  diff_summary TEXT NOT NULL,
  verification_test TEXT NOT NULL,
  verification_passed BOOLEAN NOT NULL,
  deployed_at TIMESTAMPTZ NOT NULL,
  outcome TEXT NOT NULL,
  outcome_status TEXT NOT NULL CHECK (outcome_status IN ('demo', 'observed', 'modeled', 'verified', 'unavailable')),
  limitations TEXT NOT NULL,
  rollback_plan TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enforce strict append-only immutability on growth_ledger
CREATE OR REPLACE FUNCTION prevent_growth_ledger_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'growth_ledger is strictly append-only; UPDATE and DELETE are forbidden';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_growth_ledger_append_only ON growth_ledger;
CREATE TRIGGER trg_growth_ledger_append_only
  BEFORE UPDATE OR DELETE ON growth_ledger
  FOR EACH ROW EXECUTE FUNCTION prevent_growth_ledger_mutation();

CREATE TABLE IF NOT EXISTS pulse_incidents (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  location_id TEXT REFERENCES locations(id) ON DELETE RESTRICT,
  category TEXT NOT NULL CHECK (category IN ('uptime', 'synthetic_form', 'tag_integrity', 'low_star_review', 'gbp_edit', 'cpa_anomaly')),
  severity TEXT NOT NULL CHECK (severity IN ('info', 'warning', 'critical')),
  title TEXT NOT NULL,
  detail TEXT NOT NULL,
  dedupe_key TEXT NOT NULL,
  detected_at TIMESTAMPTZ NOT NULL,
  cooldown_until TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'acknowledged', 'resolved')),
  evidence_status TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_pulse_dedupe ON pulse_incidents (tenant_id, dedupe_key, cooldown_until DESC);

CREATE TABLE IF NOT EXISTS approval_items (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  location_id TEXT REFERENCES locations(id) ON DELETE RESTRICT,
  action_type TEXT NOT NULL,
  authority_level TEXT NOT NULL,
  title TEXT NOT NULL,
  proposed_diff TEXT NOT NULL,
  estimated_spend_delta_usd NUMERIC(10, 2) NOT NULL DEFAULT 0,
  dry_run_passed BOOLEAN NOT NULL,
  dry_run_notes TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'executed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  decided_at TIMESTAMPTZ,
  decided_by TEXT
);

CREATE TABLE IF NOT EXISTS weekly_growth_briefs (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  period_start TIMESTAMPTZ NOT NULL,
  period_end TIMESTAMPTZ NOT NULL,
  payload JSONB NOT NULL,
  generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS client_delivery_costs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  month_key CHAR(7) NOT NULL,
  api_cost_usd NUMERIC(10, 2) NOT NULL DEFAULT 0,
  labor_hours NUMERIC(8, 2) NOT NULL DEFAULT 0,
  labor_rate_usd NUMERIC(8, 2) NOT NULL DEFAULT 95.00,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE growth_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE growth_ledger FORCE ROW LEVEL SECURITY;
CREATE POLICY growth_ledger_tenant_isolation ON growth_ledger
  USING (tenant_id = current_setting('app.current_tenant_id', true));

ALTER TABLE pulse_incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE pulse_incidents FORCE ROW LEVEL SECURITY;
CREATE POLICY pulse_incidents_tenant_isolation ON pulse_incidents
  USING (tenant_id = current_setting('app.current_tenant_id', true));

ALTER TABLE approval_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE approval_items FORCE ROW LEVEL SECURITY;
CREATE POLICY approval_items_tenant_isolation ON approval_items
  USING (tenant_id = current_setting('app.current_tenant_id', true));

ALTER TABLE weekly_growth_briefs ENABLE ROW LEVEL SECURITY;
ALTER TABLE weekly_growth_briefs FORCE ROW LEVEL SECURITY;
CREATE POLICY weekly_growth_briefs_tenant_isolation ON weekly_growth_briefs
  USING (tenant_id = current_setting('app.current_tenant_id', true));
