# Pimento Works Repository State (`STATE.md`)

**Last Updated:** 2026-12-07
**Active Branch:** `feat/stage-0-alignment-and-1a-foundation`
**Current Stage:** Stage 0 Complete (Exit Gate Passed) | Stage 1A Technical Foundation Complete (Tasks 1-3 Verified) | Awaiting External Inputs for Stage 1A Live Pilots (Task 4)

---

## 1. Repository Inventory

| Path | Role | Status |
| --- | --- | --- |
| `MASTER_BRIEF.md`, `AGENTS.md`, `ARCHITECTURE.md`, `DECISIONS.md`, `STATE.md`, `POLICIES.md` | Canonical 6-file documentation spine (v2.1) | Complete & committed |
| `index.html`, `styles.css`, `app.js` | Public marketing page, embedded Demo Data Studio preview, capacity/margin-aware calculators, locked Foundation Sprint + Growth/Expansion pricing, intake wizard | Stage 0 aligned & verified |
| `studio/index.html`, `studio/studio.css`, `studio/studio.js` | Standalone Interactive Checkup Studio + Client Growth Room Demo preview with Two-Layer Truth UI, 30/60/90-day roadmap, capacity + margin ROI, "How we checked this" drawer, MapLibre GL JS + accessible table toggle, real X-Ray screenshot slot, and live `CheckupReport v1.0.0` hydration | Stage 0 & Stage 1A Task 3 complete & verified |
| `packages/schemas/` | Versioned Zod contracts (`schemaVersion: "1.0.0"`) + deterministic Section 05 capacity-aware forecast engine + 7 unit tests | Stage 1A Task 1 complete (7/7 tests passing) |
| `tools/collector/` | Lean CLI collector (`npm run collect`) with SSRF guard, per-run USD `CostTracker`, 5x5 WGS84 geo-grid, passive Website/PageSpeed/Playwright adapter, DataForSEO Maps adapter, Google Places Reputation adapter, explicit `unavailable` states + 6 unit tests | Stage 1A Task 2 complete (6/6 tests passing) |
| `services/studio-edge/` | Cloudflare Worker + private R2 HMAC-SHA256 expiring signed-link gateway (`X-Robots-Tag: noindex, nofollow`, path-traversal protection) + 3 unit tests | Stage 1A Task 3 complete (3/3 tests passing) |
| `brand/`, `fonts/`, `images/`, `media/` | Brand marks, self-hosted WOFF2 fonts, photography, showreel | Preserved intact |

---

## 2. Stage Progress & Exit Gate Status

### Stage 0: Repo Ground-Truth Alignment & Canonical Doc Spine
- [x] Task 1: Canonical `MASTER_BRIEF.md` (v2.1) + 5-file documentation spine created
- [x] Task 2: Removed all V1-excluded features from `index.html`, `app.js`, and `studio/`
- [x] Task 3: Updated offer & pricing math across `index.html`, `app.js`, `studio/index.html`, `studio/studio.js` (Foundation Sprint `$2,500-$4,500` one-time, Growth `$2,500-$4,500/mo` default `$3,000/mo`, Expansion `$5,000-$8,500+/mo`, Enterprise Custom, direct media spend separated)
- [x] Task 4: Upgraded Studio with `Demo Data` labeling, Two-Layer Truth UI (locked observed/demo baseline), 30/60/90-day Action Plan roadmap, deterministic capacity + contribution margin ROI math, "How we checked this" provenance drawer, and honest homepage preview labels
- [x] **Stage 0 Exit Gate PASSED:** Zero V1 exclusions, zero fictional `Measured` labels, deterministic capacity+margin math verified, Playwright responsive checks passed at **390px** and **1440px** with zero horizontal overflow and zero console errors, keyboard tablist & Escape dialog navigation verified, zero em dashes across repo

### Stage 1A: Concierge Live-Data Collector & Metro Atlanta Pilots
- [x] Task 1: Versioned TypeScript + Zod schemas (`packages/schemas`, `schemaVersion: "1.0.0"`) + deterministic capacity-aware forecast engine + unit tests (7/7 passing)
- [x] Task 2: Lean CLI collector (`tools/collector`) with SSRF URL/DNS protection, `CostTracker` budget cap, passive HTML/PageSpeed/Playwright adapter, DataForSEO 5x5 Maps adapter, Google Places Reputation adapter, zero silent synthetic fallbacks + unit tests (6/6 passing)
- [x] Task 3: Live JSON hydration in `studio/studio.js` (E2E Playwright verified), MapLibre GL JS progressive backdrop + accessible Map/Table toggle, real mobile screenshot support in X-Ray, and Cloudflare Worker + R2 signed-link gateway (`services/studio-edge`, 3/3 tests passing)
- [ ] Task 4: Execute 5-10 Metro Atlanta concierge pilots (awaiting live API credentials & founder target list)
- [ ] **Stage 1A Exit Gate:** Pending 5-10 real Metro Atlanta pilot runs, documented cost-per-checkup and review minutes, <60s owner comprehension validation, and walkthrough bookings

---

## 3. Active Blockers (External Inputs Required to Start Stage 1A Task 4 Pilots)

1. **Budgeted Data Provider API Keys (configure in local `.env` from `.env.example`):**
   - `PAGESPEED_API_KEY` (Google PageSpeed Insights API, optional for higher quota)
   - `DATAFORSEO_LOGIN` & `DATAFORSEO_PASSWORD` (5x5 local geo-grid Maps/Local Finder API, ~$0.05 per 25-point run)
   - `GOOGLE_PLACES_API_KEY` (Google Places API New, ~$0.032 per business lookup)
2. **Metro Atlanta Target Business List (10-15 candidates -> 5-10 pilots):**
   - Business name, city, website URL, primary service keyword, center lat/lng (HVAC, plumbing, electrical, roofing).
3. **Cloudflare R2 + Worker Deployment (`services/studio-edge/`):**
   - Create private R2 bucket `pimento-studio-reports-private` and set `STUDIO_SIGNING_SECRET` via `wrangler secret put`.

---

## 4. Verification Commands

```bash
# Strict TypeScript check across all Stage 1A packages
npm run typecheck

# Run all 16 automated unit tests (schemas, forecast math, SSRF, cost guard, collector, edge worker)
npm test

# Verify zero em dashes across repository (excluding node_modules)
rg -n "\u2014" --glob '!node_modules/**' --glob '!package-lock.json' .

# Run lean CLI collector for a prospect (outputs to gitignored .local-runs/<slug>/)
npm run collect -- --name "Peachtree Comfort HVAC" --city "Decatur, GA" --url "https://example.com" --keyword "ac repair near me" --lat 33.7748 --lng -84.2963 --screenshots
```

---

## 5. Pilot Telemetry Log (Stage 1A Template)

| Pilot # | Business (Redacted Slug) | Trade & City | API Cost ($) | Run Time (s) | Review Mins | 60s Comprehension | Walkthrough Booked | Offer Reaction |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| _Pending_ | _Awaiting Stage 1A pilot targets & API keys_ | - | - | - | - | - | - | - |
