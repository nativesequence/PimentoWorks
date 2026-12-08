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

All automated systems and AI assistants operate under strict tiered authority enforced in code (`packages/policy`):

| Level | Name | Permitted Actions |
| --- | --- | --- |
| **L0** | **Observe** | Read-only collection, monitoring (Pulse checks), and citing Evidence/Ledger IDs with explicit unknowns. |
| **L1** | **Recommend** | Prioritized opportunity drafts, modeled capacity-aware scenarios, and weekly growth briefs. No external side effects. |
| **L2** | **Prepare** | Stage diffs, GBP description drafts, schema snippets, review reply drafts, and negative keyword lists for explicit human approval. |
| **L3** | **Preauthorized Execute** | Narrowly scoped, policy-bounded actions (Stage 3+ only) with dry-run verification, spend/scope caps, append-only Growth Ledger logging, and tested rollback. Disabled in V1. |

---

## 5. Client Ownership Promise

Every Pimento Works client engagement is governed by full client asset ownership:
- **100% Ownership:** Domain, website code and media, Google Business Profile, GA4 property, Google Search Console, Google Ads, and Meta Ads accounts remain in the client's name from day one.
- **Zero Ad-Spend Markup:** Media budgets are billed directly by Google and Meta to the client's payment method.
- **Portable History:** Clients retain full access to their Growth Ledger history and one-click data export upon request or offboarding.
