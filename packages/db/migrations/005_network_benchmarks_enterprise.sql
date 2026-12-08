-- 005_network_benchmarks_enterprise.sql
-- Stage 4 & 5: Clean separation of de-identified Pimento Network benchmarks + Service Catalogs + Enterprise Incentives.

CREATE TABLE IF NOT EXISTS network_benchmarks (
  benchmark_id TEXT PRIMARY KEY,
  vertical TEXT NOT NULL,
  region TEXT NOT NULL,
  intervention_type TEXT NOT NULL,
  cohort_size INTEGER NOT NULL CHECK (cohort_size >= 0),
  suppressed BOOLEAN NOT NULL DEFAULT TRUE,
  suppression_reason TEXT,
  median_conversion_lift_pct NUMERIC(8, 2),
  median_map_top3_delta NUMERIC(8, 2),
  median_cost_per_booked_job_usd NUMERIC(10, 2),
  methodology_note TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_small_cohort_suppressed CHECK (cohort_size >= 10 OR suppressed = TRUE),
  CONSTRAINT chk_suppressed_null_metrics CHECK (
    suppressed = FALSE OR (
      median_conversion_lift_pct IS NULL AND
      median_map_top3_delta IS NULL AND
      median_cost_per_booked_job_usd IS NULL
    )
  )
);

CREATE TABLE IF NOT EXISTS service_catalogs (
  tenant_id TEXT PRIMARY KEY REFERENCES tenants(id) ON DELETE RESTRICT,
  payload JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS enterprise_incentive_contracts (
  tenant_id TEXT PRIMARY KEY REFERENCES tenants(id) ON DELETE RESTRICT,
  base_retainer_monthly_usd NUMERIC(10, 2) NOT NULL CHECK (base_retainer_monthly_usd >= 5000),
  crm_attribution_clean BOOLEAN NOT NULL DEFAULT FALSE,
  verified_baseline_revenue_usd NUMERIC(12, 2) NOT NULL,
  incremental_outcome_share_pct NUMERIC(5, 2) NOT NULL CHECK (incremental_outcome_share_pct BETWEEN 0 AND 20),
  monthly_incentive_cap_usd NUMERIC(10, 2) NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE service_catalogs ENABLE ROW LEVEL SECURITY;
ALTER TABLE service_catalogs FORCE ROW LEVEL SECURITY;
CREATE POLICY service_catalogs_tenant_isolation ON service_catalogs
  USING (tenant_id = current_setting('app.current_tenant_id', true));

ALTER TABLE enterprise_incentive_contracts ENABLE ROW LEVEL SECURITY;
ALTER TABLE enterprise_incentive_contracts FORCE ROW LEVEL SECURITY;
CREATE POLICY enterprise_incentive_tenant_isolation ON enterprise_incentive_contracts
  USING (tenant_id = current_setting('app.current_tenant_id', true));
