# Pimento Works System Architecture (`ARCHITECTURE.md`)

---

## 1. Current Production Layout (Stage 0 / Stage 1A Static Bridge)

The public site and Checkup Studio deploy cleanly as static assets with zero runtime dependencies on the public marketing shell:

```text
PimentoWorks/
├── index.html                  # Public marketing page (Metro Atlanta local growth partner)
├── styles.css                  # Warm editorial design system & responsive layout
├── app.js                      # Interactive sample studio preview, ROI & consolidation calculators, wizard
├── studio/
│   ├── index.html              # Private Interactive Checkup Studio + Client Growth Room preview
│   ├── studio.css              # Dark diagnostic instrument UI + drawer & table styles
│   └── studio.js               # Two-Layer Truth UI, capacity-aware ROI engine, live JSON hydration, MapLibre GL JS
├── brand/                      # SVG mark and brand board assets
├── fonts/                      # Self-hosted WOFF2 (Cabinet Grotesk, Satoshi, Gambetta, Caveat)
├── images/                     # Photography assets
├── media/                      # Showreel video & poster
├── packages/
│   └── schemas/                # Stage 1A: Versioned Zod contracts (v1.0.0) + deterministic forecast engine + unit tests
├── tools/
│   └── collector/              # Stage 1A: Lean CLI collector (Playwright, PageSpeed, DataForSEO/Places, SSRF & cost guard)
├── services/
│   └── studio-edge/            # Stage 1A: Cloudflare Worker + R2 signed expiring token gateway (X-Robots-Tag: noindex)
└── .local-runs/                # Gitignored local pilot outputs (report.json + real screenshots)
```

---

## 2. Stage 1A Concierge Live-Data Pipeline

```text
[CLI Collector: tools/collector]
   ├── SSRF URL Validator + CostTracker (budget cap)
   ├── Website & Tracking Adapter (Passive HTML DOM + PageSpeed Insights Lab/Field + Playwright 390x844 & 1440x900)
   ├── Maps & 5x5 Visibility Adapter (DataForSEO Maps/Local Finder API -> 25 lat/lng intersections)
   └── Reputation & Identity Adapter (Google Places API -> rating, review velocity, NAP snapshot)
         │
         ▼ validates against packages/schemas (CheckupReport v1.0.0)
[.local-runs/<slug>/report.json + mobile.png + desktop.png]
         │
         ▼ manual operator review, fact-check & redaction -> upload to private R2
[Cloudflare R2 Private Bucket: tenants/<tenant_id>/reports/<report_id>/]
         │
         ▼ signed expiring HMAC token (?token=...) with X-Robots-Tag: noindex, nofollow
[Cloudflare Worker: services/studio-edge]
         │
         ▼ hydrates JSON + signed screenshot URLs
[studio/index.html + studio/studio.js (MapLibre GL JS + Accessible Table + Two-Layer Truth UI)]
```

---

## 3. Target Monorepo Architecture (Stage 1B+)

Once Stage 1A pilots validate the Checkup Studio wedge (5-10 real Metro Atlanta businesses), the platform graduates to a TypeScript monorepo without losing design craft or sub-second static public pages:

```text
apps/
  web/                  # React + Vite SSR/SSG: pimentoworks.com, interactive Studio, authenticated Client Growth Room
  ops/                  # Mission Control console behind Cloudflare Access (pipeline, redaction queue, margin dashboard)
services/
  collector/            # Cloudflare Workers + Queues/Workflows + dedicated Playwright headless runtime
  workflows/            # Scheduled Pulse guardrails, Weekly Growth Briefs, tiered Tier-1 -> Tier-2 collection
packages/
  domain/               # Core entities, Business Twin, deterministic forecast calibration
  schemas/              # Canonical Zod & OpenAPI/JSON-Schema contracts (shared across web, ops, collector)
  intelligence/         # Opportunity ranking, Atlas layer math, experiment evaluation
  design-system/        # Brand tokens, Two-Layer Truth epistemic badges, accessible primitives
  integrations/         # Scoped OAuth connectors (GBP, GA4, GSC incl. Google AI performance, Google Ads Data Manager, Meta Ads, read-only CRMs)
  policy/               # Authority tiers (Observe/Recommend/Prepare/Execute), spend guards, SSRF & tenant guards
```

---

## 4. Target Persistence Contracts (PostgreSQL + PostGIS & Cloudflare R2)

### Single-DB PostgreSQL + PostGIS
- **Core Multi-Tenant Entities:** `tenants`, `workspaces`, `users`, `memberships`, `businesses`, `locations` (with `GEOGRAPHY(Point, 4326)`).
- **Evidence & Checkup Entities:** `collection_runs` (cost ledger, tier, status), `evidence_records` (epistemic status, source, timestamp, method, limitations, raw artifact pointer), `market_cells` (5x5 PostGIS points, keyword, rank, top-3 rivals), `opportunities`, `checkup_reports` (`schema_version`, redacted JSON payload), `invitations` (expiring signed token hashes, revocation state).
- **Managed Operations (Stage 2+):** `growth_ledger` (append-only PostgreSQL table with hypothesis, approval, actor, diff, verification test, deployment time, outcome, limitations, rollback), `pulse_checks`, `pulse_incidents`, `weekly_briefs`, `experiments`.
- **Tenant Isolation:** Every tenant-scoped table carries `tenant_id NOT NULL` enforced via PostgreSQL Row-Level Security (RLS) policies plus explicit service-layer tenant assertions. Cross-tenant access is verified via negative integration tests.

### Cloudflare R2 Artifact Storage
- **Key Prefix Contract:** `tenants/{tenant_id}/runs/{run_id}/{artifact_name}` (e.g., `report.redacted.json`, `mobile-390x844.png`, `desktop-1440x900.png`).
- **Delivery Contract:** Never exposed via public bucket listing. Served strictly through signed, expiring Worker endpoints returning:
  - `X-Robots-Tag: noindex, nofollow`
  - `Cache-Control: private, no-store`
  - `X-Content-Type-Options: nosniff`

---

## 5. Google AI Performance Reporting (Search Console, ADR-008)

Authenticated, client-permissioned collection only. The public prospect collector never touches it.

```text
[Client grants read-only Search Console access (webmasters.readonly), tokens stored server-side per tenant]
   │
   ▼ sites.list -> classifySearchConsoleProperty()  (domain | url_prefix | platform "sc-creator-profile:")
[Strategist confirms property -> client/branch mapping (brand-level for shared profiles)]
   │
   ▼ buildGenerativeAiQuery(): scope "generativeAi", type web | webMultimodal | discover,
   │   dimensions page/date/country/device (never query), history floor 2026-05-18 or profile verification date
[fetchGenerativeAiPerformance()]  paginate (rowLimit <= 25,000), named states on every failure
   │
   ▼ replaceWindowRows() refreshes recent days without double counting
[PostgreSQL evidence_records: property, search type, scope, dimensions, window, retrievedAt, aggregation]
   │
   ▼ compareGoogleAiWindows() (28 vs prior 28, low-volume flag), combineGoogleAiSnapshots(), rollupPagesByLocation()
[Growth Room: Verified Google performance | Observed AI answers | Business outcomes]
```

- Code: `packages/integrations/src/search-console.ts` (pure functions, transport injected; tests in `search-console.test.ts`).
- Live transport, OAuth client and scheduled refresh are not built yet (`STATE.md`).
- Reconciliation: spot-check totals against the Search Console interface with the same property, dates, scope and filters before a client sees them.
- BigQuery bulk export (platform properties are included) is deferred until a multi-property client needs daily joins.
