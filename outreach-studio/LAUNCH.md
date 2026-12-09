# Outreach Studio: launch guide

This is the step-by-step list for taking Outreach Studio from "built and tested" to "live and sending". It is written so a person or a coding agent (for example Antigravity) can follow it one step at a time.

Status when this guide was written: the code is complete on branch `claude/brave-ptolemy-l1mnjp`. Typecheck, 30 tests and the dash check all pass. Nothing is deployed yet.

## Rules for whoever follows this guide

Read `../AGENTS.md` first. The short version:

1. **Secrets never go in chat, in files, or in git.** API keys, OAuth client secrets and the signing key are only ever typed into `npx wrangler secret put NAME --env production` by the owner, in their own terminal. An agent may run that command, but the owner types the value at the prompt. Never write a key into `wrangler.jsonc`, `README.md`, this file, or a commit. `.dev.vars` is for local use and is gitignored: never commit it.
2. **No em dashes** anywhere. Use commas, colons or a spaced hyphen ( - ). Check with `npm run check:dashes`.
3. **No Layer C claims.** No AI receptionists, missed-call text-back bots, automated SMS blasts or unsupervised follow-up bots in any copy.
4. **Honest labels.** Demo businesses say "Demo Data". If a key is missing or a budget cap is hit, the studio shows "unavailable" with a reason. Do not add fallbacks that invent numbers.
5. **No prospect data in git.** No live prospect reports, screenshots or exports get committed.
6. **Run `npm run check` before every deploy.** It must pass.
7. **Ask the owner** whenever a step needs a decision (a domain, a name, an address). Do not guess.

## Step 0: get the code running locally

Needs Node 22.6 or newer and git.

```bash
git clone https://github.com/nativesequence/PimentoWorks
```

```bash
cd PimentoWorks
```

```bash
git checkout claude/brave-ptolemy-l1mnjp
```

```bash
cd outreach-studio
```

```bash
npm install
```

```bash
npm run check
```

Expected: both typechecks pass, 30 tests pass, dash check passes.

Optional, to click around locally first:

```bash
cp .dev.vars.example .dev.vars
```

```bash
npm run dev
```

Open http://localhost:8787. `DEV_AUTH=1` in `.dev.vars` skips sign-in on localhost only. Rooms (Spreads) are at http://localhost:8787/r/<slug>. With no API keys, research shows "unavailable" and drafts use templates. That is expected.

## Step 1: owner decisions (ask, then edit config)

Ask the owner for:

| Input | Example | Goes in |
| --- | --- | --- |
| Studio domain (private, only the owner signs in) | `studio.pimentoworks.com` | `wrangler.jsonc` |
| Room domain (public, prospects open Spreads here) | `for.pimentoworks.com` | `wrangler.jsonc` |
| Sender name | the owner's name | `wrangler.jsonc` |
| Sender email (the Gmail or Workspace address that sends) | ask the owner | `wrangler.jsonc` |
| Time zone | `America/New_York` | `wrangler.jsonc` |
| Daily and monthly AI budget caps in USD | 5 and 60 | `wrangler.jsonc` |
| Physical mailing address for email footers (CAN-SPAM requires one) | a street address or PO box | Settings, Brands (or `src/core/config.ts`) |

Then edit `outreach-studio/wrangler.jsonc`, in the `env.production` block only:

1. Replace the values in `env.production.vars`:
   - `STUDIO_BASE_URL`: `https://<studio domain>`
   - `ROOM_BASE_URL`: `https://<room domain>`
   - `SENDER_NAME`, `SENDER_EMAIL`, `TIMEZONE`
   - `AI_DAILY_BUDGET_USD`, `AI_MONTHLY_BUDGET_USD`, `RESEARCH_RUN_BUDGET_USD` if the owner wants different caps
2. Uncomment the `routes` block and put the two real domains in place of `studio.example.com` and `for.example.com`. Add a comma after the `triggers` line so the JSON stays valid.

Leave the top-level `vars` block alone. It is for local dev.

Mailing address: the brand default is `address: 'Pimento Works, Atlanta, Georgia'` in `src/core/config.ts`. That is not a full postal address. Either change it there before deploy, or change it after deploy in the studio under Settings, Brands. One of the two must happen before any real email goes out.

Run `npm run check` again, then commit the config change (it has no secrets in it).

## Step 2: Cloudflare account and domains

The owner does the browser parts. The agent can run the commands.

1. Log in so wrangler can deploy:

   ```bash
   npx wrangler login
   ```

   This opens a browser. The owner approves. No token is pasted anywhere.

2. In the Cloudflare dashboard, make sure the root domain (for example `pimentoworks.com`) is added to the account and its nameservers point at Cloudflare. If the domain is currently served by GitHub Pages, only the two new subdomains need to be added. The existing site keeps working.

3. Protect the studio with Cloudflare Access (Zero Trust):
   - Zero Trust, Access, Applications, Add an application, Self-hosted.
   - Application domain: the **studio** domain only. Do not put Access on the room domain, prospects must open Spreads without signing in.
   - Policy: Allow, Emails, the owner's email.
   - After saving, copy two values from the app's overview: the **team domain** (looks like `yourteam.cloudflareaccess.com`) and the **Application Audience (AUD) tag**.

   These are set as secrets in Step 4 (`ACCESS_TEAM_DOMAIN`, `ACCESS_AUD`, `ALLOWED_EMAILS`).

## Step 3: Google Cloud (Gmail drafts and Maps)

One Google Cloud project covers both.

### 3a. Gmail OAuth (so the studio can create drafts and read replies)

1. console.cloud.google.com, create or pick a project.
2. APIs and Services, Library: enable **Gmail API**.
3. OAuth consent screen:
   - If the sender is a Google Workspace account, choose **Internal**.
   - If it is a personal Gmail, choose External, leave it in Testing, and add the owner's address as a test user.
   - Scopes: `gmail.compose` and `gmail.readonly`.
4. Credentials, Create credentials, OAuth client ID, type **Web application**.
   - Authorized redirect URI: `https://<studio domain>/auth/google/callback`
5. Keep the Client ID and Client Secret open in that browser tab for Step 4. Do not copy them into chat or a file.

### 3b. Google Places API (powers the Google Maps and Reviews checkup areas)

1. APIs and Services, Library: enable **Places API (New)**.
2. Billing must be on for the project. Each prospect checkup makes two calls, about $0.07 list price, and every call is checked against the run budget and logged in the AI ledger.
3. Credentials, Create credentials, API key. Then Edit the key, API restrictions, Restrict key, choose only **Places API (New)**.
4. Keep it open for Step 4.

Without this key the checkup still works, but Maps and Reviews show "Not checked" with the reason.

## Step 4: set production secrets

Run each command from `outreach-studio/`. Wrangler prompts for the value. **The owner types or pastes the value at that prompt, in their own terminal.** The agent never sees or stores it.

```bash
openssl rand -base64 32
```

That prints a random signing key. Use it for the first secret below.

```bash
npx wrangler secret put SIGNING_KEY --env production
```

```bash
npx wrangler secret put STUDIO_TOKEN --env production
```

(`STUDIO_TOKEN` is a long random backup password for `/auth/login`. Another `openssl rand -base64 32` works.)

```bash
npx wrangler secret put ACCESS_TEAM_DOMAIN --env production
```

```bash
npx wrangler secret put ACCESS_AUD --env production
```

```bash
npx wrangler secret put ALLOWED_EMAILS --env production
```

(`ALLOWED_EMAILS` is a comma-separated list, usually just the owner's address.)

```bash
npx wrangler secret put GOOGLE_CLIENT_ID --env production
```

```bash
npx wrangler secret put GOOGLE_CLIENT_SECRET --env production
```

```bash
npx wrangler secret put GOOGLE_PLACES_API_KEY --env production
```

```bash
npx wrangler secret put ANTHROPIC_API_KEY --env production
```

Optional, for the AI search visibility area (each engine that has no key shows "unavailable"):

```bash
npx wrangler secret put OPENAI_API_KEY --env production
```

```bash
npx wrangler secret put PERPLEXITY_API_KEY --env production
```

```bash
npx wrangler secret put GEMINI_API_KEY --env production
```

Note: the first `secret put` may say the Worker does not exist yet and offer to create it. Say yes.

## Step 5: deploy and smoke test

```bash
npm run deploy
```

That runs `npm run check` and then `wrangler deploy --env production`. The custom domains from Step 1 attach automatically. DNS can take a few minutes.

Smoke test, in order:

1. Open `https://<studio domain>`. Cloudflare Access asks for the owner's email, then the studio loads.
2. Open `https://<room domain>/r/anything`. It should show "room not found" and **no** sign-in. That proves rooms are public and the studio is private.
3. Settings: check sender name, email, mailing address (Brands), and that the integrations list shows Google Maps, Claude and each AI engine as connected or "unavailable" as expected.
4. Connect Gmail from Settings. Approve the Google screen.
5. Deliverability panel: read what it reports for SPF, DKIM and DMARC.
6. Add a test prospect using the owner's own business. Run research. Confirm the checkup shows six areas, with real Google Maps and Reviews readings.
7. Build the email with the "6-Minute Self-Checkup" or checkup offer. Publish the Spread. Open it on a phone.
8. Create the Gmail draft and send it **to the owner's own address**. Check the snapshot card renders, the "See the full report" button opens the Spread, and the footer shows the mailing address.

## Step 6: email authentication on the sending domain

Do this before sending to anyone real.

1. **SPF**: one TXT record on the sending domain that includes Google (`include:_spf.google.com`). Only one SPF record per domain.
2. **DKIM**: Google Workspace Admin, Apps, Gmail, Authenticate email, generate the key, add the TXT record, click Start authentication. (Personal Gmail addresses send as gmail.com and skip this.)
3. **DMARC**: TXT at `_dmarc.<domain>`, start with `v=DMARC1; p=none; rua=mailto:<a reporting address>`. Move to `p=quarantine` after a few clean weeks.

Re-check the Deliverability panel afterwards. Start slow: under 30 sends a day for the first few weeks.

## Step 7: wrap up

- Update `../STATE.md` with what was deployed and when.
- Run `npm run check` one last time.
- Commit and push to `claude/brave-ptolemy-l1mnjp`. Open a pull request into the main branch only if the owner asks for one.

## Where things live

| Thing | File |
| --- | --- |
| Worker config, domains, budgets | `wrangler.jsonc` |
| Brand defaults, offers (Checkup, 6-Minute Self-Checkup) | `src/core/config.ts` |
| Checkup grading for the six areas | `src/core/checkup.ts` |
| Google Places lookups | `src/core/places.ts` |
| Email HTML and text | `src/core/email.ts` |
| The public Spread page | `src/core/room.ts` |
| Sign-in (Access, token, dev) | `src/auth.ts` |
| Full feature docs | `README.md` |
