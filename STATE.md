# Pimento Works Repository State (`STATE.md`)

**Last Updated:** 2026-12-08
**Active Branch:** `main` (deployed live on GitHub Pages at `https://nativesequence.github.io/PimentoWorks/`)
**Current Stage:** Stages 0, 1B through 5 + 2026 Frontier Web Overhaul (Tiers 1 to 3) Complete & Verified | Stage 1A Live Concierge Pilot Ready on Standby

---

## 1. Repository Inventory

| Path | Stage | Role & Verification Status |
| --- | --- | --- |
| `MASTER_BRIEF.md`, `AGENTS.md`, `ARCHITECTURE.md`, `DECISIONS.md`, `STATE.md`, `POLICIES.md` | Stage 0 | Canonical 6-file documentation spine (v2.1) |
| `index.html`, `styles.css`, `app.js`, `manifest.webmanifest`, `llms.txt` | Stage 0 / Frontier T1-3 | Public marketing site with hover Services mega-menu, "one humble red pepper" intro, animated typing/pop-up phone cards, capacity-capped & margin-adjusted calculator, 14-day Zero-Downtime Switchover Plan, Cross-Document View Transitions, Speculation Rules prerender, Scroll-Driven CSS, Popover/Anchor Two-Layer Truth disclosure, 8-Second Passive Quick Scan (SSE + static fallback), OfferCatalog + FAQPage JSON-LD, and WebMCP tools |
| `studio/` | Stage 0 / 1A / Frontier T1-2 | Standalone 6-workbench Checkup Studio (`5x5 Map Pack Radar`, `Before/After Site X-Ray`, `AI Search & GEO Terminal`, `ROI & Vendor Consolidator`, `Take-Home Quick Wins Lab`, `Social & Active Ads Inspector`), 6-row Provenance Drawer, One-Click Printable 1-Page Executive Brief (`@media print`), dark-instrument MapLibre GL JS + 2.5D Relief pitch toggle + accessible table, ROI odometer interpolation, native Web Share API, and live `CheckupReport v1.0.0` hydration |
| `studio/` (v3, 2026-12-08) | Revolution rebuild | Story-first Private Market Checkup: modeled leak meter, replayed customer search on a phone, CSS 3D market skyline, rival tale of the tape, streaming AI answer theater, site x-ray, live plan with capacity-capped money model (Sprint payback + Growth break-even), on-device Q&A (browser Prompt API when available, evidence rules otherwise) with voice input, 60-second spoken brief, keep-it kit, a self-serve "Yours" check (visitor enters business + site, sees 7 basics and server speed from `/api/live-checkup` in about a minute, then leaves details to unlock the full checkup via `/api/lead`), a 2-minute version (`?quick=1`), server Q&A answering only from the report with numbered citations (`/api/ask`, falls back to on-device answers), read receipts on private links only (notice on page, opt-out, Global Privacy Control respected), and a 3-step claim flow that posts to `/api/claim` (instant email to the owner) and ends on the embedded Google appointment calendar. Set `data-edge` (and optionally `data-turnstile`) on `<html>` to switch the live features on; without them the page says so and falls back to email and the calendar link. Data, forecast math and `CheckupReport v1.0.0` adapter live in `studio/data.js`. |
| `growth-room/` (v3, 2026-12-08) | Revolution rebuild | Single-page Growth Room: hero results, swipeable approval deck, week-by-week time machine (map only changes on scan dates), spend vs verified return, paper receipts ledger, experiments and pulse, Ask Pimento with citations and voice (plain-English answers with labeled sources; history questions are never treated as change requests), atlas, referral invite, full export. Added 2026-12-08: lead inbox (calls and forms for the week, call back, mark booked/quoted), decision alerts by Web Push through the edge (`data-edge`; sample alert only without it), home-screen install (manifest + service worker + iOS hint), and a printable monthly report for an accountant or partner (`?report=1`). First paint uses a generated Demo Data snapshot (`apps/web/scripts/demo-snapshot.ts`, run by `npm run build:web`); the demo store loads only on decide, ask or export (first download 354 KB to 289 KB). Calls the API only when `?api=` is set. Demo timeline in `apps/web/src/timeline.ts`, leads in `apps/web/src/leads.ts`. |
| `studio-preview/`, `growth-room-preview/` | Review copies | Same builds as `studio/` and `growth-room/`, cross-linked to each other for review. |
| `fieldnotes/index.html` | Stage 4 / Frontier T1-3 | Public Fieldnotes & Local Growth Index (`k >= 10` suppression) with View Transitions, Speculation Rules, Scroll-Driven reveals, and Edge regional benchmark hydration (`?edge=...`) |
| `growth-room/`, `ops/` | Live Static Preview | Static Vite builds of `apps/web` and `apps/ops` backed by `packages/db/src/browser-demo.ts` for interactive `Static Preview · Demo Data` browsing on GitHub Pages |
| `packages/schemas/` | Stage 1A-5 | Versioned Zod contracts (`schemaVersion: "1.0.0"` + platform entities) & Section 05 deterministic capacity-aware forecast engine |
| `packages/design-system/` | Stage 1B | Locked editorial & diagnostic studio tokens + Two-Layer Truth epistemic badge specs |
| `packages/policy/` | Stage 1B-4 | Tenant isolation guard, L0-L3 execution policy & spend/dry-run/rollback guards, adversarial `Ask Pimento` prompt-injection firewall, `k >= 10` consented cohort privacy aggregator |
| `packages/domain/` | Stage 3-5 | Living Business Twin (CRM-calibrated forecasts), Multi-Location Rollup & Territory Cannibalization analyzer, Schema.org `OfferCatalog` builder, Enterprise hybrid base + verified incremental outcome incentive calculator |
| `packages/integrations/` | Stage 2-3 | Scoped OAuth connectors (GBP, GA4, GSC, Google Ads Data Manager offline conversions, Meta Ads) + PHI-stripping read-only CRM sync (Jobber, ServiceTitan, Housecall Pro, Dentrix) with explicit `unavailable` handling |
| `packages/intelligence/` | Stage 3-4 | Forecast backtesting (MAE/MAPE/bias bounds), PostGIS Layered Atlas with explicit gap disclosure, Controlled Experimentation Registry (keeping failed tests visible), tenant-scoped read-only `Ask Pimento`, Consented Pimento Network benchmarks |
| `packages/db/` | Stage 1B-5 | 5 versioned PostgreSQL + PostGIS migrations (strict RLS, append-only `growth_ledger` SQL trigger, spatial GIST indexes, small-cohort check constraint), tenant-isolated `PlatformStore`, R2 key builder, and browser-safe `browser-demo.ts` |
| `tools/collector/` | Stage 1A | Lean CLI collector (`npm run collect`), SSRF validator, USD `CostTracker`, 5x5 WGS84 grid, passive Website/PageSpeed/Playwright, DataForSEO Maps, Google Places Reputation |
| `services/collector/` | Stage 1B | Tier 1 cheap pre-screen ($0 passive) -> Tier 2 full 6-pillar orchestrator adding Listings/NAP probe, search-grounded AI Discovery (labeled surfaces), and Social/Ad Transparency |
| `services/workflows/` | Stage 1B-3 | Public intake -> Tier 1/2 -> redaction/expiring signed Studio link, Pulse monitoring with deduplication & cooldowns, Weekly Growth Brief generator, policy-bounded L2/L3 execution -> Growth Ledger |
| `services/studio-edge/` | Stage 1A / Frontier T3 | Cloudflare Worker + private R2 HMAC-SHA256 expiring signed-link gateway (`X-Robots-Tag: noindex, nofollow`), SSRF-safe `/api/live-checkup` SSE passive quick scan, and `/api/edge/benchmarks` + `injectRegionalBenchmarksHtml` with `k >= 10` cohort suppression. Added 2026-12-08 (D1 schema in `schema.sql`): `/api/claim` + `/api/lead` intake (honeypot, Turnstile, rate limit, Email Service alert to the owner), `/api/track` read receipts for signed links (open and "good time to call" alerts), `/api/ask` report-only answers with citations (daily budget cap, per-visitor limit, cost recorded), Web Push (`/api/push/*`, payload-less VAPID), and owner-only `/api/ops/activity` + `/api/ops/push` (Bearer `ADMIN_KEY`). |
| `pipeline/` | Owner tool | Noindex page that lists who opened their private checkup, what they read, and every claim and checkup request, from `/api/ops/activity`. |
| `tests/` | Verification | `tests/studio-data.test.mjs` (sample economics: full plan beats the default Growth fee in all four samples) and Playwright UI tests in `tests/ui/` for the Studio and Growth Room (`npm run test:ui`; build the Growth Room first). |
| `services/api/` | Stage 1B-5 | Unified tenant-isolated Platform HTTP API powering `apps/web`, `apps/ops`, and `/fieldnotes/` |
| `apps/web/` | Stage 2-5 | TypeScript + React + Vite Client Growth Room (5-question executive view, locked baseline, Growth Ledger, Pulse, Weekly Briefs, Living Twin, Layered Atlas, Experiments, `Ask Pimento`, Multi-Location & Enterprise Catalog, one-click JSON export) |
| `apps/ops/` | Stage 2-5 | TypeScript + React + Vite Mission Control `/ops/` console (intake redaction queue, signed invite publishing, per-client API + labor gross margin dashboard, L2/L3 policy execution queue, outreach suppression registry, consented network benchmarks) |

---

## 2. Stage Progress & Exit Gate Summary

- **Stage 0:** Complete & Exit Gate Passed (merged via PR #1).
- **Stage 1A:** Paused per user direction ("Skip 1a for now"); Tasks 1-3 tooling sits ready on standby.
- **Stages 1B through 5:** Complete, verified across all 10 automated test suites, and deployed as interactive static previews (`growth-room/`, `ops/`, `fieldnotes/`) on GitHub Pages.
- **2026 Frontier Web Overhaul (Tiers 1 to 3):** Complete & verified across all 12 items (Cross-Document View Transitions, Speculation Rules, Scroll-Driven CSS, Popover/Anchor API, Container Queries & `oklch` color-mix, tactile paper grain & ROI odometer interpolation, dark-instrument MapLibre + 2.5D Relief pitch toggle, Web Share API & PWA manifest, mobile bottom-sheet Provenance Drawer & accessible X-Ray slider, Edge SSE 8-Second Passive Quick Scan with strict SSRF guard, Edge regional benchmark injection with `k >= 10` suppression, plus `llms.txt`, OfferCatalog/FAQPage JSON-LD, and progressive WebMCP tools).

---

## 3. Infrastructure & Production Deployment Readiness (External Credentials Needed When Going Live)

When ready to deploy to live production environments (dev/staging/prod):
1. Provision managed **PostgreSQL + PostGIS** and apply `packages/db/migrations/001..005`.
2. Provision private **Cloudflare R2** bucket + deploy `services/studio-edge` with `STUDIO_SIGNING_SECRET`, and place `apps/ops` behind **Cloudflare Access**.
3. For the Studio and Growth Room live features: `wrangler d1 create pimento-edge`, apply `services/studio-edge/schema.sql`, verify the owner inbox as an Email Service destination, set secrets `ADMIN_KEY`, `TURNSTILE_SECRET` (optional), `ANTHROPIC_API_KEY`, `VAPID_PRIVATE_JWK` (from `scripts/vapid-keys.mjs`), fill the vars in `wrangler.toml.example`, then set `data-edge` on `studio/index.html` and `apps/web/index.html`.
4. Configure live OAuth apps (GBP, GA4, GSC, Google Ads Data Manager, Meta Ads, read-only CRMs) and budgeted collector API keys in environment secrets (never committed to Git).
