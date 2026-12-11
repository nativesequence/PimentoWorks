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
- **Status:** Superseded in part by ADR-009 (2026-12-11). The Layer A + Layer B scope below still stands. The Layer C exclusion is lifted: Layer C is now an approved, launch-gated add-on (see ADR-009).
- **Context:** Early drafts advertised AI receptionists, missed-call SMS text-back, and unsupervised autonomous agents, which create high TCPA/HIPAA compliance risk and operational fragility before the core managed growth engine is proven. However, local owners actively want safe internal office workflows, CRM-native activations, and approval-gated AI co-pilots configured alongside growth.
- **Decision:** Pimento Works V1 includes **Layer A** (automated diagnostics, 5x5 Maps monitoring, uptime/form/tag guardrails, weekly Growth Briefs, Growth Ledger) and **Layer B** (CRM-native automations inside client-owned Jobber/ServiceTitan/Housecall Pro/HubSpot/Dentrix accounts plus human-in-the-loop `L2` operational workflows: instant internal lead triage, unclosed estimate watchdogs, field-photo-to-GBP pipelines, review reply co-pilots, and read-only closed-loop CRM attribution, documented in `AUTOMATIONS_BRIEF.md`). **Layer C** remains strictly excluded from V1: zero 24/7 AI voice receptionists, zero automated missed-call SMS text-back bots, zero unsupervised outbound quote-chasing SMS bots, zero automated cold/past-customer SMS blasts, zero unapproved two-way CRM dispatch write-back, and zero PHI-exposing medical bots.

---

## ADR-003: Locked Offer Ladder & Pricing Architecture
- **Status:** Locked
- **Context:** Legacy `$1,850/mo` pricing underpriced senior-led delivery and blurred onboarding work with recurring growth operations.
- **Decision:**
  - **Free Checkup Studio:** Private interactive diagnostic wedge.
  - **Foundation Sprint:** `$2,500 - $4,500` one-time (30 days) for core fixes, GBP/NAP cleanup, conversion UX, and GA4/call tracking.
  - **Growth:** `$2,500 - $4,500/mo` (default `$3,000/mo` in Checkup Studio forecasts; the home-page ROI calculator and Pricing Compare deliberately open at the `$2,500/mo` starting price; both editable within range) for single-location ongoing managed growth.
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

## ADR-008: Google AI Performance Reporting (Search Console `generativeAi` scope)
- **Status:** Accepted (2026-12-10, pilot)
- **Context:** On 2026-12-09 Google added Google AI performance data to the Search Console API (`searchanalytics.query` with `scope: "generativeAi"`, for `type` `web`, `webMultimodal` and `discover`) and opened platform properties (YouTube, Instagram, TikTok, X; identifiers start with `sc-creator-profile:`) to the Sites and Search Analytics APIs and the BigQuery bulk export. Website history starts 2026-05-18; profile history starts on the day the profile is verified. There is no query dimension and no average position. Platform properties cannot be added or deleted through the API. Source: https://developers.google.com/search/blog/2026/12/search-console-api-ai-platforms.
- **Decision:**
  - **Promise unchanged:** Pimento Works sells more booked jobs. Google AI reporting is supporting evidence inside the Growth Room, below the cost-per-booked-job scorecard, never a headline outcome.
  - **Pricing unchanged (`ADR-003` holds):** Included in Foundation, Growth, Expansion and Enterprise at current fees during the pilot. Track setup time, monthly analyst time, number of properties, and how many decisions the report changed; revisit pricing only for unusually complex accounts after Month 3. Profile reporting and profile content production are separate proposal lines.
  - **Free Checkup stays login-free and passive.** It shows sampled AI answers (`Observed`) and lists properties worth verifying later. Search Console access is requested only after a client chooses to connect it.
  - **Foundation Sprint** adds Search Console to the ownership inventory: verify the domain and agreed profiles in the client's name (early, because profile history only starts at verification), take read-only access, record a dated baseline.
  - **Evidence:** Search Console data is `Verified` (authorized first-party). Sampled prompt checks stay `Observed`. The two are never blended into one score (`POLICIES.md` section 6).
  - **Build order:** concierge report from the Search Console interface first, then the read-only connector (`packages/integrations/src/search-console.ts`), then the Growth Room panel. BigQuery export only when a multi-property client needs daily joins.
- **Consequences:** Public copy may describe the deliverable once a strategist can produce it by hand from the client's own Search Console. Automated, scheduled reporting is not advertised until the connector has passed a live pilot with reconciled totals and tenant isolation tests.

---

## ADR-009: Layer C Client Communications via White-Label Resale
- **Status:** Accepted (2026-12-11, founder decision). Launch gated: nothing in Layer C is sold, configured for a client, or advertised until its launch gates are checked in `STATE.md` section 5.
- **Context:** Owners keep asking for after-hours call answering and fast replies to missed calls. ADR-002 excluded all of Layer C because of TCPA/10DLC, call-recording, AI-disclosure and HIPAA risk and the cost of running it reliably. The founder has decided to sell the full Layer C set, and to buy the underlying technology rather than build it.
- **Decision:**
  - **Scope approved (all six capabilities):** (C1) 24/7 AI voice receptionist and overflow answering; (C2) missed-call SMS text-back; (C3) automated quote and estimate follow-up by SMS; (C4) past-customer reactivation and SMS promotions; (C5) two-way CRM booking and dispatch write-back; (C6) dental and medical versions of the above that handle PHI. Catalog: `AUTOMATIONS_BRIEF.md` section 06. Rules: `POLICIES.md` section 7.
  - **Buy, not build:** Pimento resells a white-label voice and SMS platform. Pimento owns the scripts, trade templates, setup, guardrail configuration, monitoring and reporting. Pimento does not build telephony, speech, or carrier messaging.
  - **Ownership amendment ("resell, never trap"):** Replaces the old "never trapping clients inside proprietary GHL resells" rule. Reselling under the Pimento brand is allowed if the client can always leave: the client's business phone number stays in their name or is ported out at exit; call recordings, transcripts, message logs, consent records and contact lists can be exported on request and are handed over at exit; Layer C is billed as its own proposal line, separate from the retainer and from media spend.
  - **Compliance is enforced in code, not only in contracts:** every Layer C action passes a per-tenant enablement and compliance check in `packages/policy` (`POLICIES.md` section 7). A missing registration, consent record, or BAA blocks the action with a named reason.
  - **Pricing:** not set yet. ADR-003 must be amended with Layer C add-on pricing before launch. Platform pass-through costs (minutes, messages, carrier and registration fees) are shown separately from Pimento's fee.
  - **Evidence:** platform logs (calls answered, transferred and missed, messages sent and delivered, opt-outs, bookings written) are `Verified` first-party records. A booking counts as Layer C-sourced only when the platform record shows the AI call or the text thread created or confirmed it. Recovered-revenue projections stay `Modeled`.
- **Launch gates (per capability):** (1) platform chosen and reseller agreement signed, plus a BAA chain for C6; (2) pricing set in ADR-003; (3) policy and domain changes shipped with tests; (4) client agreement addendum reviewed by counsel (TCPA, state texting and recording laws, AI disclosure, HIPAA for C6); (5) a 30-day pilot with one client, with every escalation and error reviewed; (6) public copy and the discovery verifier updated.
- **Consequences:** `AGENTS.md` rule 2.2 changes from a ban to a launch gate. The code firewall (`FORBIDDEN_V1_ACTIONS`) becomes a per-tenant enablement check. Public copy that says Pimento does not offer these services stays accurate until launch and is rewritten at launch, not before.
