# Pimento Works Repository State (`STATE.md`)

**Last Updated:** 2026-12-08
**Active Branch:** `feat/stages-1b-to-5-platform` (stacked cleanly on Stage 0 + Stage 1A PR #1)
**Current Stage:** Stage 0 Complete | Stage 1A Paused by User (Tooling Ready on Standby) | Stages 1B through 5 Production Monorepo & Platform Code Complete & Verified

---

## 1. Repository Inventory

| Path | Stage | Role & Verification Status |
| --- | --- | --- |
| `MASTER_BRIEF.md`, `AGENTS.md`, `ARCHITECTURE.md`, `DECISIONS.md`, `STATE.md`, `POLICIES.md` | Stage 0 | Canonical 6-file documentation spine (v2.1) |
| `index.html`, `styles.css`, `app.js` | Stage 0 / 1B | Public marketing site, Demo Data preview, locked Foundation Sprint + Growth/Expansion pricing, intake wizard wired to optional `/api/public/intake`, Fieldnotes footer link |
| `studio/` | Stage 0 / 1A | Standalone Checkup Studio with Two-Layer Truth UI, capacity+margin ROI, "How we checked this" drawer, MapLibre GL JS + accessible table toggle, real X-Ray screenshot slot, live `CheckupReport v1.0.0` hydration |
| `fieldnotes/index.html` | Stage 4 | Public `pimentoworks.com/fieldnotes/` methodology studies & consented Local Growth Index (`k >= 10` suppression) |
| `packages/schemas/` | Stage 1A-5 | Versioned Zod contracts (`schemaVersion: "1.0.0"` + platform entities) & Section 05 deterministic capacity-aware forecast engine |
| `packages/design-system/` | Stage 1B | Locked editorial & diagnostic studio tokens + Two-Layer Truth epistemic badge specs |
| `packages/policy/` | Stage 1B-4 | Tenant isolation guard, L0-L3 execution policy & spend/dry-run/rollback guards, adversarial `Ask Pimento` prompt-injection firewall, `k >= 10` consented cohort privacy aggregator |
| `packages/domain/` | Stage 3-5 | Living Business Twin (CRM-calibrated forecasts), Multi-Location Rollup & Territory Cannibalization analyzer, Schema.org `OfferCatalog` builder, Enterprise hybrid base + verified incremental outcome incentive calculator |
| `packages/integrations/` | Stage 2-3 | Scoped OAuth connectors (GBP, GA4, GSC, Google Ads Data Manager offline conversions, Meta Ads) + PHI-stripping read-only CRM sync (Jobber, ServiceTitan, Housecall Pro, Dentrix) with explicit `unavailable` handling |
| `packages/intelligence/` | Stage 3-4 | Forecast backtesting (MAE/MAPE/bias bounds), PostGIS Layered Atlas with explicit gap disclosure, Controlled Experimentation Registry (keeping failed tests visible), tenant-scoped read-only `Ask Pimento`, Consented Pimento Network benchmarks |
| `packages/db/` | Stage 1B-5 | 5 versioned PostgreSQL + PostGIS migrations (strict RLS, append-only `growth_ledger` SQL trigger, spatial GIST indexes, small-cohort check constraint) + tenant-isolated `PlatformStore` & R2 key builder |
| `tools/collector/` | Stage 1A | Lean CLI collector (`npm run collect`), SSRF validator, USD `CostTracker`, 5x5 WGS84 grid, passive Website/PageSpeed/Playwright, DataForSEO Maps, Google Places Reputation |
| `services/collector/` | Stage 1B | Tier 1 cheap pre-screen ($0 passive) -> Tier 2 full 6-pillar orchestrator adding Listings/NAP probe, search-grounded AI Discovery (labeled surfaces), and Social/Ad Transparency |
| `services/workflows/` | Stage 1B-3 | Public intake -> Tier 1/2 -> redaction/expiring signed Studio link, Pulse monitoring with deduplication & cooldowns, Weekly Growth Brief generator, policy-bounded L2/L3 execution -> Growth Ledger |
| `services/studio-edge/` | Stage 1A-1B | Cloudflare Worker + private R2 HMAC-SHA256 expiring signed-link gateway (`X-Robots-Tag: noindex, nofollow`, path traversal protection) |
| `services/api/` | Stage 1B-5 | Unified tenant-isolated Platform HTTP API powering `apps/web`, `apps/ops`, and `/fieldnotes/` |
| `apps/web/` | Stage 2-5 | TypeScript + React + Vite Client Growth Room (5-question executive view, locked baseline, Growth Ledger, Pulse, Weekly Briefs, Living Twin, Layered Atlas, Experiments, `Ask Pimento`, Multi-Location & Enterprise Catalog, one-click JSON export) |
| `apps/ops/` | Stage 2-5 | TypeScript + React + Vite Mission Control `/ops/` console (intake redaction queue, signed invite publishing, per-client API + labor gross margin dashboard, L2/L3 policy execution queue, outreach suppression registry, consented network benchmarks) |

---

## 2. Stage Progress & Exit Gate Summary

- **Stage 0:** Complete & Exit Gate Passed (verified on PR #1).
- **Stage 1A:** Paused per user direction ("Skip 1a for now"); Tasks 1-3 tooling sits ready on standby.
- **Stage 1B (Production Monorepo, Full 6-Pillar Collector & Public Intake):** Code & automated gates complete (monorepo scaffolded, PostgreSQL/PostGIS RLS migrations, R2 key builder, Tier 1 -> Tier 2 6-pillar collector, public intake -> redaction -> signed link workflow, cross-tenant negative security tests, SSRF tests, cost-cap tests, Vite builds & WCAG/responsive checks passing).
- **Stage 2 (Managed Growth System):** Code & automated gates complete (Mission Control `/ops/`, post-close Growth Room transition locking pre-engagement baseline, 5-question executive view, one-click export, scoped OAuth connectors with `unavailable` handling, append-only Growth Ledger, Pulse deduplication/cooldowns, Weekly Growth Briefs, per-client API + labor gross margin dashboard).
- **Stage 3 (Proprietary Commercial Intelligence):** Code & automated gates complete (Living Business Twin with PHI-excluding read-only CRM normalization, forecast backtesting MAE/MAPE bounds, 6-layer PostGIS Atlas with explicit gap disclosure, Controlled Experimentation keeping failed tests visible, read-only `Ask Pimento` passing adversarial prompt-injection & policy-bypass tests, policy-bounded L2/L3 execution).
- **Stage 4 (Compounding Network, Fieldnotes & Multi-Location Scale):** Code & automated gates complete (Pimento Network opt-in consent + `k >= 10` cohort suppression verified in TS and SQL, `fieldnotes/index.html` live & verified at 390px/1440px, multi-location rollups & territory cannibalization alerts).
- **Stage 5 (National & Enterprise Category Scale):** Code & automated gates complete (multi-region Atlas support, Schema.org `OfferCatalog` assistant-ready Service Catalog with authorized booking endpoint metadata, Enterprise hybrid base + verified incremental outcome incentive calculator strictly gated on clean CRM attribution).

---

## 3. Infrastructure & Production Deployment Readiness (External Credentials Needed When Going Live)

When ready to deploy to live production environments (dev/staging/prod):
1. Provision managed **PostgreSQL + PostGIS** and apply `packages/db/migrations/001..005`.
2. Provision private **Cloudflare R2** bucket + deploy `services/studio-edge` with `STUDIO_SIGNING_SECRET`, and place `apps/ops` behind **Cloudflare Access**.
3. Configure live OAuth apps (GBP, GA4, GSC, Google Ads Data Manager, Meta Ads, read-only CRMs) and budgeted collector API keys in environment secrets (never committed to Git).
