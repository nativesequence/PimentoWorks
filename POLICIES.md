# Pimento Works Governance & Trust Policies (`POLICIES.md`)

---

## 1. Evidence Taxonomy

Every metric, finding, map rank, AI citation, or financial projection displayed in any Pimento Works surface MUST carry one of five explicit epistemic labels:

| Label | Meaning | Allowed Context |
| --- | --- | --- |
| **`Demo Data`** | Fictional sample business or illustrative fixture used to demonstrate how the Studio works. | Public sample presets on `pimentoworks.com` and `/studio/` when no live report is loaded. NEVER labeled `Measured` or `Verified`. |
| **`Observed`** | Passively collected public snapshot from an identified source at a recorded UTC timestamp (e.g., PageSpeed Insights, Playwright DOM check, DataForSEO Maps 5x5 grid, Google Places). | Live Prospect Checkup Studios and baseline snapshots. Must include provenance in "How we checked this". |
| **`Modeled`** | Deterministic calculation derived from editable business assumptions (job value, close rate, capture rate, monthly job capacity, contribution margin, retainer cost). | Scenario Builder, Action Plan upside, ROI & Vendor Consolidator, and improvement concept mockups. |
| **`Verified`** | Confirmed via authorized first-party client integrations (GA4, Google Business Profile, Google Search Console including its Google AI performance data, Google Ads, read-only CRM) or verified append-only Growth Ledger tests. | Authenticated Client Growth Rooms (Stage 2+) only. NEVER used on fictional demos. |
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

All automated systems and client workflow automations (Layer A guardrails, Layer B operational automations, and the launch-gated Layer C client communications add-on) operate under strict tiered authority enforced in code (`packages/policy`):

| Level / Rail | Name | Permitted Actions |
| :--- | :--- | :--- |
| **CRM-Native** | **Client CRM Rails** | Configuring native booking links, arrival notifications, and opt-in post-invoice review triggers inside client-owned Jobber, ServiceTitan, Housecall Pro, HubSpot, or BAA-covered Dentrix/Weave accounts. |
| **L0** | **Observe** | Read-only collection, monitoring (Pulse checks), read-only CRM job attribution sync, and citing Evidence/Ledger IDs with explicit unknowns. |
| **L1** | **Recommend** | Instant internal team triage alerts, 7:30 AM overnight callback sheets, tech 5-star leaderboards, modeled capacity-aware scenarios, and weekly growth briefs. No external customer-facing side effects. |
| **L2** | **Prepare (Human-Approved)** | Stage website diffs, GBP descriptions, field-photo-to-GBP posts (EXIF/GPS & PII stripped), review reply co-pilots, unclosed estimate follow-up drafts, seasonal campaign drafts, and crew-capacity ad pacing plans for explicit 1-click human approval before publishing/sending. |
| **L3** | **Preauthorized Execute** | Narrowly scoped, policy-bounded actions (`gbp_description_update`, `negative_keyword_hygiene`, `review_reply_stage`) with dry-run verification, `$0` spend-delta cap, append-only Growth Ledger logging, and tested rollback. |
| **Layer C** | **Enabled Client Communications** | AI voice answering, missed-call text-back, quote follow-up, reactivation and promotions, booking and dispatch write-back, and PHI-handling healthcare versions (`DECISIONS.md` ADR-009). Blocked in code unless the tenant has that capability enabled and its compliance record is complete (section 7). |

**HIPAA Non-PHI Strict Rule:** All dental, medical, and wellness workflows outside a BAA-covered Layer C platform (section 7, C6) enforce `non_phi_strict` mode: protected health information (PHI) never enters external AI prompts, public review co-pilot drafts never confirm patient status, and clinical reminders remain strictly inside the practice's existing HIPAA BAA-covered PMS/Weave system.

---

## 5. Client Ownership Promise

Every Pimento Works client engagement is governed by full client asset ownership:
- **100% Ownership:** Domain, website code and media, Google Business Profile, GA4 property, Google Search Console (website and verified YouTube, Instagram, TikTok and X platform properties), Google Ads, Meta Ads accounts, and deployed Layer B workflow blueprints remain in the client's name from day one. Pimento Works holds read-only Search Console access only.
- **Property Inventory & Handover:** Each client has a one-page inventory: owner, property (exact Search Console identifier), handle, verification date, access granted, branch mapping, analytics contact. On exit Pimento delivers the inventory and agreed exports and removes its own access.
- **Zero Ad-Spend Markup:** Media budgets are billed directly by Google and Meta to the client's payment method.
- **Layer C Resale, Never Trap:** Layer C runs on a white-label platform resold by Pimento. The client's business phone number stays in their name or is ported out at exit; call recordings, transcripts, message logs, consent records and contact lists are exportable on request and handed over at exit; Layer C is its own proposal line, separate from the retainer and media spend.
- **Kill Switch & Portable History:** Every Layer B automation and every Layer C capability includes an instant pause toggle, and clients retain full access to their Growth Ledger history and one-click JSON/blueprint export upon request or offboarding.

---

## 6. Google AI Performance Reporting Policy

Applies to Search Console `scope: "generativeAi"` data and to sampled AI answer checks (`DECISIONS.md` ADR-008).

1. **Three separate evidence blocks.** Growth Rooms show *Verified Google performance* (property, search type, period, freshness, page, impressions, clicks, CTR, comparison period), *Observed AI answers* (service, question, date, cited URL, short excerpt), and *Business outcomes* (landing-page activity, calls, forms, booked jobs, tracking coverage, shipped-work ledger), each with its own source. No combined "AI visibility score".
2. **No overclaiming.** Never state or imply: the searcher's exact question or prompt, the searcher's city or neighborhood, an AI "rank" or "position", citation placement guarantees, or that a Google AI impression or click produced a specific booking. A Google click and a CRM booking in the same week are reported side by side, not as cause and effect.
3. **No double counting.** Google AI results are already inside overall Search totals; the generative AI subset is never added on top. Each property counts once in a rollup (shared brand profiles appear once at brand level). Data from different search types or scopes is never summed.
4. **Correct arithmetic.** Rolled-up CTR = total clicks / total impressions. Property totals and page tables are aggregated differently by Google and are labeled, not reconciled by force.
5. **Named states, never a red zero.** `No Google AI impressions reported for this period`, `Property not verified`, `Access revoked or expired`, `Last refresh failed`, `Outside available history`, `Search Console not connected yet`. A successful empty response is `Verified` with no impressions, not `Unavailable`. Nothing in this list may appear as a zero score on a prospect scorecard.
6. **Low volume is disclosed.** Default window: last complete 28 days vs the previous 28. Below about 100 impressions in a period, show counts and widen the window instead of quoting percentage swings.
7. **Provenance drawer.** "How we checked this" shows property identifier, search type, scope, date range, source, last successful sync, and limitations (no query data, no position, Google-only, profile data covers Google surfaces only).
8. **Modeled stays modeled.** ROI sliders and Action Plan toggles never read from or alter verified impressions, observed citations, or booked-job history.
9. **Data handling.** Tokens are stored server-side, read-only scope (`webmasters.readonly`) only, tenant-isolated (RLS + R2 prefixes), exportable, and revoked at offboarding. Private Growth Room reports are never publicly indexed.
10. **Public benchmarks** built from this data follow section 3 and the `k >= 10` consented cohort rule.

---

## 7. Layer C Client Communications Policy

Applies to every Layer C capability (`DECISIONS.md` ADR-009, catalog in `AUTOMATIONS_BRIEF.md` section 06). These are minimums. The client agreement addendum, reviewed by counsel, can add to them but never remove them.

1. **Enablement and compliance record.** A Layer C action runs only when the tenant has that capability switched on and its compliance record is complete: signed addendum, approved script or message templates, platform account, and (for SMS) an approved A2P 10DLC brand and campaign. Anything missing blocks the action with a named reason (`not_enabled`, `10dlc_not_registered`, `no_consent_record`, `no_baa`, `quiet_hours`, `opted_out`, `paused`). Never a silent skip, never a silent send.
2. **Voice (C1).**
   - The caller is told at the start of each call that they are speaking with an AI assistant for the business, and that the call may be recorded.
   - The caller can reach a person on request. Emergency phrases set by trade (gas smell, carbon monoxide, flooding, no heat in freezing weather, sparking or burning smell) transfer to the on-call number. A caller describing a medical emergency is told to hang up and call 911.
   - The AI answers only from the owner-approved script and knowledge base: no prices, diagnoses, warranties or promises that are not in it.
   - Every call produces a summary for the owner. Missed transfers are escalated the same way as `auto-04`.
3. **All SMS (C2 to C5).**
   - First message names the business. STOP, HELP and plain-language opt-outs are honored at once, across every automation and campaign for that client.
   - Messages go out only between 8 AM and 9 PM in the recipient's local time, or inside the stricter window where a state law sets one.
   - Every contact who gets an automated message has a consent record: source, timestamp, and the wording they agreed to.
4. **Missed-call text-back (C2).** Replies only to the number that just called, within minutes, about that call. The first message is informational (how to book or get a call back), never promotional.
5. **Quote follow-up (C3).** Only to contacts who asked for that quote. Capped touches per quote, stopping on reply, booking, decline, or opt-out.
6. **Reactivation and promotions (C4).** Prior express written consent on file for each contact, a Do Not Call and suppression scrub before every send, a frequency cap, and owner approval (`L2`) of each campaign before it starts, even when the individual sends are automated.
7. **Booking and dispatch write-back (C5).** Writes only inside owner-set availability, service areas and job types. Every write is logged in the Growth Ledger with a rollback. For the first 30 days each new client's writes also need a human confirm.
8. **Healthcare (C6).** Only on a platform that signs a BAA with Pimento, with Pimento signing a BAA with the practice. PHI stays inside BAA-covered systems. `non_phi_strict` still applies everywhere else: Ask Pimento, Growth Room reporting, review co-pilots, external AI prompts and public benchmarks.
9. **Kill switch.** Per client and per capability, in the Growth Room and in `/ops/`. Pausing stops new calls being answered by the AI (calls ring through to the business) and stops all queued messages.
10. **Honest copy.** Never claim the AI is a person, never promise every call is answered or every lead booked, and never attribute a booking to Layer C unless the platform record shows it (ADR-009 evidence rule).
