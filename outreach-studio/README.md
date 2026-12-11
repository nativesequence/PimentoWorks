# Outreach Studio

A one-operator outbound studio. It researches a company, builds them a private, time-limited **Spread**: a web page (the room) with an evidence-first checkup of how they show up on Google Maps, their site, reviews, listings, AI answers and social, plus the quick wins. It writes the emails around it, sends them from your Gmail only when you click, and tells you who actually read the room.

Built for Pimento Works out of the box: every offer is a door into the Free Checkup Studio. More brands and offers can be added in Settings.

| Offer | Angle (from pimentoworks.com) | Room |
| --- | --- | --- |
| Free Checkup (default) | Six places customers judge you | Six-area checkup report (Maps, website, reviews, listings, AI search, social), what's working and what's broken, quick wins; the email carries a preview of it |
| Named When People Ask AI | AI search (GEO) | Multi-engine readout, crawler access, schema patch |
| A Site That Answers First | Speed, tap-to-call, conversion | Mobile response, tap-to-call, crawl and schema basics |
| One Bill Instead of Four Vendors | Foundation Sprint, then Growth | Outside-in read, where facts disagree, first 30 days |
| No Lead Left Sitting | Safe workflows, zero spam bots | Where leads can slip, website basics, AI answers |
| The 6-Minute Self-Checkup | Evergreen, no research | Six checks any owner can run from a phone, checklist download |

**The checkup report.** The Free Checkup offer runs a quick checkup on a business in six places: Google Maps (Business Profile and one local search position), the website, Google reviews, listings (does Google match the website), AI search answers, and social profiles linked from the site. It produces one report with a status per area (Working, Needs work, Broken, Not checked), what's working, what's broken and the quick wins in order. The first email shows a six-row snapshot of that report with a "See the full report" button to the room, and reply 01 asks for the full checkup (Maps across the service area, every listing, review replies, social and ad activity), which lands in Today as **Run their full checkup**.

- Statuses come from fixed rules over observed readings, never from a model, and the report is locked: room text edits and the publish request cannot change it.
- Maps, reviews and listings need `GOOGLE_PLACES_API_KEY` (Google Places API, New). Two calls per prospect, about $0.07 at list price, budget-checked first and recorded on the ledger. Without a key, or over a cap, or on an API error, those areas say "Not checked" and why; nothing is filled in.
- Each area has a "How we checked this" drawer with source, time, method and limits. Google data is attributed to Google Maps. Google's terms limit how long Places content may be stored, so keep `retainDays` short for checkup rooms.
- Any researched offer can turn the report on in Settings.

**The evergreen offer.** The 6-Minute Self-Checkup is a reusable cold email for lists where research is not worth the spend yet. Every business gets the same message (what did a booked job cost you last month, and four vendors still missing leads) and the same six-check room, personalised only by name and company. It runs no probes, spends nothing, and the room says plainly that nothing in it was observed about them. A reply of `01` ("Run my free checkup") lands in Today as **Start checkup**, which moves that prospect to the Free Checkup offer and queues real research, so you only pay for research on people who asked. Any offer can be marked evergreen in Settings.

Rooms and emails use the site's look: warm paper, the pepper mark and lowercase wordmark, Cabinet Grotesk headlines with a Gambetta italic accent, pimento red pill buttons, and the "Book 30 minutes with the founder" link. Room fonts are served same-origin from `<room base>/_f/` (an allowlist in `ROOM_FONTS`), so rooms still load nothing from other sites.

Every room says plainly what it could and could not observe, and points to the full Free Checkup Studio (reviewed live with the founder, no obligation) as the next step. No offer mentions Layer C bots, and none promises rankings.

## What it does

| Step | What happens |
| --- | --- |
| **Import** | Paste or drop a CSV in any column order. Duplicates and Do Not Contact entries are caught on the way in. |
| **Research** | A passive, SSRF-guarded read of the public site (title, JSON-LD, robots.txt AI crawler access for 13 bots, llms.txt, sitemap), plus ChatGPT, Perplexity, Gemini and independent Claude and Muse probes with web search: a branded question and an unbranded category question. Everything runs in background jobs inside the AI budget. |
| **Draft** | The primary model writes the room and all three emails from the observed evidence only, with a fit score and reasons. With no key or no budget, an honest template is used, labeled as such. |
| **Compose** | Evidence on the left, room and email editor in the middle, a live sandboxed preview of each touch on the right (HTML and its plain-text twin). Rewrite any field with one click, keep up to 3 subject variants for A/B, fix JSON-LD with inline validation. |
| **Publish** | The room goes live at `ROOM_BASE_URL/<company>-<random>` with a countdown (default 72h), then archives itself and returns a polite 410. |
| **Send** | Touch 01 (the room), touch 02 (archival notice, threaded under 01), optional touch 03 (last note). Send now, schedule into the recipient's morning window, or create a Gmail draft. Business days, US holidays, quiet days, a daily cap and minimum spacing are all respected. |
| **Listen** | Gmail sync every 5 minutes: replies are matched to rooms, `01` / `02` / `03` commands detected under quoted text, out-of-office return dates respected, bounces flagged, manual sends reconciled, and the primary model triages each reply and drafts a suggested answer for you to review. |
| **Follow up** | The Today queue ranks what needs you: bounces, 01 brief requests (one click drafts a threaded reply with the brief and JSON-LD attached), 02 bookings, replies, late clicks on archived rooms (regenerate in one click), warm readers, then due touches. |

## How it is better than the brief

- **Real reads, not pixel opens.** No tracking pixels in any email. A visit only counts as a read after scroll depth or dwell is confirmed by the page; link scanners, prefetches, cloud ASNs and headless agents are filtered. No IP address, user agent or cookie is ever stored, and Global Privacy Control strips location too.
- **Five answer engines with receipts.** Every reading has "How we checked this": the exact query, model, time, cost, citations and limits. A missing key or a reached cap reads "unavailable" with the reason, never a guessed number.
- **Hard AI budget.** Daily, monthly and per-prospect caps, checked against the worst case before every call, with a full ledger in Insights.
- **Human-approved sending only.** Nothing sends on its own. Scheduling is an explicit approval for that one touch, canceled automatically by a reply, a bounce or an opt-out. The MCP endpoint has no send tool at all.
- **Compliance built in.** RFC 8058 one-click unsubscribe on every touch, postal address in every footer, Do Not Contact checked at import, publish, send and scheduled send, SPF / DMARC / MX checks in Settings.
- **Threading that holds.** Touch 02 and 03 reply in the same Gmail thread (`In-Reply-To`, `References`, `Re:` subject), so the conversation stays in one place for them and for you.
- **Live.** A hibernating WebSocket streams room visits, reads, copies, downloads and replies into the Studio as they happen.
- **Agent access.** `/mcp` is a Model Context Protocol endpoint (Streamable HTTP) so Claude or another agent can read the queue, research prospects, draft and publish rooms, and add to Do Not Contact, using the same bearer token. It cannot send email.
- **No house style drift.** En and em dashes are converted to hyphens in every room and email, and `npm run check:dashes` keeps them out of the code.

## Stack

- **Cloudflare Workers** with Static Assets for the Studio UI.
- **One SQLite-backed Durable Object** (`Workspace`) holds all state and runs all background work from alarms: room expiry, scheduled sends, Gmail sync, research and triage jobs. A 15-minute cron is only a safety net.
- **Claude** through `@anthropic-ai/sdk` with structured outputs (zod schemas), web search and adaptive effort. OpenAI Responses, Perplexity Sonar and Gemini with Google Search grounding through plain `fetch`.
- **Studio UI:** TypeScript and lit-html, bundled by esbuild into one module. A strict CSP (no inline script or style), View Transitions, native `<dialog>`, a Cmd+K command palette, keyboard shortcuts (`g t`, `g p`, `g r`, `n`, `/`), a 390px bottom-tab layout, and an installable web manifest.
- **Tests** run the same core code on Node's built-in `node:sqlite`, with no Cloudflare runtime needed.

```
src/worker.ts        Host routing (studio vs rooms), auth gate, security headers, cron
src/workspace.ts     Durable Object: SQLite, alarms, WebSocket live feed
src/auth.ts          Cloudflare Access JWT, bearer token, session cookie
src/core/app.ts      All business logic and the HTTP API
src/core/*.ts        Research (scan, ai, ledger), content, email (MIME), gmail, room page,
                     cadence queue, bot filtering, time math, MCP server, SQLite schema
ui/                  Studio client (lit-html views)
public/              Static assets served to the Studio
tests/               Unit tests and full-loop flow tests (mocked network)
```

## Run it locally

Node 22.6 or newer.

```bash
npm install
```

```bash
cp .dev.vars.example .dev.vars
```

```bash
npm run dev
```

Open http://localhost:8787. `DEV_AUTH=1` skips sign-in on localhost only. Rooms are served at http://localhost:8787/r/<slug>. Add API keys to `.dev.vars` to turn on research engines and Claude drafting; without them everything still works with honest template drafts and "unavailable" readings.

```bash
npm run check
```

That runs both typechecks, the 31 tests and the dash check.

## Deploy

1. **Domains.** Pick a Studio host (for example `studio.yourdomain.com`) and a room host (for example `for.yourdomain.com`). Put both in `env.production.vars` in `wrangler.jsonc` as `STUDIO_BASE_URL` and `ROOM_BASE_URL`, uncomment the `routes` block, and set `SENDER_NAME`, `SENDER_EMAIL` and `TIMEZONE`.
2. **Protect the Studio.** Put the Studio host (not the room host) behind a Cloudflare Access application, then set `ACCESS_TEAM_DOMAIN` (for example `yourteam.cloudflareaccess.com`), `ACCESS_AUD` (the application audience tag) and optionally `ALLOWED_EMAILS`. A `STUDIO_TOKEN` also allows token sign-in at `/auth/login` and bearer access for the API and MCP.
3. **Gmail.** In Google Cloud, create an OAuth client (Web application) with the redirect URI `https://<studio host>/auth/google/callback`, enable the Gmail API, and add the scopes `gmail.compose` and `gmail.readonly`. Then connect from Settings, Gmail.
4. **Secrets.** Set the deployment signing and authentication secrets with `npx wrangler secret put NAME --env production`. Once signed in, save or replace provider credentials under **Settings → AI engines** and Google OAuth credentials under **Settings → Gmail**. Studio encrypts each value with the deployment signing key. Removing a Studio credential restores its Worker binding, if configured.

| Secret | Needed for |
| --- | --- |
| `SIGNING_KEY` | Unsubscribe links, owner preview links, session cookies and sealing Gmail tokens. Generate with `openssl rand -base64 32`. |
| `STUDIO_TOKEN` | Token sign-in, API and MCP bearer access |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Gmail sending, drafts and reply sync |
| `ANTHROPIC_API_KEY` | Claude drafting, rewrites, reply triage and the Claude probe |
| `META_API_KEY` | Direct Meta Model API access for Muse Ember 1.1 |
| `OPENAI_API_KEY`, `PERPLEXITY_API_KEY`, `GEMINI_API_KEY` | The ChatGPT, Perplexity and Gemini probes (each optional) |
| `GOOGLE_PLACES_API_KEY` | Google Maps, reviews and listings in the checkup report (optional; Places API (New) enabled) |

5. **Ship.**

```bash
npm run deploy
```

Budgets default to $5 a day, $60 a month and $1 per prospect. Change `AI_DAILY_BUDGET_USD`, `AI_MONTHLY_BUDGET_USD` and `RESEARCH_RUN_BUDGET_USD` in vars. In Settings, AI engines, each engine card saves its own primary model and thinking effort. Claude and Muse each have a separate key, probe toggle, model and effort. The Drafting engine selector chooses which one writes drafts, rewrites and reply suggestions. Existing workspaces retain their selected drafting engine and probe preferences. The default drafting model is Claude Haiku 5.5 with automatic effort. For adjustable Perplexity thinking, select GPT-6 Luna (Perplexity Agent API). Sonar and Sonar Pro use automatic effort. Muse Ember 1.1 uses Meta’s Responses API (`muse-ember-1.1`) for grounded research, structured drafts, rewrites and reply triage. Its ledger entries use Meta’s token, cached-input and web-search pricing. The other default probe models are `gpt-5.1`, `sonar-pro`, and `gemini-2.5-flash`.

## Deliverability checklist

Settings, Deliverability checks these for you: SPF includes Google, a DMARC record with a policy, MX present, DKIM enabled in Google Workspace, a street or PO box address for every brand, and a sane daily cap (stay under 30 a day for a new sending domain).

## Data and privacy

- Room content and events are kept for `retainDays` (default 30) after a room is published, then purged.
- No prospect data, API key or `.dev.vars` file is committed. All state lives in the Durable Object.
- Research reads public pages with GET only, respects a byte cap and redirect limit, and refuses private, loopback, link-local and metadata addresses, including after DNS resolution.
- Rooms are `noindex, nofollow` and are never linked from anywhere public.

## Demo build (Demo Data only)

`demo/` builds a static, clickable copy of the Studio UI for phones and reviews. It records real API responses from the real core against a fully mocked network and ten fictional `.example` companies, then bundles the UI with a shim that replays them. Every action that would send, save or research is refused with a Demo Data notice.

```bash
node --experimental-strip-types --no-warnings demo/snapshot.ts && node demo/build.mjs
```

Output lands in `demo/dist/` (gitignored), along with `demo/data.json` and `demo/rooms/`.
