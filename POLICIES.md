# Pimento Works Governance & Trust Policies (`POLICIES.md`)

---

## 1. Evidence Taxonomy

Every metric, finding, map rank, AI citation, or financial projection displayed in any Pimento Works surface MUST carry one of five explicit epistemic labels:

| Label | Meaning | Allowed Context |
| --- | --- | --- |
| **`Demo Data`** | Fictional sample business or illustrative fixture used to demonstrate how the Studio works. | Public sample presets on `pimentoworks.com` and `/studio/` when no live report is loaded. NEVER labeled `Measured` or `Verified`. |
| **`Observed`** | Passively collected public snapshot from an identified source at a recorded UTC timestamp (e.g., PageSpeed Insights, Playwright DOM check, DataForSEO Maps 5x5 grid, Google Places). | Live Prospect Checkup Studios and baseline snapshots. Must include provenance in "How we checked this". |
| **`Modeled`** | Deterministic calculation derived from editable business assumptions (job value, close rate, capture rate, monthly job capacity, contribution margin, retainer cost). | Scenario Builder, Action Plan upside, ROI & Vendor Consolidator, and improvement concept mockups. |
| **`Verified`** | Confirmed via authorized first-party client integrations (GA4, Google Business Profile, Google Ads, read-only CRM) or verified append-only Growth Ledger tests. | Authenticated Client Growth Rooms (Stage 2+) only. NEVER used on fictional demos. |
| **`Unavailable`** | Source was not configured, not connected, blocked, or errored during collection. Must display an explicit reason. | Any missing pillar or skipped adapter. Zero silent synthetic fallbacks allowed. |

---

## 2. Two-Layer Truth UI Policy

1. **Observed / Demo Baseline Layer Is Immutable:** User interaction with Action Plan switches or ROI sliders MUST NEVER alter observed map pin rankings, competitor lists, NAP conflict tables, verbatim AI search responses, or baseline diagnostic scores.
2. **Modeled Layer Is Explicit & Auditable:** Intervention switches update only the **Selected Action Plan**, **30/60/90-Day Roadmap**, and **Modeled Scenario** calculations.
3. **Inspectable Provenance ("How we checked this"):** Every Checkup Studio MUST provide an accessible "How we checked this" drawer disclosing:
   - Epistemic classification (`Demo Data` vs. `Observed`)
   - Exact source or adapter used for each pillar
   - Collection timestamp (UTC and local Eastern display)
   - Passive collection methodology (separating lab vs. field performance metrics)
   - Explicit limitations and caveats

---

## 3. Collection Ethics, Privacy & Security Policy

1. **Strictly Passive Prospect Inspection:** Pre-sales prospect checkups inspect publicly reachable web pages, public search/map surfaces, and public APIs only. Collectors MUST NEVER submit forms on prospect sites, initiate calls/SMS, brute-force paths, or bypass authentication/CAPTCHAs.
2. **SSRF & Network Safety:** All collector HTTP/browser targets must pass URL validation rejecting non-HTTP(S) protocols, loopback, link-local cloud metadata IPs, and RFC1918/private IP ranges.
3. **Human Redaction & Review Gate:** No live prospect Studio link is sent to a business owner until a human operator reviews the collected `report.json` and screenshots for factual accuracy and PII/redaction hygiene.
4. **Private, Expiring Invite Links:** Prospect Studios are served over expiring signed tokens with `X-Robots-Tag: noindex, nofollow` and `Cache-Control: private, no-store` so private diagnostics are never indexed by search engines.
5. **Tenant Isolation:** In multi-tenant persistence (PostgreSQL RLS + R2 tenant key prefixes), tenants may never read, enumerate, or infer another tenant's records or artifacts. Healthcare/dental CRM connections exclude PHI by default.

---

## 4. Agent & Automation Authority Levels

All automated systems and client workflow automations (Layer A guardrails and Layer B operational automations) operate under strict tiered authority enforced in code (`packages/policy`):

| Level / Rail | Name | Permitted Actions |
| :--- | :--- | :--- |
| **CRM-Native** | **Client CRM Rails** | Configuring native booking links, arrival notifications, and opt-in post-invoice review triggers inside client-owned Jobber, ServiceTitan, Housecall Pro, HubSpot, or BAA-covered Dentrix/Weave accounts. |
| **L0** | **Observe** | Read-only collection, monitoring (Pulse checks), read-only CRM job attribution sync, and citing Evidence/Ledger IDs with explicit unknowns. |
| **L1** | **Recommend** | Instant internal team triage alerts, 7:30 AM overnight callback sheets, tech 5-star leaderboards, modeled capacity-aware scenarios, and weekly growth briefs. No external customer-facing side effects. |
| **L2** | **Prepare (Human-Approved)** | Stage website diffs, GBP descriptions, field-photo-to-GBP posts (EXIF/GPS & PII stripped), review reply co-pilots, unclosed estimate follow-up drafts, seasonal campaign drafts, and crew-capacity ad pacing plans for explicit 1-click human approval before publishing/sending. |
| **L3** | **Preauthorized Execute** | Narrowly scoped, policy-bounded actions (`gbp_description_update`, `negative_keyword_hygiene`, `review_reply_stage`) with dry-run verification, `$0` spend-delta cap, append-only Growth Ledger logging, and tested rollback. Layer C autonomous voice/SMS/outbound/dispatch actions remain blocked in code. |

**HIPAA Non-PHI Strict Rule:** All dental, medical, and wellness workflows enforce `non_phi_strict` mode: protected health information (PHI) never enters external AI prompts, public review co-pilot drafts never confirm patient status, and clinical reminders remain strictly inside the practice's existing HIPAA BAA-covered PMS/Weave system.

---

## 5. Client Ownership Promise

Every Pimento Works client engagement is governed by full client asset ownership:
- **100% Ownership:** Domain, website code and media, Google Business Profile, GA4 property, Google Search Console, Google Ads, Meta Ads accounts, and deployed Layer B workflow blueprints remain in the client's name from day one.
- **Zero Ad-Spend Markup:** Media budgets are billed directly by Google and Meta to the client's payment method.
- **Kill Switch & Portable History:** Every Layer B automation includes an instant pause toggle, and clients retain full access to their Growth Ledger history and one-click JSON/blueprint export upon request or offboarding.
