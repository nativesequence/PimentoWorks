-- 001_core_multi_tenant.sql
-- Pimento Works Single-DB PostgreSQL + PostGIS Schema (Stage 1B+)
-- Enforces tenant isolation via Row-Level Security (RLS) on every tenant-scoped table.

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS tenants (
  id TEXT PRIMARY KEY CHECK (id ~ '^[a-z0-9_-]{3,64}$'),
  parent_tenant_id TEXT REFERENCES tenants(id),
  name TEXT NOT NULL,
  tier TEXT NOT NULL CHECK (tier IN ('free_checkup', 'foundation_sprint', 'growth', 'expansion', 'enterprise')),
  retainer_monthly_usd NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (retainer_monthly_usd >= 0),
  direct_media_spend_monthly_usd NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (direct_media_spend_monthly_usd >= 0),
  network_benchmark_opt_in BOOLEAN NOT NULL DEFAULT FALSE,
  baseline_locked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS workspaces (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  mode TEXT NOT NULL CHECK (mode IN ('prospect_studio', 'client_growth_room')),
  locked_baseline_report_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS locations (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  city TEXT NOT NULL,
  state CHAR(2) NOT NULL,
  geom GEOGRAPHY(Point, 4326) NOT NULL,
  service_radius_miles NUMERIC(6, 2) NOT NULL DEFAULT 10.0,
  primary_keyword TEXT NOT NULL,
  website_url TEXT,
  monthly_job_capacity INTEGER NOT NULL DEFAULT 15 CHECK (monthly_job_capacity >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_locations_geom ON locations USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_locations_tenant ON locations (tenant_id);

CREATE TABLE IF NOT EXISTS intake_submissions (
  id TEXT PRIMARY KEY,
  business_name TEXT NOT NULL,
  city TEXT NOT NULL,
  website_url TEXT,
  primary_keyword TEXT NOT NULL,
  vertical TEXT NOT NULL,
  locations_bracket TEXT NOT NULL,
  contact_name TEXT NOT NULL,
  contact_email TEXT NOT NULL,
  contact_phone TEXT,
  goals JSONB NOT NULL DEFAULT '[]'::jsonb,
  current_monthly_spend_usd NUMERIC(10, 2) NOT NULL DEFAULT 0,
  pipeline_status TEXT NOT NULL DEFAULT 'queued_tier1',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS outreach_suppressions (
  email_lower TEXT PRIMARY KEY,
  reason TEXT NOT NULL,
  suppressed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspaces FORCE ROW LEVEL SECURITY;
CREATE POLICY workspaces_tenant_isolation ON workspaces
  USING (tenant_id = current_setting('app.current_tenant_id', true));

ALTER TABLE locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE locations FORCE ROW LEVEL SECURITY;
CREATE POLICY locations_tenant_isolation ON locations
  USING (tenant_id = current_setting('app.current_tenant_id', true));
