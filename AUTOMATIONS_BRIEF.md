# Pimento Works Client Automation & Agentic Operations Brief (Option 2)

**Status:** Canonical Option 2 Operations Playbook  
**Alignment:** `ADR-002`, `MASTER_BRIEF.md` Section 03, `POLICIES.md` Section 4  
**Scope:** Layer A (Managed Guardrails) + Layer B (CRM-Native & Human-in-the-Loop `L2` Operational Automations) + Layer C (Client Communications add-on, approved 2026-12-11 under `ADR-009`, launch gated)

---

## 01. Strategic Thesis & The Bright Red Line

Local service business owners leak revenue in two places simultaneously:
1. **Demand leaks** (weak Google Maps Top-3 coverage, slow mobile pages, broken conversion tags, invisibility in AI search, and fragmented vendors).
2. **Operational leaks** (web leads sitting unread for hours, unclosed estimates forgotten in Jobber/ServiceTitan/Housecall Pro, field technicians never posting job photos, reviews going unanswered, and paying `$500+/mo` for CRM software whose native workflows were never turned on).

Option 2 positions Pimento Works as a complete **Managed Growth & Operational Automation Partner** while drawing a strict engineering and compliance line between internal and approval-gated workflows (**Layer A + Layer B**) and automated customer-facing communications (**Layer C**), which run only for tenants that have switched them on and completed their compliance record:

| Layer | Classification | Governance Status | What It Covers |
| :--- | :--- | :--- | :--- |
| **Layer A** | Managed Growth & Guardrails | **In V1 Core (Automated)** | Continuous monitoring, 5x5 Map Pack re-scans, uptime/form/tag watchdogs, GBP edit shield, review escalation alerts, negative-keyword hygiene drafts, Monday briefs, and append-only Growth Ledger logging. |
| **Layer B** | CRM-Native & Human-Approved (`L2`) Client Automations | **In V1 Expansion / Sprint (Approved)** | Activating native workflows inside the client's existing CRM/PMS (Jobber, ServiceTitan, Housecall Pro, HubSpot, Dentrix) plus approval-gated `L2` office co-pilots: internal speed-to-lead alerts, unclosed estimate watchdogs, field-photo-to-GBP pipelines, review reply co-pilots, and read-only closed-loop attribution. |
| **Layer C** | Client Communications (Voice & SMS) | **Approved Add-On, Launch Gated (`ADR-009`)** | Resold white-label AI voice receptionist, missed-call text-back, quote follow-up, reactivation and promotions, booking and dispatch write-back, and BAA-covered healthcare versions (section 06). Each runs only per tenant, under `POLICIES.md` section 7. |

**The Golden Rule for Clients:** *AI only talks to your customers when you have switched it on, approved what it says, and the consent and registration records are in place. It always says it is an AI, always hands off to a person on request or in an emergency, and you can pause it in one click. Everything else runs inside your CRM, alerts your team, or waits for your approval.*

---

## 02. Complete Layer A + Layer B Catalog (26 Workflows)

Every workflow maps explicitly to an authority level governed in `packages/policy` and `packages/domain`. This brief is the one place that states the catalog count; the public site and other docs stay count-free so they cannot drift.

**Sync note (2026-12-09):** All 26 workflows are in the public site catalog (`app.js`, `/automations/`) and the typed catalog in `packages/domain/src/automations.ts`, which feeds the policy tests, `GET /api/automations/catalog`, the Growth Room and `/ops/`. When adding a workflow, update both and this brief.

### Category 1: Speed-to-Lead & Internal Intake Routing
1. **`auto-01` Instant Internal Lead Triage Alert** (`L1_RECOMMEND`, Growth+)
   - **Trigger:** New website inquiry form or tracked inbound phone call.
   - **Action:** Pings internal Slack, Microsoft Teams, email, or staff alert in under 10 seconds with service request, zip-code fit, urgency, and source channel.
   - **Outcome:** Eliminates multi-hour web lead delays without exposing callers to external bots.
2. **`auto-02` CRM-Native Lead Capture & Deduplication** (`CRM_NATIVE`, Foundation Sprint+)
   - **Trigger:** Qualified website form submission or booking request.
   - **Action:** Writes clean lead records into client-owned Jobber, ServiceTitan, Housecall Pro, HubSpot, or Pipedrive with UTM and GCLID tags intact.
   - **Outcome:** Ends manual copy-pasting and broken campaign attribution at the front desk.
3. **`auto-03` 7:30 AM Overnight Triage Call Sheet** (`L1_RECOMMEND`, Growth+)
   - **Trigger:** Daily weekday schedule at 7:30 AM local time.
   - **Action:** Compiles overnight web leads, callback requests, and transcribed voicemails into one prioritized morning callback sheet ranked by job value and zip code.
   - **Outcome:** Front desk returns highest-value local calls before competitors open.
4. **`auto-04` Unanswered Ad-Call Internal Escalation** (`L1_RECOMMEND`, Growth+)
   - **Trigger:** High-intent tracked paid-search call goes unanswered past 25 seconds.
   - **Action:** Alerts the office manager or backup dispatcher internally with caller details and callback priority so a real person follows up in minutes.
   - **Outcome:** Protects paid search ROI without triggering carrier SMS filtering.

### Category 2: Estimate, Quote & Pipeline Recovery
5. **`auto-05` Unclosed Estimate Watchdog** (`L2_PREPARE`, Expansion)
   - **Trigger:** Open estimate in Jobber, ServiceTitan, or Housecall Pro untouched at 48 hours, 7 days, and 14 days (read-only CRM inspection).
   - **Action:** Sends an owner/GM digest showing total stalled pipeline value alongside 1-click email/SMS follow-up drafts requiring human click-to-send.
   - **Outcome:** Recovers forgotten `$10,000-$50,000+` quote pipelines with zero unsupervised outreach.
6. **`auto-06` High-Ticket Job Stall Alert** (`L1_RECOMMEND`, Expansion)
   - **Trigger:** Quoted replacement, remodel, or roof project above custom dollar threshold (e.g., `$2,500+` HVAC or `$8,000+` roofing) idle > 72 hours.
   - **Action:** Flags the owner or senior estimator for a personal follow-up call.
   - **Outcome:** Keeps high-margin install revenue from slipping to faster competitors.
7. **`auto-07` CRM-Native Quote & Booking Activation** (`CRM_NATIVE`, Foundation Sprint+)
   - **Trigger:** CRM onboarding audit during Foundation Sprint.
   - **Action:** Configures built-in online booking links, digital estimate-approval reminders, and native "on my way" alerts inside software the client already pays for.
   - **Outcome:** Unlocks features already included in the client's CRM subscription.
8. **`auto-08` Pre-Appointment Prep & No-Show Reduction** (`CRM_NATIVE`, Growth+)
   - **Trigger:** Confirmed appointment booked inside CRM/PMS.
   - **Action:** Activates native opt-in appointment confirmations, tech bio/photo intros, and pre-visit checklists via the CRM/PMS compliant rail (including HIPAA-covered dental PMS rails).
   - **Outcome:** Cuts day-of cancellations while preserving customer opt-in compliance.

### Category 3: Reputation & Review Velocity
9. **`auto-09` Post-Invoice Review Trigger** (`CRM_NATIVE`, Foundation Sprint+)
   - **Trigger:** Completed job or paid invoice event inside CRM/PMS.
   - **Action:** Fires the CRM's native compliant review request alongside field QR review cards tailored by crew or branch.
   - **Outcome:** Builds steady monthly 5-star review velocity from real completed jobs.
10. **`auto-10` AI Review-Reply Co-Pilot** (`L2_PREPARE`, Growth+)
    - **Trigger:** New Google, Yelp, or Facebook review detected.
    - **Action:** Stages a non-generic owner response referencing service/neighborhood (or strictly HIPAA-safe non-confirming language for dental/medical) for 1-click approval before posting.
    - **Outcome:** Maintains 100% review reply cadence without robotic copy-paste or HIPAA risk.
11. **`auto-11` 1-3 Star Service-Recovery Escalation** (`L2_PREPARE`, Growth+)
    - **Trigger:** Any 1-star, 2-star, or 3-star public review detected by Pulse monitor.
    - **Action:** Escalates to the owner within minutes with job context (where non-PHI connected) plus a calm public response draft and private recovery call script.
    - **Outcome:** Contains reputation damage quickly and resolves homeowner issues cleanly.
12. **`auto-12` Tech & Staff 5-Star Mention Leaderboard** (`L1_RECOMMEND`, Expansion)
    - **Trigger:** Weekly Friday morning rollup of new 5-star reviews.
    - **Action:** Extracts verified staff, technician, and hygienist shout-outs into an internal owner scorecard.
    - **Outcome:** Gives owners turn-key data for monthly crew spiffs and review accountability.

### Category 4: Field Proof, Local Content & AI Search (GEO)
13. **`auto-13` Field-Photo-to-GBP & Social Pipeline** (`L2_PREPARE`, Expansion)
    - **Trigger:** Crew drops before/after job photos and a 1-sentence note into a dedicated Slack/Teams/email channel.
    - **Action:** Strips EXIF GPS coordinates and client-identifying details, formats neighborhood proof copy, and queues a localized Google Business Profile update, social post, and website project snippet for 1-click approval.
    - **Outcome:** Keeps GBP, social feeds, and AI search citations fresh with real local job proof.
14. **`auto-14` Seasonal Demand & Weather Campaign Drafting** (`L2_PREPARE`, Expansion)
    - **Trigger:** Forecasted Metro Atlanta heatwaves, freeze advisories, storm hail events, spring pollen/lawn surges, or Q4 dental benefit expiration windows.
    - **Action:** Pre-drafts seasonal GBP offers, hero callouts, and `FAQPage` schema additions for human sign-off.
    - **Outcome:** Captures seasonal urgency weeks ahead of manual agency turnaround.
15. **`auto-15` Competitor & AI-Search Shift Radar** (`L0_OBSERVE`, Growth+)
    - **Trigger:** Bi-weekly/monthly 5x5 Map Pack grid, competitor review spike, or grounded AI search surface scan.
    - **Action:** Logs ranking deltas and sampled AI citation shifts (`Observed`) across Google AI Overviews, ChatGPT, Claude, Gemini, and Perplexity, plus Google AI impressions and clicks by page from the client's Search Console (`Verified`, where connected), kept as separate evidence, recommending concrete local content counter-actions.
    - **Outcome:** Replaces vanity guesswork with auditable competitive movement.

### Category 5: Revenue Protection, Ad Hygiene & Always-On Guardrails
16. **`auto-16` Website Uptime, SSL & Synthetic Form Watch** (`L0_OBSERVE`, Foundation Sprint+)
    - **Trigger:** Scheduled post-close Pulse checks against authorized client site endpoints.
    - **Action:** Verifies HTTP health, SSL validity, mobile speed, and end-to-end test form routing (post-close client authorization only; never run on prospects).
    - **Outcome:** Catches broken booking forms in minutes instead of letting ads burn for weeks.
17. **`auto-17` GA4, Call-Tracking & Ad Pixel Health Monitor** (`L0_OBSERVE`, Foundation Sprint+)
    - **Trigger:** Automated tag integrity inspection after CMS, theme, or plugin changes.
    - **Action:** Alerts operators and Growth Room immediately if GA4 measurement IDs, Google Ads tags, or call-tracking scripts go missing.
    - **Outcome:** Preserves unbroken cost-per-booked-job measurement.
18. **`auto-18` Google Business Profile Edit & Suspension Shield** (`L2_PREPARE`, Foundation Sprint+)
    - **Trigger:** Unauthorized competitor-suggested GBP edits, primary category shifts, phone swaps, or missing holiday hours.
    - **Action:** Opens a deduplicated Pulse alert and prepares clean rollback diffs for instant restoration.
    - **Outcome:** Protects Map Pack rankings from third-party tampering.
19. **`auto-19` Weekly Negative-Keyword & Ad Waste Sweep** (`L3_EXECUTE`, Growth+)
    - **Trigger:** Weekly Google Ads search term audit (under preauthorized $0 spend-delta guardrails with rollback snapshot).
    - **Action:** Isolates non-buying queries (DIY tutorials, job seekers, out-of-territory towns, parts-only searches) and applies clean negative-keyword exclusions.
    - **Outcome:** Stops paying for junk clicks every single week.
20. **`auto-20` Crew-Capacity Ad Pacing Watchdog** (`L2_PREPARE`, Expansion)
    - **Trigger:** Dispatch schedule fullness crosses configured threshold (e.g., booked > 10 days out vs open slots).
    - **Action:** Recommends shifting paid search budget from low-margin maintenance calls to high-margin replacement jobs or pacing spend down so leads never outrun crew capacity.
    - **Outcome:** Aligns ad dollars directly with contribution profit and open truck/chair capacity.

### Category 6: Executive Intelligence & Closed-Loop Attribution
21. **`auto-21` Closed-Loop Read-Only CRM Attribution Sync** (`L0_OBSERVE`, Expansion)
    - **Trigger:** Scheduled read-only sync of job outcomes (lead -> booked -> completed -> collected revenue) from Jobber, ServiceTitan, Housecall Pro, or non-PHI Dentrix exports.
    - **Action:** Calibrates the Living Business Twin close rate, average ticket, contribution margin, and exact Cost Per Booked Job without modifying CRM records.
    - **Outcome:** Proves net monthly impact in collected profit rather than proxy leads.
22. **`auto-22` Monday Executive Brief & Ask Pimento Room** (`L1_RECOMMEND`, Growth+)
    - **Trigger:** Weekly automated schedule every Monday morning.
    - **Action:** Sends a 2-minute owner brief summarizing Growth Ledger deployments, direct media vs retainer split (`0%` markup), Pulse alerts resolved, pending `L2` approvals, and next-week priority, backed by citation-enforced `Ask Pimento`.
    - **Outcome:** Replaces 40-page agency PDFs with verified weekly accountability.

### Added 2026-12-08: Workflows 23 to 26
23. **`auto-23` Recurring Maintenance & Recall Digest** (`L2_PREPARE`, Expansion / Workflow Sprint; Category 2: Estimate & Pipeline Recovery)
    - **Trigger:** Customer reaches a 6- or 12-month service interval in the CRM.
    - **Action:** Surfaces due-for-service accounts in the Growth Room with 1-click approval to fire the client's native CRM reminder rail (HIPAA `non_phi_strict` safe). Nothing is sent without that human approval.
    - **Outcome:** Turns one-time repairs into repeat bookings.
24. **`auto-24` Google Q&A & Maps Question Watchdog** (`L2_PREPARE`, Growth+; Category 3: Reputation & Review Velocity)
    - **Trigger:** New public question posted on the Google Business Profile.
    - **Action:** Alerts the manager immediately and drafts a verified, keyword-clean answer for 1-click publishing.
    - **Outcome:** Captures high-intent Maps shoppers before rivals answer.
25. **`auto-25` Citation & Directory NAP Drift Guardrail** (`L0_OBSERVE`, Foundation Sprint+; Category 5: Revenue Protection & Guardrails)
    - **Trigger:** Weekly parity scan across Apple Maps, Bing, Yelp and GBP.
    - **Action:** Flags mismatched phone numbers, addresses or holiday hours and logs exact fix steps in the Growth Ledger.
    - **Outcome:** Protects Map Pack trust and stops misrouted calls.
26. **`auto-26` Unanswered Call & Peak-Hour Leak Audit** (`L1_RECOMMEND`, Growth+; Category 6: Executive Intelligence & Attribution)
    - **Trigger:** Weekly read-only call-tracking and answer-rate rollup.
    - **Action:** Breaks down missed vs answered calls by hour, day and ad campaign so the owner can fix staffing gaps. The audit itself contacts no callers; the fix is staffing, or the Layer C receptionist and text-back add-on once launched.
    - **Outcome:** Plugs front-desk leak hours with zero extra ad spend.

---

## 03. Tier Packaging & Workflow Automation Sprint

Aligned directly with locked pricing in `MASTER_BRIEF.md` Section 02:

| Offer / Tier | Pricing | Included Operational Automations |
| :--- | :--- | :--- |
| **Foundation Sprint** *(30 Days)* | **`$2,500 - $4,500`** one-time | Lead-to-CRM hygiene (`#02`), CRM-native booking/review triggers (`#07`, `#09`), uptime/form/tag Pulse monitoring (`#16`, `#17`), GBP edit shield (`#18`), citation/NAP drift guardrail (`#25`). |
| **Growth** *(1 Location)* | **`$2,500 - $4,500/mo`** *(default `$3,000/mo`)* | Everything in Sprint **plus** internal lead triage & 7:30 AM call sheet (`#01`, `#03`, `#04`), pre-visit prep (`#08`), review co-pilot & 1-3 star escalation (`#10`, `#11`), Google Q&A watchdog (`#24`), AI/competitor radar (`#15`), weekly negative-keyword hygiene (`#19`), Monday Executive Brief + Ask Pimento (`#22`), and unanswered call & peak-hour leak audit (`#26`). |
| **Workflow Automation Sprint** *(Optional Growth Add-On)* | **`$2,500 - $4,500`** one-time | Standalone 3-week sprint allowing single-location Growth clients to deploy 3-5 custom Layer B CRM/`L2` workflows (`#05`, `#06`, `#12`, `#13`, `#14`, `#23`) without moving up to a multi-location Expansion retainer. |
| **Expansion** *(2-5 Locations or Full Ops Automation)* | **`$5,000 - $8,500+/mo`** | All Layer A + Layer B workflows active across locations, including Unclosed Estimate Watchdog (`#05`, `#06`), Maintenance & Recall Digest (`#23`), Field-Photo-to-GBP (`#13`), Seasonal Drafting (`#14`), Crew-Capacity Pacing (`#20`), Closed-Loop Read-Only CRM Attribution (`#21`), and up to 2 custom `L2` office workflows per quarter. |
| **Enterprise** *(6+ Locations)* | **Custom** | Multi-branch territory rollups, custom read-only ERP/CRM connectors, and governed multi-location execution policies. |

**Portability Guarantee:** Clients retain 100% ownership of domains, CRMs, ad accounts, Growth Ledger exports, and workflow blueprints with zero proprietary agency lock-in.

---

## 04. Vertical Pitch Bundles

- **HVAC, Plumbing & Electrical (`Jobber`, `ServiceTitan`, `Housecall Pro`):** Focus on 7:30 AM Overnight Triage (`#03`), Unclosed Install Estimate Watchdog (`#05`, `#06`), Crew-Capacity Ad Pacing (`#20`), Field-Photo-to-GBP (`#13`), and Tech 5-Star Leaderboard (`#12`).
- **Roofing, Remodeling & Hardscape (`JobNimbus`, `AccuLynx`, `Jobber`, `HubSpot`):** Focus on Weather/Storm Campaign Drafting (`#14`), High-Ticket Stall Alerts (`#06`), Before/After Project Proof Pipeline (`#13`), and Closed-Loop Cost-Per-Signed-Contract Attribution (`#21`).
- **Dental & Med Spa (`Dentrix`, `OpenDental`, `Weave`, `Jane` - Strict `non_phi_strict` HIPAA Firewall):** Focus on non-PHI marketing/call attribution (`#17`, `#21`), HIPAA-safe Review Reply Co-Pilot (`#10`, never confirming patient status), Q4 benefit-expiration Campaign Drafting (`#14`), and Booking Funnel Uptime Watch (`#16`). Patient PHI never enters external AI prompts; appointment reminders stay inside BAA-covered PMS/Weave rails.
- **Auto Repair & Local Service Shops (`Tekmetric`, `Shopmonkey`, `Mitchell 1`):** Focus on Instant Internal Quote Triage (`#01`), CRM-Native Post-Visit Review Triggers (`#09`), Bay-Capacity Ad Pacing (`#20`), and Negative-Keyword Waste Filtering (`#19`).

---

## 05. Safety, Compliance & Delivery Stack

1. **Human Approval Gate (`L2_PREPARE`):** External copy (estimate follow-up drafts, GBP posts, review replies, seasonal promos) requires an explicit 1-click owner/operator `approvalId` enforced in `packages/policy`.
2. **Layer C Enablement Firewall:** `ai_voice_receptionist`, `missed_call_sms_bot`, `outbound_quote_followup_bot`, `outbound_reactivation_blast`, `crm_two_way_dispatch_write` and their healthcare versions are blocked unless the tenant has that capability enabled and a complete compliance record (`POLICIES.md` section 7). Until the code change ships, `FORBIDDEN_V1_ACTIONS` still blocks them for every tenant.
3. **HIPAA Non-PHI Firewall:** Dental/medical operations run under `non_phi_strict`, blocking any payload flagged with PHI before external LLM formatting or reporting.
4. **Media & Metadata Hygiene:** Field-photo pipelines strip EXIF GPS metadata and private customer identifiers before staging GBP or social assets.
5. **Productized Tech Stack:** CRM-native setup in Foundation Sprint + core TypeScript platform (`packages/policy`, `packages/domain`, `services/workflows`, `services/api`) for guardrails, approvals, and Growth Ledger + standardized, client-portable workflow blueprints for Expansion CRM glue + a resold white-label voice and SMS platform for Layer C (resell, never trap: phone numbers, recordings, transcripts, message logs and consent records stay exportable, `ADR-009`).

---

## 06. Layer C Client Communications Catalog (Launch Gated)

Approved 2026-12-11 (`ADR-009`). Separate from the 26-workflow Layer A + B catalog above. 6 capabilities. Each needs its launch gates checked in `STATE.md` section 5 before it is sold, and every client needs the per-tenant enablement and compliance record in `POLICIES.md` section 7.

| ID | Capability | Action type | Trigger | What it does | Key guardrails |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `C1` | AI Voice Receptionist (24/7 & Overflow) | `ai_voice_receptionist` | After hours, or a call unanswered past the owner's ring limit | Answers, qualifies, books or takes a message, sends the owner a summary | AI and recording disclosure, transfer on request, emergency transfer, approved script only |
| `C2` | Missed-Call Text-Back | `missed_call_sms_bot` | Missed call to a tracked line | One informational text to that number with booking or callback options, then handles replies | 10DLC registered, reply only to that caller, no promo content, STOP honored |
| `C3` | Quote & Estimate Follow-Up | `outbound_quote_followup_bot` | Open estimate at set intervals (as `auto-05`) | Capped automated texts to the customer who requested the quote | Stops on reply, booking, decline or opt-out; quiet hours |
| `C4` | Reactivation & SMS Promotions | `outbound_reactivation_blast` | Owner-approved campaign or due-for-service list (as `auto-23`) | Sends the campaign to consented contacts | Written consent per contact, DNC and suppression scrub, frequency cap, `L2` approval per campaign |
| `C5` | Two-Way Booking & Dispatch Write-Back | `crm_two_way_dispatch_write` | Booking made by C1 to C4 | Creates or moves the job in the client's CRM | Owner-set availability and job types only, Growth Ledger log with rollback, human confirm for first 30 days |
| `C6` | Healthcare Versions | `*_phi` variants of C1 to C5 | As above, for dental and medical | As above, with PHI kept inside BAA-covered systems | BAA chain (platform to Pimento to practice), `non_phi_strict` everywhere else |

**Recommended launch order:** C1 and C2 together for home services (the strongest fit with `auto-04` and `auto-26`, which already show the missed-call leak), then C3 and C5, then C4, then C6. All six are approved; the order only sets which launch gates are worked first.
