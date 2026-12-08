# Pimento Works Repository State (`STATE.md`)

**Last Updated:** 2026-12-08
**Active Branch:** `main` (deployed live on GitHub Pages at `https://nativesequence.github.io/PimentoWorks/`)
**Current Stage:** Stages 0, 1B through 5 + 2026 Frontier Web Overhaul (Tiers 1 to 3) Complete & Verified | Stage 1A Live Concierge Pilot Ready on Standby

---

## 1. Repository Inventory

| Path | Stage | Role & Verification Status |
| --- | --- | --- |
| `MASTER_BRIEF.md`, `AGENTS.md`, `ARCHITECTURE.md`, `DECISIONS.md`, `STATE.md`, `POLICIES.md`, `AUTOMATIONS_BRIEF.md` | Stage 0 / Option 2 | Canonical 7-file documentation spine (v2.1 + Option 2 22-workflow Layer A+B catalog & Layer C exclusions) |
| `index.html`, `styles.css`, `app.js`, `manifest.webmanifest`, `llms.txt` | Stage 0 / Frontier T1-3 / Option 2 | Public marketing site with hover Services mega-menu, "one humble red pepper" intro, animated typing/pop-up phone cards, capacity-capped & margin-adjusted calculator, 14-day Zero-Downtime Switchover Plan, interactive 22-workflow Safe Client Automations Showcase (`#automations`, Layer A+B vs Layer C firewall), Cross-Document View Transitions, Speculation Rules prerender, Scroll-Driven CSS, Popover/Anchor Two-Layer Truth disclosure, 8-Second Passive Quick Scan (SSE + static fallback), OfferCatalog + FAQPage JSON-LD, and WebMCP tools (`pimento_list_client_automations`) |
| `studio/` | Stage 0 / 1A / Frontier T1-2 / Option 2 | Standalone 6-workbench Checkup Studio (`5x5 Map Pack Radar`, `Before/After Site X-Ray`, `AI Search & GEO Terminal`, `ROI & Vendor Consolidator`, `Take-Home Quick Wins Lab`, `Social & Active Ads Inspector`), 7-row Provenance Drawer, One-Click Printable 1-Page Executive Brief (`@media print`), Growth Room Mode Layer A+B readiness checklist (`#portalAutomationsCard`), dark-instrument MapLibre GL JS + 2.5D Relief pitch toggle + accessible table, ROI odometer interpolation, native Web Share API, and live `CheckupReport v1.0.0` hydration |
| `fieldnotes/index.html` | Stage 4 / Frontier T1-3 | Public Fieldnotes & Local Growth Index (`k >= 10` suppression) with View Transitions, Speculation Rules, Scroll-Driven reveals, and Edge regional benchmark hydration (`?edge=...`) |
| `growth-room/`, `ops/` | Live Static Preview / Option 2 | Static Vite builds of `apps/web` (with Tab `06 Safe Automations (22)` & Layer B `L2` approvals) and `apps/ops` (with Option 2 Policy Firewall & L2/L3 execution queues) backed by `packages/db/src/browser-demo.ts` |
| `packages/schemas/` | Stage 1A-5 | Versioned Zod contracts (`schemaVersion: "1.0.0"` + platform entities including Layer B L2 `ApprovalItem` actionTypes) & Section 05 deterministic capacity-aware forecast engine |
| `packages/design-system/` | Stage 1B | Locked editorial & diagnostic studio tokens + Two-Layer Truth epistemic badge specs |
| `packages/policy/` | Stage 1B-4 / Option 2 | Tenant isolation guard, L0-L3 execution policy, `evaluateAutomationSafety` (Layer C block, HIPAA `non_phi_strict` PHI firewall, `CRM_NATIVE`, human `approvalId` enforcement), adversarial `Ask Pimento` firewall, `k >= 10` consented cohort privacy aggregator |
| `packages/domain/` | Stage 3-5 / Option 2 | Living Business Twin (CRM-calibrated forecasts), Multi-Location Rollup & Territory Cannibalization analyzer, Schema.org `OfferCatalog` builder, Enterprise incentive calculator, and typed 22-workflow `CLIENT_AUTOMATION_CATALOG` + `LAYER_C_EXCLUDED_SUMMARY` (`automations.ts`) |
| `packages/integrations/` | Stage 2-3 | Scoped OAuth connectors (GBP, GA4, GSC, Google Ads Data Manager offline conversions, Meta Ads) + PHI-stripping read-only CRM sync (Jobber, ServiceTitan, Housecall Pro, Dentrix) with explicit `unavailable` handling |
| `packages/intelligence/` | Stage 3-4 | Forecast backtesting (MAE/MAPE/bias bounds), PostGIS Layered Atlas with explicit gap disclosure, Controlled Experimentation Registry (keeping failed tests visible), tenant-scoped read-only `Ask Pimento`, Consented Pimento Network benchmarks |
| `packages/db/` | Stage 1B-5 / Option 2 | 5 versioned PostgreSQL + PostGIS migrations (strict RLS, append-only `growth_ledger` SQL trigger, spatial GIST indexes, small-cohort check constraint), tenant-isolated `PlatformStore`, R2 key builder, and browser-safe `browser-demo.ts` with Layer B L2 approvals & 22-workflow catalog |
| `tools/collector/` | Stage 1A | Lean CLI collector (`npm run collect`), SSRF validator, USD `CostTracker`, 5x5 WGS84 grid, passive Website/PageSpeed/Playwright, DataForSEO Maps, Google Places Reputation |
| `services/collector/` | Stage 1B | Tier 1 cheap pre-screen ($0 passive) -> Tier 2 full 6-pillar orchestrator adding Listings/NAP probe, search-grounded AI Discovery (labeled surfaces), and Social/Ad Transparency |
| `services/workflows/` | Stage 1B-3 | Public intake -> Tier 1/2 -> redaction/expiring signed Studio link, Pulse monitoring with deduplication & cooldowns, Weekly Growth Brief generator, policy-bounded L2/L3 execution -> Growth Ledger |
| `services/studio-edge/` | Stage 1A / Frontier T3 | Cloudflare Worker + private R2 HMAC-SHA256 expiring signed-link gateway (`X-Robots-Tag: noindex, nofollow`), SSRF-safe `/api/live-checkup` SSE passive quick scan, and `/api/edge/benchmarks` + `injectRegionalBenchmarksHtml` with `k >= 10` cohort suppression |
| `services/api/` | Stage 1B-5 / Option 2 | Unified tenant-isolated Platform HTTP API adding `GET /api/automations/catalog`, Layer B `L2` approvals, and Growth Room / Ops automation metadata |
| `apps/web/` | Stage 2-5 / Option 2 | TypeScript + React + Vite Client Growth Room (5-question executive view with Layer B L2 approvals, locked baseline, Growth Ledger, Pulse, Weekly Briefs, Living Twin, Layered Atlas, Experiments, `Ask Pimento`, Multi-Location & Enterprise Catalog, Tab `06 Safe Automations (22)`, one-click JSON export) |
| `apps/ops/` | Stage 2-5 / Option 2 | TypeScript + React + Vite Mission Control `/ops/` console (intake redaction queue, signed invite publishing, per-client API + labor gross margin dashboard, L2/L3 policy execution queue, Option 2 Layer C Policy Firewall, outreach suppression registry, consented network benchmarks) |

---

## 2. Stage Progress & Exit Gate Summary

- **Stage 0:** Complete & Exit Gate Passed (merged via PR #1).
- **Stage 1A:** Paused per user direction ("Skip 1a for now"); Tasks 1-3 tooling sits ready on standby.
- **Stages 1B through 5:** Complete, verified across all 10 automated test suites, and deployed as interactive static previews (`growth-room/`, `ops/`, `fieldnotes/`) on GitHub Pages.
- **2026 Frontier Web Overhaul (Tiers 1 to 3):** Complete & verified across all 12 items (Cross-Document View Transitions, Speculation Rules, Scroll-Driven CSS, Popover/Anchor API, Container Queries & `oklch` color-mix, tactile paper grain & ROI odometer interpolation, dark-instrument MapLibre + 2.5D Relief pitch toggle, Web Share API & PWA manifest, mobile bottom-sheet Provenance Drawer & accessible X-Ray slider, Edge SSE 8-Second Passive Quick Scan with strict SSRF guard, Edge regional benchmark injection with `k >= 10` suppression, plus `llms.txt`, OfferCatalog/FAQPage JSON-LD, and progressive WebMCP tools).
- **Option 2 Client Automation & Agentic Operations (Layer A + Layer B):** Complete & verified across canonical governance (`AUTOMATIONS_BRIEF.md`, `ADR-002`, `POLICIES.md`, `AGENTS.md`, `MASTER_BRIEF.md`, `llms.txt`), policy/domain/API layers (`evaluateAutomationSafety`, 22-workflow catalog, `GET /api/automations/catalog`), homepage (`#automations` interactive catalog + `Workflow Automation Sprint` + FAQ + WebMCP), Checkup Studio (`#portalAutomationsCard`), Client Growth Room (`Tab 06 Safe Automations` + `L2` approval drafts), and Mission Control (`/ops/` Policy Firewall).

---

## 3. Infrastructure & Production Deployment Readiness (External Credentials Needed When Going Live)

When ready to deploy to live production environments (dev/staging/prod):
1. Provision managed **PostgreSQL + PostGIS** and apply `packages/db/migrations/001..005`.
2. Provision private **Cloudflare R2** bucket + deploy `services/studio-edge` with `STUDIO_SIGNING_SECRET`, and place `apps/ops` behind **Cloudflare Access**.
3. Configure live OAuth apps (GBP, GA4, GSC, Google Ads Data Manager, Meta Ads, read-only CRMs) and budgeted collector API keys in environment secrets (never committed to Git).
