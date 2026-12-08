# Architectural & Product Decisions (`DECISIONS.md`)

Canonical decision log for Pimento Works. Locked decisions require explicit founder approval to revisit.

---

## ADR-001: Locked Brand Identity & Design Tokens
- **Status:** Locked
- **Context:** Pimento Works pairs Southern craft warmth on the public marketing site with precision diagnostic instrumentation in the Checkup Studio.
- **Decision:**
  - **Public Editorial Palette (`styles.css`):** Warm Paper `#f2e8d2` (`--paper`), Soft Paper `#faf5e8` (`--paper-soft`), Espresso Ink `#221f1a` (`--ink`), Dusk Dark `#1c2219` (`--dusk`), Pimento Red `#a33226` / `#c44234` (`--pimento` / `--pimento-hi`), Deep Pine Green `#3d5635` (`--pine`), Mustard Gold `#cfa14b` (`--gold`).
  - **Studio Diagnostic Palette (`studio/studio.css`):** Deep Charcoal `#141713` (`--bg`), Instrument Surface `#1c201a` (`--surface`), Raised Surface `#242921` (`--surface-2`), Warm Ink `#f5f1e6` (`--ink`), Pimento `#c94432` / `#e25944`, Pine `#5aa36d`, Gold `#d9ac52`.
  - **Self-Hosted Typography (`/fonts/`):** `Cabinet Grotesk` (display 500/700/800), `Satoshi` (body 400/500/700), `Gambetta` (editorial serif italic), `Caveat` (handwritten annotations on public site), system monospace for tabular telemetry.
  - **Editorial Rule:** Zero em dashes across all copy and documentation.

---

## ADR-002: V1 Scope Boundaries & Layer C Exclusions (Amended for Option 2)
- **Status:** Locked (Option 2 Founder Amendment)
- **Context:** Early drafts advertised AI receptionists, missed-call SMS text-back, and unsupervised autonomous agents, which create high TCPA/HIPAA compliance risk and operational fragility before the core managed growth engine is proven. However, local owners actively want safe internal office workflows, CRM-native activations, and approval-gated AI co-pilots configured alongside growth.
- **Decision:** Pimento Works V1 includes **Layer A** (automated diagnostics, 5x5 Maps monitoring, uptime/form/tag guardrails, weekly Growth Briefs, Growth Ledger) and **Layer B** (CRM-native automations inside client-owned Jobber/ServiceTitan/Housecall Pro/HubSpot/Dentrix accounts plus human-in-the-loop `L2` operational workflows: instant internal lead triage, unclosed estimate watchdogs, field-photo-to-GBP pipelines, review reply co-pilots, and read-only closed-loop CRM attribution, documented in `AUTOMATIONS_BRIEF.md`). **Layer C** remains strictly excluded from V1: zero 24/7 AI voice receptionists, zero automated missed-call SMS text-back bots, zero unsupervised outbound quote-chasing SMS bots, zero automated cold/past-customer SMS blasts, zero unapproved two-way CRM dispatch write-back, and zero PHI-exposing medical bots.

---

## ADR-003: Locked Offer Ladder & Pricing Architecture
- **Status:** Locked
- **Context:** Legacy `$1,850/mo` pricing underpriced senior-led delivery and blurred onboarding work with recurring growth operations.
- **Decision:**
  - **Free Checkup Studio:** Private interactive diagnostic wedge.
  - **Foundation Sprint:** `$2,500 - $4,500` one-time (30 days) for core fixes, GBP/NAP cleanup, conversion UX, and GA4/call tracking.
  - **Growth:** `$2,500 - $4,500/mo` (default `$3,000/mo` in calculators, editable within range) for single-location ongoing managed growth.
  - **Expansion:** `$5,000 - $8,500+/mo` (default `$6,000/mo` in multi-location comparisons) for 2-5 locations or accelerated multi-channel velocity.
  - **Enterprise:** Custom pricing for 6+ locations / regional brands.
  - **Media Spend:** Always paid directly by the client to Google/Meta with zero markup and separated from retainer fees.

---

## ADR-004: Two-Layer Truth UI & Epistemic Integrity
- **Status:** Locked
- **Context:** Mixing fictional demo numbers with "Measured" labels or letting interactive toggles fabricate fake `#1` map pins and fake AI citations undermines credibility with discerning local business owners.
- **Decision:**
  - Every metric carries an explicit epistemic classification (`Demo Data`, `Observed`, `Modeled`, `Verified`, `Unavailable`).
  - Fictional presets are strictly labeled `Demo Data`.
  - Observed/Demo baseline views (5x5 map pins, NAP conflicts, AI verbatim responses, baseline pillar scores) stay **locked** when users toggle interventions.
  - Toggles update only the **Modeled Scenario**, **Selected Action Plan**, and **30/60/90-Day Roadmap**.
  - Every Studio includes an inspectable **"How we checked this"** drawer exposing source, timestamp, collection method, and limitations.

---

## ADR-005: Capacity-Aware, Margin-Adjusted ROI Math
- **Status:** Locked
- **Context:** Naive revenue calculators exaggerate upside for capacity-constrained trades businesses (e.g., an HVAC crew with only 12 open job slots per month cannot monetize 40 extra leads, and top-line revenue ignores parts/labor costs).
- **Decision:** All ROI calculators in `studio/` and `packages/schemas` enforce `bookedJobs = min(potentialJobs, monthlyJobCapacity)` and compute **contribution profit** via an editable `contributionMarginPct` slider, deducting the selected Pimento Works retainer honestly for net monthly impact.

---

## ADR-006: Single-DB PostgreSQL + PostGIS + Cloudflare R2
- **Status:** Locked (Target Stage 1B+ Architecture)
- **Context:** Splitting transactional data, geo-grid spatial queries, and append-only audit logs across multiple databases increases complexity and tenant-isolation risk.
- **Decision:** Standardize on **PostgreSQL + PostGIS** as the single source of truth for tenants, businesses, locations, evidence records, 5x5 market cells, opportunities, reports, invitations, and the append-only Growth Ledger. Store binary artifacts (screenshots, redacted JSON snapshots, exports) in **Cloudflare R2** under strict tenant prefixes served via signed, expiring URLs with `X-Robots-Tag: noindex, nofollow`.

---

## ADR-007: Progressive Migration from Static Bridge to Monorepo
- **Status:** Locked
- **Context:** Validating the Checkup Studio sales wedge with 5-10 real Metro Atlanta businesses must happen before investing weeks in a full React + Postgres platform rewrite.
- **Decision:** Keep the zero-build static root site (`index.html`, `styles.css`, `app.js`, `studio/`) intact through Stage 0 and Stage 1A. Build versioned TypeScript + Zod contracts (`packages/schemas`), a lean CLI collector (`tools/collector`), and a signed-link edge worker (`services/studio-edge`) to hydrate live JSON into the existing Studio and upgrade Map Radar to MapLibre GL JS + accessible table toggle. Graduate to the full monorepo (`apps/web`, `apps/ops`, `services/*`, `packages/*`) only after Stage 1A pilot exit gates pass.

---

## ADR-008: Outreach Desk (Evidence-Only, Human-Approved Email)
- **Status:** Locked (2026-12-08)
- **Context:** Pimento Works had no way to send outreach. The Checkup Studio is the wedge, but a business only saw one if it found the site first. Generic cold email tools invite invented statistics, pixel tracking, bought lists and automation that drifts into Layer C.
- **Decision:** Build the Outreach Desk (`services/outreach/`, `outreach/`, `OUTREACH_BRIEF.md`) as a Cloudflare Worker on the existing `pimento-edge` D1, sending through the Gmail API from a separate sending domain. Every email may only state what an observed finding says (claim checker in code at draft, edit, approval and send); a human fact-checks the evidence before drafting and approves the exact words of all three touches (`L2`); any reply stops the sequence; the desk acts alone only to protect (suppression on opt-out, bounce or hostile reply; health-gate pause). Email only: no SMS, calls or auto-replies to prospects. Contacts come only from public listings and addresses the business published. AI is optional, budget-capped, limited to polishing the opener and finding paragraph, and must pass the same claim check or the template is used. The owner MCP server exposes no send or approve tool.
- **Consequences:** Volume is deliberately low (warm-up from 8 a day to a 30 a day ceiling) and every send costs a minute of owner review. In return, nothing false or unapproved can leave, the main domain is protected, and the "What works" funnel learns which observed findings start conversations.
