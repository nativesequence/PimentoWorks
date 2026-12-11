# Pimento Works Contributor & Agent Guidelines (`AGENTS.md`)

This file defines mandatory operating rules for every human contributor and AI coding agent working in `nativesequence/PimentoWorks`.

---

## 1. Governing Documentation Spine

Before editing code or copy, read and obey all six canonical documents at the repository root:
1. `MASTER_BRIEF.md` (v2.1 canonical product, offer, and math specification)
2. `AGENTS.md` (this file: workflow, editorial, safety, and release gate rules)
3. `ARCHITECTURE.md` (current static layout, Stage 1A bridge, target monorepo, Postgres/PostGIS + R2 contracts)
4. `DECISIONS.md` (locked brand tokens, pricing, Option 2 scope, Layer C add-on (ADR-009), architecture decisions)
5. `STATE.md` (current repo inventory, completed milestones, active blockers, next tasks)
6. `POLICIES.md` (evidence taxonomy, Two-Layer Truth UI, tenant isolation, agent authority levels, client ownership)
7. `AUTOMATIONS_BRIEF.md` (canonical Layer A + Layer B automation catalog, the Layer C catalog, and the one doc that states the counts)

Update `STATE.md` whenever a stage task, exit gate, or blocker status changes.

---

## 2. Hard Copy & Editorial Rules

1. **Zero Em Dashes:** NEVER use em dashes (`U+2014` or HTML entity `&` + `mdash;`) anywhere in HTML, JS, CSS, TS, JSON copy, or Markdown documentation. Use commas, colons, parentheses, periods, or spaced hyphens (` - `) only where appropriate. Verify with `rg -n "\u2014" .` before committing.
2. **Layer C Launch Gate (ADR-009):** Layer C client communications are an approved add-on, but NEVER advertise, imply, sell, or switch on a Layer C capability until its launch gates are checked in `STATE.md` section 5. Until then, existing public copy saying Pimento does not offer these stays as it is. The Layer C capabilities are:
   - C1: 24/7 AI voice receptionist and overflow answering
   - C2: Missed-call SMS text-back
   - C3: Automated quote and estimate follow-up by SMS
   - C4: Past-customer reactivation and SMS promotions
   - C5: Two-way CRM booking and dispatch write-back
   - C6: Dental and medical versions that handle PHI (BAA-covered platform only)

   Once launched, Layer C copy must follow `POLICIES.md` section 7: never imply the AI is a person, never promise every call answered or every lead booked, and never attribute a booking to Layer C without the platform record.
3. **Locked Offer & Pricing Fidelity:**
   - Free Checkup Studio -> Foundation Sprint ($2,500-$4,500 one-time, 30 days) -> Growth ($2,500-$4,500/mo, default $3,000/mo) / Optional Workflow Automation Sprint ($2,500-$4,500 one-time) / Expansion ($5,000-$8,500+/mo) / Enterprise (Custom).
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
- [ ] **Layer C launch audit:** No Layer C capability is advertised in `index.html`, `app.js`, `studio/` or other public copy unless its launch gates are checked in `STATE.md` section 5, and launched capabilities follow `POLICIES.md` section 7.
- [ ] **Evidence integrity audit:** Zero fictional demo records labeled `Measured`; observed data locked when toggles change; "How we checked this" drawer shows source, timestamp, method, and limitations.
- [ ] **Deterministic math check:** Capacity cap (`min(potential, capacity)`) and contribution margin % active and verified by unit tests.
- [ ] **Responsive & Accessibility check:** Visual and functional check passed at **390px** (mobile) and **1440px** (desktop), zero horizontal overflow, full keyboard navigation (Tab, Enter/Space, Escape on modals/drawers, arrow keys on tablists), WCAG 2.2 AA contrast and focus rings intact.
- [ ] **Automated tests:** All schema, math, SSRF, collector, and edge worker unit tests pass cleanly.
