# Pimento Works Contributor & Agent Guidelines (`AGENTS.md`)

This file defines mandatory operating rules for every human contributor and AI coding agent working in `nativesequence/PimentoWorks`.

---

## 1. Governing Documentation Spine

Before editing code or copy, read and obey all six canonical documents at the repository root:
1. `MASTER_BRIEF.md` (v2.1 canonical product, offer, and math specification)
2. `AGENTS.md` (this file: workflow, editorial, safety, and release gate rules)
3. `ARCHITECTURE.md` (current static layout, Stage 1A bridge, target monorepo, Postgres/PostGIS + R2 contracts)
4. `DECISIONS.md` (locked brand tokens, pricing, Option 2 scope & Layer C exclusions, architecture decisions)
5. `STATE.md` (current repo inventory, completed milestones, active blockers, next tasks)
6. `POLICIES.md` (evidence taxonomy, Two-Layer Truth UI, tenant isolation, agent authority levels, client ownership)
7. `AUTOMATIONS_BRIEF.md` (canonical Layer A + Layer B automation catalog, the one doc that states the workflow count, and Layer C firewall)

Update `STATE.md` whenever a stage task, exit gate, or blocker status changes.

---

## 2. Hard Copy & Editorial Rules

1. **Zero Em Dashes:** NEVER use em dashes (`U+2014` or HTML entity `&` + `mdash;`) anywhere in HTML, JS, CSS, TS, JSON copy, or Markdown documentation. Use commas, colons, parentheses, periods, or spaced hyphens (` - `) only where appropriate. Verify with `rg -n "\u2014" .` before committing.
2. **Layer C V1 Exclusion Claims (Safe Layer A + Layer B Only):** Option 2 explicitly includes Layer A weekly guardrails and Layer B CRM-native and human-approved (`L2`) internal operational workflows (`AUTOMATIONS_BRIEF.md`). NEVER advertise, imply, or include **Layer C** autonomous consumer-facing capabilities in V1:
   - 24/7 AI/voice call reception or overflow reception
   - Automated missed-call SMS text-back bots
   - Unsupervised automated outbound quote/estimate follow-up SMS bots
   - Automated outbound past-customer reactivation bots or automated SMS promo blasts
   - Unapproved two-way CRM dispatch write-back bots or PHI-exposing medical workflows
3. **Locked Offer & Pricing Fidelity:**
   - Free Checkup Studio -> Foundation Sprint ($2,500-$4,500 one-time, 30 days) -> Growth ($2,500-$4,500/mo, default $3,000/mo) / Optional Workflow Automation Sprint ($2,500-$4,500 one-time) / Expansion ($5,000-$8,500+/mo) / Enterprise (Custom).
   - Owner-approved ADR-009 adds Quick Fix ($500 one-time), Owner’s Growth Desk ($500/mo), and Growth Desk Plus ($1,000/mo). Desk clients implement; no managed execution. Follow `docs/SMALL_BUSINESS_OFFERS.md`.
   - Media spend is always explicitly separated and paid directly to ad platforms with zero markup.
   - Never revert to legacy `$1,850/mo` pricing.
4. **Honest Evidence Labeling:**
   - Fictional preset businesses MUST be labeled `Demo Data`, never `Measured` or `Verified`.
   - Fix toggles MUST NEVER fabricate simulated map rankings or simulated AI search citations. Observed/Demo baseline data remains locked; toggles only update the Modeled Scenario, Selected Action Plan, and 30/60/90-Day Roadmap.
   - AI visibility copy follows `POLICIES.md` section 6: sampled AI answers are `Observed` (name the service, question and date); Search Console Google AI data is `Verified` and Google-only. Never claim exact prompts, searcher location, AI "rankings", guaranteed citations, or that an AI impression produced a booking.
   - Public commitment copy must match `MASTER_BRIEF.md` commercial terms (90-day initial Growth term, then month-to-month). Never write "no commitment" or "no contract".

---

## 3. Technical & Safety Boundaries

1. **Passive-Only Prospect Collection:** The collector (`tools/collector/`) MUST inspect public prospect websites passively (HTTP GET / headless browser read-only DOM inspection). NEVER submit forms, trigger phone callbacks, book fake appointments, or bypass logins/CAPTCHAs on prospect websites.
2. **SSRF Protection:** Any URL passed to a collector or server-side fetcher MUST pass strict SSRF validation blocking non-HTTP(S) schemes, localhost/loopback, link-local metadata endpoints (`169.254.169.254`), and RFC1918/ULA private IP ranges.
3. **Explicit Budget Caps & Zero Silent Fallbacks:** Paid external API adapters (DataForSEO, Google Places, grounded AI probes) MUST record exact per-call costs against a per-run budget cap. If an API key is missing, a budget cap is hit, or a request fails, return an explicit `unavailable` or `error` state with reason. NEVER silently substitute synthetic or cached mock numbers.
4. **No Prospect PII or Private Artifacts in Git:** Never commit live prospect `report.json` files, live prospect screenshots, API keys, or `.env` files to Git. Local collector output goes into `.local-runs/` (gitignored) and production artifacts go into private tenant-prefixed Cloudflare R2 buckets served with `X-Robots-Tag: noindex, nofollow`.
5. **Preserve Design Craft & Brand Tokens:** Keep the warm paper editorial craft (`#f2e8d2`, `#a33226`, `#3d5635`, `#cfa14b`, `#221f1a`) on the sales site and high-craft dark diagnostic instrument styling (`#141713`, `#1c201a`, `#e25944`, `#5aa36d`, `#d9ac52`) in `/studio/`, using the self-hosted fonts in `/fonts/`.

---

## 4. Release & Stage Exit Gates

Before merging any branch or declaring a stage complete, verify all applicable checks:

- [ ] **Em-dash check:** `rg -n "\u2014" .` returns zero matches.
- [ ] **V1 exclusion audit:** No excluded V1 capabilities appear in `index.html`, `app.js`, or `studio/`.
- [ ] **Evidence integrity audit:** Zero fictional demo records labeled `Measured`; observed data locked when toggles change; "How we checked this" drawer shows source, timestamp, method, and limitations.
- [ ] **Deterministic math check:** Capacity cap (`min(potential, capacity)`) and contribution margin % active and verified by unit tests.
- [ ] **Responsive & Accessibility check:** Visual and functional check passed at **390px** (mobile) and **1440px** (desktop), zero horizontal overflow, full keyboard navigation (Tab, Enter/Space, Escape on modals/drawers, arrow keys on tablists), WCAG 2.2 AA contrast and focus rings intact.
- [ ] **Automated tests:** All schema, math, SSRF, collector, and edge worker unit tests pass cleanly.
