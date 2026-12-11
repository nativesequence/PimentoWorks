import type { AppEnv, Brand, Offer, Settings } from './types.ts';
import { getMeta, setMeta, type Db } from './db.ts';
import { DEFAULT_CLAUDE_MODEL, isClaudeFable } from './claude-models.ts';

export const DEFAULT_MODELS = {
  anthropic: DEFAULT_CLAUDE_MODEL,
  openai: 'gpt-5.1',
  perplexity: 'sonar-pro',
  gemini: 'gemini-2.5-flash',
};

export function defaultBrands(env: AppEnv): Brand[] {
  return [
    {
      id: 'pimento-works',
      name: 'Pimento Works',
      idPrefix: 'PW',
      senderName: env.SENDER_NAME || 'Christian Gregory',
      senderEmail: '',
      signature: 'Founder, Pimento Works\n(770) 750-5607 | pimentoworks.com',
      address: '8735 Dunwoody Place, Ste R Atlanta, GA 30350 USA',
      website: 'https://pimentoworks.com',
      bookingUrl: 'https://calendar.app.google/8i3FsRTyvRMFNKi76',
      palette: {
        paper: '#f2e8d2',
        ink: '#221f1a',
        accent: '#a33226',
        accent2: '#3d5635',
        accent3: '#cfa14b',
        night: '#1c2219',
        nightInk: '#f2e8d2',
      },
      voice:
        'Warm, plain-spoken, local. Talk like a neighbor who knows the trade. One concrete thing we saw, one thing they can fix this week. Talk about booked jobs and calls, not traffic or impressions; the one number that matters is what each booked job cost. No jargon, no hype, no em dashes or en dashes. Never promise map or AI rankings. Never describe AI call answering, missed-call text-back, automated quote follow-up texts, reactivation blasts or any other bot that talks to their customers. If price comes up, ad spend is always separate and paid straight to the ad platforms with zero markup.',
    },
  ];
}

/** Retired brand ids. Saved settings that still carry them are cleaned on load. */
const RETIRED_BRANDS = new Set(['native-sequence']);

// Every outreach offer is a door into the same place: the free checkup (six places customers judge a
// business, delivered within 2 business days). The room shows only what this Studio can observe from
// outside (website basics and AI search answers); the boundaries say so plainly. Copy follows
// pimentoworks.com. No prices in cold outreach: the site's pricing page carries those.
const CHECKUP_NEXT =
  'The full free checkup also covers Google Maps and the Business Profile, reviews, listings across the web, and social and ad presence. Free, delivered within 2 business days, no call required.';

export const DEFAULT_OFFERS: Offer[] = [
  {
    id: 'checkup',
    brand: 'pimento-works',
    name: 'Free Checkup',
    short: 'Six places customers judge you',
    promise:
      'What a nearby customer sees before they call, in six places: Google Maps, the website, reviews, listings, AI search and social. One clean report with what is working, what is broken and the quick wins, and an easy reply for the full checkup.',
    roomTitle: 'Your checkup report',
    deliverables: ['Six-area checkup: Maps, website, reviews, listings, AI search, social', "What's working and what's broken, with sources", 'Quick wins in order', 'Report download (.md)'],
    boundaries:
      'No one can guarantee map or AI rankings. Everything here comes from public pages, Google Maps (via the Google Places API) and live AI answers on the date shown, and the fixes only touch things the business owns. This is the quick version: the full free checkup adds Maps positions across the service area, every major listing, review replies, and social and ad activity. Free, delivered within 2 business days, no call required.',
    checkupReport: true,
    probeFocus: 'whether AI assistants recommend the business for its trade in its city, and whether facts like services, service area, phone and hours are right',
  },
  {
    id: 'ai-answers',
    brand: 'pimento-works',
    name: 'Named When People Ask AI',
    short: 'AI search (GEO)',
    promise:
      'Whether ChatGPT, Claude, Gemini and Perplexity name the business when someone nearby asks who to call, whether what they say is right, and the schema patch that makes it easier to describe accurately.',
    roomTitle: 'Your AI search check',
    deliverables: ['Answer engine readout with sources', 'AI crawler access check', 'LocalBusiness and Service JSON-LD patch', 'Take-home fix list'],
    boundaries: `No one can guarantee placement or mentions inside AI answers. This check covers the levers the business controls: crawler access, clear business facts, structured data and the listings assistants cite. ${CHECKUP_NEXT}`,
    probeFocus: 'which local providers AI assistants recommend for the trade in the city, whether this business is named, and which sources they cite',
  },
  {
    id: 'lead-leaks',
    brand: 'pimento-works',
    name: 'A Site That Answers First',
    short: 'Speed, tap-to-call, conversion',
    promise:
      'What a customer on a phone runs into before they open a rival tab: how fast the site answers, whether calling is one tap, and the basics Google and AI assistants read, with the leaks worth closing first.',
    roomTitle: 'Your website leak check',
    deliverables: ['Mobile response and tap-to-call read', 'Crawl, sitemap and schema basics', 'AI search answers with sources', 'Take-home fix list'],
    boundaries: `This is a passive, read-only look at public pages. Nothing was submitted, booked or called. GA4 call and form tracking needs access the business grants, and is part of the Foundation Sprint. ${CHECKUP_NEXT}`,
    probeFocus: 'whether AI assistants have the right phone number, hours, services and service area for the business, and where those facts come from',
  },
  {
    id: 'one-partner',
    brand: 'pimento-works',
    name: 'One Bill Instead of Four Vendors',
    short: 'Foundation Sprint, then Growth',
    promise:
      'Where the website, ads, SEO and review vendors leave gaps that customers slip through, as seen from outside, and what one accountable partner would fix first. One system, one number: what each booked job cost.',
    roomTitle: 'Your growth checkup',
    deliverables: ['Outside-in read of site, schema and AI answers', 'Where public facts disagree', 'First 30 days, in order', 'Take-home fix list'],
    boundaries: `This is an outside-in read from public signals only, not a review of any vendor's work. You own every account from day one, ad spend is paid straight to Google and Meta with zero markup, and Growth starts with a 90-day term, then goes month-to-month. ${CHECKUP_NEXT}`,
    probeFocus: 'how consistently assistants and the site describe the business, its services and service area, and where the facts disagree',
  },
  {
    id: 'safe-workflows',
    brand: 'pimento-works',
    name: 'No Lead Left Sitting',
    short: 'Safe workflows, zero spam bots',
    promise:
      'Where leads can slip after the first click (no tap-to-call, slow pages, facts that send calls elsewhere) and which safe workflows close those gaps inside the CRM the business already pays for, with a human approving anything customer-facing.',
    roomTitle: 'Your lead follow-up check',
    deliverables: ['Website basics: speed, tap-to-call, crawl access', 'AI search answers with sources', 'Where leads can slip', 'Take-home fix list'],
    boundaries: `This is a passive read of public pages; nothing in any CRM, phone line or inbox was touched. Pimento Works workflows are monitoring guardrails or run inside the client's own CRM with 1-click human approval. No AI receptionists, no missed-call text bots, no automated texts or blasts to customers. ${CHECKUP_NEXT}`,
    probeFocus: 'whether AI assistants give the right phone number, hours and booking path for the business, and whether customers are sent anywhere else',
  },
  {
    id: 'six-minute',
    brand: 'pimento-works',
    name: 'The 6-Minute Self-Checkup',
    short: 'Evergreen, no research',
    promise:
      'One message for every local business: the six checks we run first, in a form an owner can do from a phone in six minutes, and an easy reply to have us run the real checkup for free.',
    roomTitle: 'Your 6-minute self-checkup',
    deliverables: ['Six checks you can run from a phone', 'What good looks like for each', 'Checklist to keep (.md)'],
    boundaries: `This checklist is the same for every business. Nothing in it was observed about you: we have not looked at your site, listings, reviews or AI answers. No one can guarantee map or AI rankings. ${CHECKUP_NEXT}`,
    probeFocus: 'none: evergreen offer, no research',
    evergreen: true,
  },
];

export function defaultSettings(env: AppEnv): Settings {
  const claudeModel = env.ANTHROPIC_MODEL || DEFAULT_MODELS.anthropic;
  return {
    brands: defaultBrands(env),
    offers: DEFAULT_OFFERS,
    roomTtlHours: 72,
    retainDays: 30,
    touch2BusinessDays: 2,
    touch3Enabled: false,
    touch3BusinessDays: 4,
    sendWindowStart: '08:40',
    sendWindowEnd: '11:15',
    dailySendCap: Number(env.DAILY_SEND_CAP ?? 25) || 25,
    minGapMinutes: 4,
    primaryEngine: 'claude',
    thinkingEffort: 'auto',
    draftingEfforts: { claude: 'auto', muse: 'auto' },
    probeEfforts: { openai: 'auto', perplexity: 'auto', gemini: 'auto' },
    enginesEnabled: { claude: true, muse: false, chatgpt: true, perplexity: true, gemini: true },
    models: {
      anthropic: isClaudeFable(claudeModel) ? DEFAULT_CLAUDE_MODEL : claudeModel,
      openai: env.OPENAI_MODEL || DEFAULT_MODELS.openai,
      perplexity: env.PERPLEXITY_MODEL || DEFAULT_MODELS.perplexity,
      gemini: env.GEMINI_MODEL || DEFAULT_MODELS.gemini,
    },
    quietDays: [],
  };
}

export function loadSettings(db: Db, env: AppEnv): Settings {
  const base = defaultSettings(env);
  const saved = getMeta<Partial<Settings>>(db, 'settings');
  if (!saved) return base;
  const brands = (saved.brands ?? []).filter((b) => !RETIRED_BRANDS.has(b.id));
  const brandIds = new Set((brands.length ? brands : base.brands).map((b) => b.id));
  const offers = (saved.offers ?? []).filter((o) => brandIds.has(o.brand));
  const models = { ...base.models, ...(saved.models ?? {}) };
  if (typeof models.anthropic !== 'string' || isClaudeFable(models.anthropic)) models.anthropic = DEFAULT_CLAUDE_MODEL;
  const primary = saved.primaryEngine ?? base.primaryEngine;
  const draftingEfforts = { ...base.draftingEfforts, [primary]: saved.thinkingEffort ?? 'auto', ...saved.draftingEfforts };
  const enginesEnabled = { ...base.enginesEnabled, ...saved.enginesEnabled };
  // Older settings used the Claude checkbox for whichever drafting provider was selected.
  if (saved.enginesEnabled?.muse === undefined && primary === 'muse') {
    enginesEnabled.muse = enginesEnabled.claude;
    enginesEnabled.claude = false;
  }
  return {
    ...base,
    ...saved,
    draftingEfforts,
    thinkingEffort: draftingEfforts[primary],
    probeEfforts: { ...base.probeEfforts, ...saved.probeEfforts },
    enginesEnabled,
    models,
    brands: brands.length ? brands : base.brands,
    offers: offers.length ? offers : base.offers,
  };
}

export function saveSettings(db: Db, settings: Settings): void {
  setMeta(db, 'settings', settings);
}

export function brandOf(settings: Settings, id: string | null | undefined): Brand {
  return settings.brands.find((b) => b.id === id) ?? settings.brands[0];
}

export function offerOf(settings: Settings, id: string | null | undefined, brand?: string): Offer {
  return (
    settings.offers.find((o) => o.id === id) ??
    settings.offers.find((o) => o.brand === brand) ??
    settings.offers[0]
  );
}

export function senderFor(brand: Brand, env: AppEnv): { name: string; email: string } {
  return { name: brand.senderName || env.SENDER_NAME, email: brand.senderEmail || env.SENDER_EMAIL };
}

export function num(v: string | undefined, fallback: number): number {
  const n = Number(v);
  return Number.isFinite(n) && v !== undefined && v !== '' ? n : fallback;
}
