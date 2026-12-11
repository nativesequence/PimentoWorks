# Pimento Works: Search, Local and AI Discovery Playbook

Owner: Christian Gregory. Written 2026-12-09 on branch `claude/confident-hawking-3b6twl`.
Single source of truth for discovery facts: `tools/discovery/site.config.mjs`.
Rebuild with `npm run build:discovery`, check with `npm run verify:discovery`.

No playbook can promise #1 rankings or AI citations. What follows engineers every factor Pimento Works controls on-site, and lists the off-site work that decides the rest.

---

## 0. Read this first: the domain is not live yet

On 2026-12-09, `pimentoworks.com` had **no A record and no `www` record** (DNS is on Cloudflare, nameservers `kolton` and `melinda`). The only live site is `https://nativesequence.github.io/PimentoWorks/`, deployed from `main`.

Every canonical tag, sitemap URL, feed and social image on this branch points at `https://pimentoworks.com`. **Do not merge this branch into `main` until the domain serves the site**, or the live GitHub Pages copy will tell search engines that its canonical home is a domain that does not answer.

---

## 1. Decisions made (change any of them in `site.config.mjs`)

| Input | Default chosen | Why |
| --- | --- | --- |
| Canonical host | `https://pimentoworks.com` (apex) | Matches existing JSON-LD and the edge worker's `STUDIO_PUBLIC_URL`. `www` 301s to apex. |
| Hosting | Cloudflare Pages (static, no build step) | DNS and the edge worker are already on Cloudflare; Pages supports `_headers`, `functions/_middleware.js` and a real 404. GitHub Pages cannot send headers or do host redirects. |
| Business address | Service-area business: Atlanta, GA, US plus `areaServed` | No public street address is published anywhere on the site. |
| `sameAs` | Empty | Only live, verified profile URLs belong there. None were confirmed. Fill in after section 5. |
| AI training bots (GPTBot, ClaudeBot, Google-Extended, Applebot-Extended) | Allowed | Maximum AI visibility. Flip `allow: false` per bot and rebuild to opt out; search and citation bots are listed separately. |
| Languages | `en`, `es` | The home page and About page both state English and Spanish programs. |
| `/studio/` | Crawlable but `noindex, nofollow` | A robots.txt block would hide the noindex tag; a linked URL could then be indexed without content. |
| Social images | Generated cards (`npm run build:og`) on the warm-paper palette with the self-hosted fonts | One per public route, 1200x630. |

## 2. Phase 1 audit: gap matrix (before -> after this branch)

| Area | Before | After |
| --- | --- | --- |
| robots.txt | Missing | Generated; search, AI-citation and AI-training bots grouped and documented; private paths disallowed; sitemap referenced. Non-production hosts get `Disallow: /` from the middleware. |
| sitemap.xml | Missing | Generated; 4 public routes only, real content dates from a content-hash ledger (`tools/discovery/lastmod.json`), image tags. |
| 404 | Missing (soft 404s) | `404.html`, brand-compliant, zero JS, `noindex`, links to every hub. Cloudflare Pages and GitHub Pages both return HTTP 404 with it. |
| Canonicals | None on any page | Every public page, plus `Link: rel=canonical` headers from the middleware and on Markdown twins. |
| Host hygiene | None | `functions/_middleware.js`: www -> apex 301, http -> https, `/about` -> `/about/`, `index.html` -> `/`, `X-Robots-Tag: noindex` on every non-production host and private path, `private, no-store` on private HTML. 11 unit tests. |
| Security headers / CSP | None | `_headers`: nosniff, HSTS, referrer and permissions policies, frame protection, CSP in **Report-Only** mode listing every origin the site uses. |
| Open Graph / Twitter | Home only, relative image, no Twitter tags; none on subpages | Full set on all 4 public routes with absolute 1200x630 images and alt text. |
| Titles | 39-69 chars | 54-57 chars, each unique. |
| Descriptions | 150-196 chars | 150-155 chars, each unique. |
| JSON-LD | Home: org + 4 of 6 offers + 4 of 6 FAQs; Fieldnotes: unlinked CollectionPage; others: none | Every page: `WebSite`, multi-type `ProfessionalService`/`LocalBusiness`/`Organization`, founder `Person`, `BreadcrumbList`, 6-tier `OfferCatalog`. Home: `FAQPage` generated 1:1 from the visible FAQs. Automations: `ItemList` of all workflows plus the Layer C exclusions. About: `AboutPage`. Fieldnotes: `CollectionPage` with `TechArticle` notes. Zero dangling `@id`. |
| Studio headings | Two `<h1>` | One (`#scanName` is now a styled `<p>`). |
| llms.txt | GitHub Pages URLs, missing `/automations/` and `/about/`, linked noindex `/studio/` as public | Canonical URLs, all public pages with Markdown links, demo and private surfaces labeled. |
| llms-full.txt, Markdown twins | Missing | Generated from the visible page content; `Accept: text/markdown` negotiation at the edge. |
| Feeds | Missing | `fieldnotes/rss.xml` (RSS 2.0) and `fieldnotes/feed.json` (JSON Feed 1.1), linked from every public page. |
| Discovery manifest | Missing | `manifest.discovery.json`: public facts only, no endpoints that change data, no personal data. |
| IndexNow | Missing | Key file at the root; `npm run indexnow:ping -- --confirm-production` refuses to run unless the live domain serves the key. |
| Evidence honesty | Fieldnotes index rows labeled "Illustrative Preview" | Labeled `Demo Data`. No `Dataset` markup is emitted for them, because publishing sample numbers as a dataset would present them as measured. |
| Internal links | Fieldnotes nav linked the internal Mission Control console and a missing `#plan` anchor; no links to Automations or About | Nav links Automations and About; checkup links go to `#start`. All public links verified to resolve. |
| Cache busting | Three different `?v=` versions | One version across public pages (`20261209-1`). |
| Answer-ready copy | 6 FAQs | 9 visible FAQs, adding cost, why no voice or text-back bots, and how numbers are labeled. Entity sentence added to About. |
| Verification | None | `npm run verify:discovery` (335 checks) and `npm run verify:all`. |

### Not done on this branch (honest list)

- **CSS and JS weight.** `styles.css` is about 307 KB and `app.js` about 130 KB, both render-path. Splitting or minifying them needs visual regression checks at 390px and 1440px that could not be run here. Recommended next step: run `npx lighthouse` on the Pages preview, then split `styles.css` by page (home, subpages, automations) before minifying.
- **Fieldnotes inline CSS** was left inline on purpose: for a one-page stylesheet, inline CSS avoids a render-blocking request and is better for LCP.
- **Contract wording (decided 2026-12-10).** Public copy now states the 90-day initial Growth term, then month-to-month, matching `MASTER_BRIEF.md` and `llms.txt`: home trust strip and FAQ, About page, and the Outreach Studio offer boundaries. `AGENTS.md` bans "no commitment" wording.
- **CSP enforcement.** Shipped as Report-Only. Switch to enforcing after a week of clean reports.

## 3. Domain cutover checklist (in this order)

1. **Create the Cloudflare Pages project** from `nativesequence/PimentoWorks`: production branch `main`, no build command, output directory `/`. Pages builds a preview for this branch on `*.pages.dev`; the middleware serves it with `noindex` and `Disallow: /`, so it is safe to review there first.
2. **Attach custom domains** `pimentoworks.com` and `www.pimentoworks.com` in the Pages project. Do **not** enable Cloudflare Email Routing: MX stays `smtp.google.com` (Google Workspace). After attaching, confirm MX records are unchanged.
3. **Check the edge worker settings** in `services/studio-edge`: `ALLOWED_ORIGIN` already includes `https://pimentoworks.com`; keep `https://nativesequence.github.io` until GitHub Pages is retired. `STUDIO_PUBLIC_URL` is already `https://pimentoworks.com`. Optional: attach `edge.pimentoworks.com` to the worker (already allowed in the CSP).
4. **Merge this branch into `main`** (owner approval required). Pages deploys production.
5. **Verify production**: `curl -I https://www.pimentoworks.com/` returns 301 to apex; `curl -H 'Accept: text/markdown' https://pimentoworks.com/` returns Markdown; `curl -I https://pimentoworks.com/studio/` shows `X-Robots-Tag: noindex, nofollow`; `https://pimentoworks.com/nope` returns 404.
6. **Search Console**: add a Domain property via the DNS TXT record in Cloudflare, submit `https://pimentoworks.com/sitemap.xml`, and inspect the 4 public URLs.
7. **Bing Webmaster Tools**: import from Search Console, submit the sitemap, then run `npm run indexnow:ping -- --confirm-production`.
8. **Retire GitHub Pages** after 2-4 weeks, once Search Console shows the canonical URLs indexed: disable Pages for the repository, then remove `https://nativesequence.github.io` from `ALLOWED_ORIGIN`. Retire `studio-preview/` and `growth-room-preview/` at the same time, or keep them only if reviewers still use them (they are noindexed either way).

## 4. Local presence (Pimento Works' own listings)

- **Google Business Profile** for Pimento Works as a service-area business (Atlanta plus the counties actually served), primary category "Marketing agency" or "Internet marketing service", the same phone `+1-770-750-5607`, website `https://pimentoworks.com/`, and booking link. Add the GBP URL to `sameAs`.
- **Apple Business Connect** and **Bing Places** (import from GBP), with identical name, phone and website.
- Keep the name, phone and website (NAP) identical everywhere; the site's own NAP guardrail (`#25`) applies to Pimento Works too.

## 5. Entity corroboration and authority checklist

Search engines and AI assistants trust what several independent sources agree on. Each item below, once live, goes into `sameAs` in `site.config.mjs`:

- [ ] Google Business Profile URL
- [ ] LinkedIn company page and Christian Gregory's LinkedIn (founder `sameAs`)
- [ ] One active social profile used for real field proof (Instagram or Facebook)
- [ ] GitHub organization page, if it will represent the company publicly
- [ ] Native Sequence cross-link, if Pimento Works is presented as a Native Sequence studio
- [ ] Georgia and Metro Atlanta chambers of commerce memberships with listing links
- [ ] Trade association partner or vendor listings (ACCA, PHCC, NRCA, Georgia Dental Association vendor programs), only where membership is real
- [ ] B2B directories with verified reviews (Clutch, UpCity), seeded by real clients only
- [ ] Local business podcasts and press with a link to a Fieldnotes study
- [ ] Permissioned client case studies (named client, written consent, Verified numbers only)

Never: bought links, fake reviews, invented client logos, or directory spam.

## 6. Information architecture and topic clusters

Hubs and the intent each one owns (no two pages compete for the same query):

| Hub | Owns the intent |
| --- | --- |
| `/` | What Pimento Works is, what it costs, booking the free checkup |
| `/automations/` | Safe CRM-native and human-approved automations; why no unsupervised bots |
| `/about/` | Who runs it, where it works, trust |
| `/fieldnotes/` | How local search actually works (methods, studies, Local Growth Index) |

Future spokes, each only when it carries unique substance:

- **Trade pages** (`/trades/hvac/`, `/trades/roofing/`, `/trades/dental/`, ...): trade economics (ticket size, close rates, capacity), seasonality, the CRMs that trade uses, compliance (HIPAA `non_phi_strict` for dental and medical), and a methodology-backed teardown. No page without at least one real data point or study.
- **Market pages** (`/georgia/atlanta/`, `/georgia/alpharetta-roswell-marietta/`, `/georgia/athens/`, `/georgia/augusta/`, `/georgia/macon/`, `/georgia/savannah/`, `/georgia/columbus/`): only when there is a real local study or client for that market. A city name swapped into a template is a doorway page; do not ship it.
- Each new page goes into `PUBLIC_ROUTES` in `site.config.mjs`, so it gets head tags, JSON-LD, a Markdown twin and a sitemap entry, and `verify:discovery` checks it.

## 7. Fieldnotes editorial roadmap (12 pieces)

Each piece follows the passive-only evidence rules, labels every number, and publishes cohort benchmarks only at `k >= 10`.

1. Metro Atlanta Map Pack dispersion: what a 5x5 grid shows that a city-center rank check hides (HVAC, 3 suburbs).
2. The mobile tap-to-call leak: how many local sites hide the phone number below the fold, and what it costs.
3. Review velocity vs. star rating: why 4.9 stars with 2 reviews in 90 days loses to 4.6 with 30.
4. Anatomy of an AI answer: which sources ChatGPT, Claude, Gemini, Perplexity and Google AI cite for "plumber near me" in Atlanta.
5. Capacity-capped ROI, worked example: why "more leads" can lose money for a fully booked crew.
6. HIPAA-safe review replies for dental practices: what never to confirm, with approved templates.
7. Cost per booked job teardown (permissioned client, Verified numbers only).
8. NAP drift: how often Apple Maps, Bing and Yelp disagree with Google for Georgia service businesses.
9. Google Q&A as a lead source: unanswered questions on local profiles, and what answering them changes.
10. Missed calls by hour: a read-only answer-rate audit, and the staffing fixes that beat bots.
11. Seasonal demand in Georgia trades: heat waves, freezes, pollen and storm windows, and when to prepare.
12. Local Growth Index, first release: published cohorts at `k >= 10`, with suppressed rows shown.

Each new study adds an `<article id="...">` to the Fieldnotes page; the feeds and JSON-LD pick it up on the next build.

## 8. Monthly monitoring

- Map Pack 5x5 grids for 3-5 commercial queries across Metro Atlanta.
- Search Console: impressions, clicks and average position for the commercial query set; index coverage; crawl stats.
- Core Web Vitals (field data in Search Console; lab data from Lighthouse on `/` at mobile).
- Private-link leak audit: `site:pimentoworks.com/studio`, `site:pimentoworks.com/ops`, `site:pimentoworks.com/growth-room` and `site:pimentoworks.com/pipeline` must all return nothing.
- AI citation share: ask ChatGPT, Claude, Gemini, Perplexity and Google AI the same 10 buyer questions; record whether Pimento Works is cited and whether the facts are right (label results Observed, with date).
- `npm run verify:all` before every release.

## 9. Before/after scorecard

| Check | Before | After |
| --- | --- | --- |
| Public routes with canonical + full OG/Twitter | 0 of 4 | 4 of 4 |
| Titles 50-60 and descriptions 140-160 chars | 0 of 4 | 4 of 4 |
| Pages with linked JSON-LD graph | 0 (home and Fieldnotes had partial, unlinked markup) | 4 |
| Offers in OfferCatalog | 4 of 6 | 6 of 6 |
| FAQs in FAQPage markup | 4 of 6 (text differed from page) | 9 of 9 (generated from page) |
| robots.txt, sitemap.xml, 404, feeds, llms-full, Markdown twins, discovery manifest | 0 of 7 | 7 of 7 |
| Private surfaces protected by header as well as meta tag | 0 of 6 | 6 of 6 (on Cloudflare Pages) |
| Automated discovery and house-rule checks | 0 | 335 checks + 11 edge tests |
| Core Web Vitals work (CSS/JS weight) | Not started | Not started (see section 2) |

### Sprint and Maps Fieldnote measurement

Once a month, run `node tools/discovery/citation-check.mjs` to generate a fresh CSV worksheet. Keep a dated copy in the private measurement folder. Run each query exactly as written in fresh searches from the same market. Mark each trial cited, mentioned only, absent, no AI answer, or unavailable. For citations, paste the exact Pimento Works URL the answer links to. Record the market, model if shown and any pricing or scope errors in notes. Report citation counts per page and the number of completed trials.

For traffic, group the site Worker’s `public_landing` logs by `page` for the reporting period. These are successful direct or cross-site browser navigations to public pages. Save weekly totals within the account’s log retention window. Compare them with Search Console landing-page impressions and clicks.

For checkups, the intake email and D1 inquiry payload include the entry page. Count the initial wizard submission once, excluding completion updates, newsletters and scope requests. Use this aggregate D1 query for the wizard, quick scan and sample report:

```sql
SELECT json_extract(payload, '$.landingPage') AS landing_page,
       COUNT(DISTINCT lower(email)) AS requesting_contacts
FROM inquiries
WHERE kind = 'lead'
  AND source IN ('homepage-wizard-step1', 'homepage-quick-scan', 'homepage-sample-report')
  AND created_at >= ? AND created_at < ?
GROUP BY landing_page;
```

Use UTC date boundaries. A missing entry page means attribution was unavailable. During follow-up, mark which requesting businesses fit the Sprint scope and count those separately. A citation alone cannot identify a visitor or establish that an AI answer caused a sale.
