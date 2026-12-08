# Pimento Works Outreach Brief (`OUTREACH_BRIEF.md`)

**Status:** v1.0, built 2026-12-08. Code in `services/outreach/` (Cloudflare Worker) and `outreach/` (owner console).
**Governs:** how Pimento Works finds, contacts and follows up with prospective clients. Read with `POLICIES.md` (evidence, authority levels) and `AUTOMATIONS_BRIEF.md` (Layer C firewall).

---

## 1. Why this exists

The free Checkup Studio is the wedge (`MASTER_BRIEF.md`). Until now the only way a business saw one was by finding the site first. The Outreach Desk closes the loop: it puts a real, private checkup in front of a business owner with a short, honest email, then gets out of the way.

It is built on one idea: **the email is only allowed to say what the checkup observed.** Every number in every email must trace to a finding the collector (or the owner) observed, with a source, a timestamp and a method. The owner fact-checks the evidence before anything is drafted, and approves the exact words before anything is sent.

What makes it better than a typical outreach tool (including the Native Sequence studio it was modelled on):

| Typical cold email tool | Outreach Desk |
| --- | --- |
| Hand-typed "signals" and merge fields | Findings generated from the `CheckupReport v1.0.0` evidence, each with source, time, method and limits |
| Nothing stops an invented statistic | Claim checker blocks any number not in the cited evidence, prices, guarantees, Layer C wording, em dashes, extra links and leftover placeholders |
| Open-tracking pixels | No pixels. The signal is real: the edge read receipts show when someone actually reads their private checkup |
| Send-and-pray volume | Warm-up cap, health gate that pauses itself on bounces or unhappy replies, live SPF / DKIM / DMARC / MX check |
| Unsubscribe link buried or missing | RFC 8058 one-click unsubscribe header plus a footer link, honored instantly and permanently |
| Reply handling by hand | Every reply stops the sequence at once. Replies are sorted (1 / 2 / 3 menu, opt-out, bounce, out-of-office) and a draft answer is prepared for approval |
| AI writes whatever it likes | AI may only polish the opener and the finding paragraph, inside a daily budget, and its draft must pass the same claim check or the template is used |
| Lists bought or scraped | Public business listings (Google Places) and only email addresses the business published on its own site, robots.txt respected |
| A dashboard you must remember to open | 7 AM weekday digest, reply alerts, "reading now, call them" tasks, and an MCP server so Claude can answer "what needs me today?" |

---

## 2. The flow

```text
Source ──> Checkup ──> Review gate ──> Draft ──> Approve (L2) ──> Send ──> Replies ──> Call
 Places     collector    owner           template   owner signs       cron in    sequence     edge read
 CSV        report.json  fact-checks     or AI      off on all 3      send       stops on     receipts:
 by hand    or owner     findings        polish     touches           windows    any reply    "call now"
            observation
```

1. **Source.** Search Google Places by vertical and area (costed per call against `PLACES_DAILY_BUDGET_USD`), import a CSV, or add one by hand. Each prospect gets a fit score (0-100) with reasons: website present, published business email, number of observed leaks, review count, priority vertical. Duplicates are matched by Places ID or domain. Anything on the do-not-contact list arrives already suppressed.
2. **Contact.** "Find published email" reads only the business's own homepage and contact/about pages (SSRF-checked, robots.txt respected, 3 pages maximum) and ranks what it finds (same-domain first, role addresses like `info@` and `office@` are fine). No guessing patterns, no third-party enrichment, no bought lists. Where an address came from is stored and shown at approval.
3. **Checkup.** Attach the collector's `report.json` (`npm run collect`). The desk turns it into plain-English findings: no tap-to-call button, slow on a phone, weak map pack (top 3 in 10 or fewer of 25 grid cells, naming the most frequent rival), no analytics, no quote form, NAP conflicts, no LocalBusiness schema. Anything the collector did not observe (status `demo` or `unavailable`) is never sendable. The owner can add a finding they observed themselves (for example "called the main line at 6:40 PM and it rang out"), which must say how and when.
4. **Review gate.** The owner opens the private checkup, confirms each finding is true today, and signs off. Nothing can be drafted before this. **Demo Data reports can never pass the gate.**
5. **Draft.** Three touches are drafted from the template, or with AI polish (see section 6). Each draft shows its claim-check result and the evidence it cites, with a "How we checked this" drawer.
6. **Approve (L2).** One approval covers the exact words of all three touches. Approval re-runs the claim check; any blocked item stops it. Edits after approval are not possible; redraft instead.
7. **Send.** The cron (every 10 minutes) sends what is due, inside the send windows, under the daily cap, after re-checking stage, suppression, snooze, link expiry and the claim check one last time.
8. **Replies.** Every 20 minutes the desk reads its own threads and the bounce notices. **Any reply stops the sequence.** The desk then sorts it and prepares an answer for approval (section 5).
9. **Call.** When someone spends a minute or more reading their private checkup in the last 7 days, they appear under "Reading their checkup now" with a tap-to-call button. Calls are made by a person.

---

## 3. Policies (binding)

1. **Evidence only.** Every number must appear in the cited observed evidence. Allowed without evidence: 1, 2, 3 (the reply menu), 15, 20, 30 (minutes), and the link expiry day. Enforced in code (`services/outreach/src/lint.ts`) at draft, edit, approval and send.
2. **Human approval (L2).** No first email, follow-up or reply leaves without the owner approving the exact words (`POLICIES.md` authority levels). The desk acts on its own only to **protect**: suppressing an address on opt-out, bounce or a hostile reply, pausing all sending when health drops, cancelling unsent touches when anyone replies.
3. **No Layer C.** Email only. No SMS, no automated calls or voicemail drops, no AI receptionist, no auto-replies to prospects, no reactivation blasts (`AGENTS.md` section 2, `AUTOMATIONS_BRIEF.md`). TCPA rules on texting and robocalls do not apply because the desk does neither.
4. **No prices or promises in cold email.** No dollar amounts, no "guarantee", no ranking or revenue promises. Pricing is discussed on a call using the locked ladder (`DECISIONS.md` ADR-003).
5. **CAN-SPAM.** Accurate From and Subject, a line saying it is a sales note, the real postal address (`POSTAL_ADDRESS`, sending is blocked without it), a working one-click unsubscribe (RFC 8058 `List-Unsubscribe` + `List-Unsubscribe-Post`, plus a footer link and a `mailto:`), honored immediately and permanently. A GET on the unsubscribe link only shows a confirm button, because mail scanners prefetch links.
6. **Do-not-contact is permanent.** By address or whole domain. Checked at creation, draft, approval and send. "3", "remove me", "unsubscribe", "stop", bounces and hostile replies are added automatically.
7. **Passive collection.** Prospect sites are read, never submitted to (`AGENTS.md` section 3). No form fills, no fake bookings, no calls to "test" them, no login or CAPTCHA bypass.
8. **No list buying, no guessing.** Only addresses published by the business or given to us. The source is stored and shown.
9. **Budgets, no silent fallbacks.** Places and AI calls are costed and capped per UTC day (`outreach_spend`). Missing key or spent budget returns an explicit `unavailable` with the reason; the template path always works.
10. **Privacy.** Prospect data lives in D1 and private R2, never in Git. Read receipts are on private links only and respect the opt-out and Global Privacy Control already built into the Studio. The emails carry no tracking pixel.

---

## 4. The sequence

Timing: touch 1 at the next send slot after approval, touch 2 three business days later, touch 3 five business days after that. Send windows are Eastern Time: Monday to Thursday 7:10-10:45 and 13:00-15:30, Friday mornings only, never weekends or US federal holidays. Each prospect gets a stable jitter so sends do not land on the same minute. Touches 2 and 3 reply in the same Gmail thread (`In-Reply-To` / `References`).

Format: plain text first (the "two-reader" rule: it must read well as plain text in a phone notification and in a full client), with a light HTML twin that has no images, no remote fonts and no tracking. Under 150 words. One link only: the private checkup.

**Touch 1** (subject: `{Business}: {hook}`, for example "Peachtree Comfort HVAC: the call button on your phone site")

```text
Hi Dana,

I'm Christian, I run Pimento Works here in Atlanta. This week I ran a public, read-only checkup on Peachtree Comfort HVAC and one thing stood out:

On a phone, your homepage has no tap-to-call button, so someone who searched "hvac repair" has to copy your number by hand.

You can check it yourself: open peachtreecomfort.example on your phone and look for a call button without scrolling.

The full private checkup is here, no form or login: {private link}
It stays up until Wednesday, December 30.

If it is useful, just reply with a number:
1 - send me the quick fixes in plain text
2 - let us find 20 minutes to walk through it
3 - not interested, do not email me again

{Name}
Pimento Works, Atlanta
```

**Touch 2** (`Re:` same thread): a second observed finding with how to check it, the link again, and the 1 / 2 / 3 menu in one line.

**Touch 3** (`Re:` same thread): closes the loop. The checkup comes down on its expiry date, no more emails after that, reply 1 for the fixes in plain text, no call needed.

**Footer** (added at send time): "A sales note from Pimento Works, {postal address}" and the one-click unsubscribe link.

**Reply drafts** (always approved by the owner before sending, in the same thread):
- **1 (wants the fixes):** the top three fixes from the evidence, in plain text, in order. No link, no call ask.
- **2 (wants to talk):** the booking link (`BOOKING_URL`) and an offer to work around their time.
- **Question, wrong person, unclear:** flagged for the owner with no auto-draft; answer from Gmail and mark handled.
- **3, opt-out, hostile, bounce:** suppressed at once, nothing to answer.
- **Out of office:** the next touch waits until the return date, or 5 business days if none is given.

---

## 5. Replies, signals and the morning routine

- **Classification:** rules first (menu digits with quoted text stripped, opt-out words, bounce senders and DSN text, auto-reply headers and phrases, return dates). Claude reads only replies the rules call `unclear` or `question`, within the AI budget.
- **Alerts:** each reply that needs a person sends an alert to `NOTIFY_TO`. With the `send_email` binding it goes through Cloudflare; without it, it goes from the connected Gmail mailbox (so no Email Routing is needed on a Google-hosted domain).
- **7 AM digest (weekdays, ET):** replies to answer, who is reading their checkup (with phone numbers), checkups to fact-check, sequences to approve, failed sends, and sending health.
- **Reading signal:** from the edge Worker's `view_sessions` (same D1 database). It shows visits, time spent and which sections they read most.

---

## 6. AI use (bounded)

- Optional, off unless `ANTHROPIC_API_KEY` is set. Daily cap `OUTREACH_AI_DAILY_BUDGET_USD` (default $2), checked against the worst-case cost before each call and recorded after.
- **Draft polish:** may rewrite only the subject, the opener and the finding paragraph of touch 1, from the observed findings it is given, and must list which findings it cited. Structured JSON output. The result must pass the claim check; if it fails, the template is used and the owner is told why.
- **Reply reading:** only for replies the rules cannot sort.
- The model is set with `OUTREACH_AI_MODEL` (default in `services/outreach/src/ai.ts`), with server-side fallback.

---

## 7. Deliverability setup

1. **Use a separate sending domain**, for example `getpimento.com` or `pimentoworks.co`, so a cold-email complaint can never hurt `pimentoworks.com` (client and invoice mail). Point its website at `pimentoworks.com`.
2. **Google Workspace mailbox** on that domain (a real person's name, for example `christian@getpimento.com`). Add a profile photo and a signature.
3. **DNS on the sending domain:** SPF `v=spf1 include:_spf.google.com ~all`; DKIM from the Workspace admin console (selector `google`, 2048-bit); DMARC `v=DMARC1; p=none; rua=mailto:...` to start, moving to `quarantine` after a clean month; Google MX records. The Deliverability tab checks all four live.
4. **Warm-up:** the desk starts at 8 sends a day and adds 6 a week up to `OUTREACH_DAILY_CEILING` (default 30). Use the mailbox normally for a week or two before the first send.
5. **Health gate:** sending pauses itself if, over the last 30 days, bounces exceed 3% (after 20 sends), unhappy replies exceed 1% or reach 3, or opt-outs exceed 8% (after 40 sends). The owner gets an alert with the reason. `SEND_PAUSED = "1"` stops everything by hand.
6. **Gmail limits:** Workspace allows far more than 30 a day; the cap is about reputation, not quota.

---

## 8. Architecture

```text
outreach/index.html (owner console, noindex, Bearer key in sessionStorage)
        │  HTTPS + Authorization: Bearer OUTREACH_ADMIN_KEY
        ▼
services/outreach (Cloudflare Worker "pimento-outreach")
  ├─ /api/outreach/*       owner API (prospects, findings, review, drafts, approve, replies, metrics, export)
  ├─ /mcp                  MCP server (Streamable HTTP, JSON-RPC), same owner key
  ├─ /u/:token             one-click unsubscribe (GET confirm, POST acts)
  ├─ /auth/google/callback Gmail OAuth (one-time state)
  └─ cron */10             send due, sync replies (20 min), 7 AM digest
        │
        ├─ D1 "pimento-edge" (shared with services/studio-edge)
        │    outreach_prospects, outreach_messages, outreach_replies, outreach_events,
        │    outreach_suppressions, outreach_spend, outreach_kv   (+ reads view_sessions)
        ├─ R2 (optional) tenants/prospects/reports/{reportId}/report.redacted.json
        ├─ Gmail API (gmail.send + gmail.readonly), refresh token sealed with AES-GCM
        ├─ Google Places Text Search (New), costed and capped
        └─ Claude API (optional), costed and capped
```

Private checkup links use the same HMAC token format as `services/studio-edge` (`{tenantId, reportId, exp}`, signed with `STUDIO_SIGNING_SECRET`), opening `/studio/?token=...&api=EDGE`. For the link to show the full report, the report must be in the edge's R2 bucket: bind the same bucket to the desk (`STUDIO_REPORTS_BUCKET`) and attached observed reports are stored there automatically.

Key files: `src/evidence.ts` (findings), `src/lint.ts` (claim checker), `src/compose.ts` (copy and MIME), `src/time.ts` (windows and holidays), `src/replies.ts`, `src/deliverability.ts`, `src/sourcing.ts`, `src/ai.ts`, `src/gmail.ts`, `src/links.ts`, `src/desk.ts`, `src/mcp.ts`, `src/worker.ts`, `schema.sql`.

---

## 9. Setup runbook

1. **D1:** apply the tables to the existing edge database: `npx wrangler d1 execute pimento-edge --remote --file=services/outreach/schema.sql`.
2. **Config:** copy `services/outreach/wrangler.toml.example` to `services/outreach/wrangler.toml` (gitignored) and fill in the values, including `POSTAL_ADDRESS`, `OUTREACH_SENDING_DOMAIN` and `NOTIFY_TO`.
3. **Google OAuth client:** in Google Cloud, create an OAuth client (Web application), enable the Gmail API, add the redirect URI `https://<desk-worker-url>/auth/google/callback`, and set the consent screen to Internal (Workspace) so no verification is needed.
4. **Secrets** (`npx wrangler secret put NAME` in `services/outreach/`): `OUTREACH_ADMIN_KEY`, `OUTREACH_SIGNING_SECRET`, `STUDIO_SIGNING_SECRET` (same value as the edge), `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and optionally `ANTHROPIC_API_KEY` and `GOOGLE_PLACES_API_KEY` (restrict the Places key to the Places API).
5. **Deploy:** `cd services/outreach && npx wrangler deploy`.
6. **Console:** open `https://pimentoworks.com/outreach/`, enter the Worker URL and the owner key, go to Deliverability, connect Gmail, and fix anything marked Missing.
7. **First run:** add 5 to 10 prospects, run the collector on each, attach the reports, fact-check, draft, read every word, approve. Watch the first week's replies and the health gate before raising the ceiling.

Optional: put `/outreach/` and the Worker behind Cloudflare Access as a second lock; the desk records the Access user as the approver when present.

---

## 10. MCP (Claude as a desk assistant)

```bash
claude mcp add --transport http pimento-outreach https://<desk-worker-url>/mcp --header "Authorization: Bearer <OUTREACH_ADMIN_KEY>"
```

Tools: `outreach_today` (what needs a person now), `prospect_lookup` (a business, its findings, messages and replies), `pipeline_summary` (stages and the 30-day funnel), `draft_sequence` (drafts only, still behind the review gate), `suppress_contact` (protective). There is deliberately **no send or approve tool**: approval stays with a person in the console.

---

## 11. Metrics

The "What works" tab shows the last 30 days: sent, opened their checkup (real reads, not pixels), replied, positive (wants fixes, wants a call, or moved to booked / proposal / won), broken down **by the finding that opened the conversation** and by vertical, plus pipeline stages and paid-call spend. Use it to lead with the findings that start conversations. Export the whole desk as CSV (formula-injection safe).

---

## 12. Tests

`npm run test:outreach` (part of `npm test`): unit tests for send windows and holidays, findings, the claim checker, MIME and unsubscribe headers, signed links (cross-checked against the edge's verifier), reply sorting, sourcing and deliverability; end-to-end tests through the HTTP Worker on a real SQLite D1 covering the review gate, Demo Data refusal, approval, sending in window, threading, reply handling, alerts, one-click unsubscribe, the health gate, CSV import, AI fallback and the MCP tool list.

---

## 13. Roadmap

- Weekly re-collection of prospects in sequence so a fixed issue is never emailed about.
- Per-vertical copy variants chosen by the "What works" data, still claim-checked.
- A second sending mailbox with round-robin once the first is warm.
- Booked-call sync from Google Calendar to move prospects to `booked` automatically.
- A Growth Room hand-off: a won prospect becomes a tenant with its checkup as the locked baseline.
