# Pimento Works Repository State (`STATE.md`)

**Last Updated:** 2026-12-07
**Active Branch:** `feat/stage-0-alignment-and-1a-foundation`
**Current Stage:** Stage 0 in progress -> preparing Stage 0 Exit Gate & Stage 1A technical foundation

---

## 1. Repository Inventory

| Path | Role | Status |
| --- | --- | --- |
| `MASTER_BRIEF.md`, `AGENTS.md`, `ARCHITECTURE.md`, `DECISIONS.md`, `STATE.md`, `POLICIES.md` | Canonical 6-file documentation spine (v2.1) | Created in Stage 0 |
| `index.html`, `styles.css`, `app.js` | Public marketing page, embedded sample Studio preview, revenue & consolidation calculators, intake wizard | Updating in Stage 0 for V1 scope, locked pricing & Demo Data clarity |
| `studio/index.html`, `studio/studio.css`, `studio/studio.js` | Standalone Interactive Checkup Studio + Client Growth Room preview | Upgrading in Stage 0 (Two-Layer Truth UI, capacity-aware ROI, "How we checked this" drawer) & Stage 1A (live JSON hydration, MapLibre GL JS + table toggle, real X-Ray screenshot) |
| `brand/`, `fonts/`, `images/`, `media/` | Brand marks, self-hosted WOFF2 fonts, photography, showreel | Preserved intact |
| `packages/schemas/` | Versioned Zod contracts (`schemaVersion: "1.0.0"`) + deterministic forecast engine + unit tests | Planned for Stage 1A Task 1 (after Stage 0 gate passes) |
| `tools/collector/` | Lean CLI collector (Playwright, PageSpeed, DataForSEO/Places, SSRF & cost guard) | Planned for Stage 1A Task 2 (after Stage 0 gate passes) |
| `services/studio-edge/` | Cloudflare Worker + R2 expiring signed token gateway (`X-Robots-Tag: noindex, nofollow`) | Planned for Stage 1A Task 3 (after Stage 0 gate passes) |

---

## 2. Stage Progress & Exit Gate Status

### Stage 0: Repo Ground-Truth Alignment & Canonical Doc Spine
- [x] Task 1: Canonical `MASTER_BRIEF.md` (v2.1) + 5-file documentation spine created
- [x] Task 2: Remove all V1-excluded features from `index.html`, `app.js`, and `studio/`
- [x] Task 3: Update offer & pricing math across `index.html`, `app.js`, `studio/index.html`, `studio/studio.js` (Foundation Sprint `$2,500-$4,500` one-time, Growth `$2,500-$4,500/mo` default `$3,000/mo`, Expansion `$5,000-$8,500+/mo`, Enterprise Custom, direct media spend separated)
- [x] Task 4: Fix Studio evidence integrity (`Demo Data`, Two-Layer Truth UI locking observed/demo baseline, 30/60/90-day Action Plan roadmap, deterministic capacity + contribution margin ROI formula, "How we checked this" provenance drawer, homepage preview Demo Data labels)
- [x] Exit Gate: Verified zero V1 exclusions, zero fictional `Measured` labels, deterministic capacity+margin math, responsive 390px & 1440px zero-overflow pass, keyboard tablist & dialog navigation intact, zero em dashes across repo

### Stage 1A: Concierge Live-Data Collector & Metro Atlanta Pilots
- [ ] Task 1: Versioned TypeScript + Zod schemas (`packages/schemas`) + unit tests
- [ ] Task 2: Lean CLI collector (`tools/collector`) with passive Website/Tracking (Playwright + PageSpeed), Maps 5x5 (DataForSEO), Reputation/Identity (Places), SSRF validation, cost ledger, explicit `unavailable`/`error` states
- [x] Task 3 (Frontend): Live JSON hydration (`?report=` / `?token=&api=`) in `studio/studio.js` + MapLibre GL JS progressive backdrop + accessible Map/Table toggle + real mobile screenshot slot in Before/After Site X-Ray
- [ ] Task 3 (Edge Gateway): Lightweight Cloudflare Worker + R2 expiring signed token endpoint (`services/studio-edge`) with `X-Robots-Tag: noindex, nofollow`
- [ ] Task 4: Execute 5-10 Metro Atlanta concierge pilots (blocked on live API keys & founder target list)

---

## 3. Active Blockers (External Inputs Required for Stage 1A Live Pilots)

1. **Data Provider API Keys & Daily/Per-Run Budget Caps:**
   - `PAGESPEED_API_KEY` (Google PageSpeed Insights API, optional for higher quota)
   - `DATAFORSEO_LOGIN` & `DATAFORSEO_PASSWORD` (5x5 local geo-grid Maps/Local Finder API)
   - `GOOGLE_PLACES_API_KEY` (Google Places API for rating, review velocity, NAP snapshot)
   - Optional grounded AI search probe credentials (if enabling live AI surface checks)
2. **Metro Atlanta Target Business List (10-15 candidates -> 5-10 pilots):**
   - Business name, city, website URL, primary service keyword, center lat/lng (HVAC, plumbing, electrical, roofing).
3. **Cloudflare R2 + Worker Deployment Secrets:**
   - R2 bucket binding and `STUDIO_SIGNING_SECRET` for expiring private invite links.

---

## 4. Pilot Telemetry Log (Stage 1A Template)

| Pilot # | Business (Redacted Slug) | Trade & City | API Cost ($) | Run Time (s) | Review Mins | 60s Comprehension | Walkthrough Booked | Offer Reaction |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| _Pending_ | _Awaiting Stage 1A pilot targets & API keys_ | - | - | - | - | - | - | - |
