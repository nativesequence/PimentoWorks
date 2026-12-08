import type { AppEnv, Brand, Offer, Settings } from './types.ts';
import { getMeta, setMeta, type Db } from './db.ts';

export const DEFAULT_MODELS = {
  anthropic: 'claude-opus-5-5',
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
      signature: 'Christian Gregory\nPimento Works, Atlanta GA',
      address: 'Pimento Works, Atlanta, GA',
      website: 'https://pimentoworks.com',
      bookingUrl: '',
      palette: {
        paper: '#f2e8d2',
        ink: '#221f1a',
        accent: '#a33226',
        accent2: '#3d5635',
        accent3: '#cfa14b',
        night: '#141713',
        nightInk: '#f2e8d2',
      },
      voice:
        'Warm, plain-spoken, local. Talk like a neighbor who knows the trade. One concrete thing we saw, one thing they can fix this week. No jargon, no hype, no em dashes or en dashes. Never promise map or AI rankings. Never describe AI call answering, missed-call text-back, automated quote follow-up texts, reactivation blasts or any other bot that talks to their customers. If price comes up, ad spend is always separate and paid straight to the ad platforms with zero markup.',
    },
  ];
}

/** Retired brand ids. Saved settings that still carry them are cleaned on load. */
const RETIRED_BRANDS = new Set(['native-sequence']);

// Every outreach offer is a door into the same place: the Free Checkup Studio (6 pillars, reviewed live
// with the founder, no obligation). The room shows only what this Studio can observe from outside
// (Pillar 2 site basics and Pillar 5 AI answers); the boundaries say so plainly.
const CHECKUP_NEXT =
  'The full Free Checkup Studio covers all six pillars, including the Google Maps grid, reviews and listings, and is reviewed live with the founder. Free, no obligation.';

export const DEFAULT_OFFERS: Offer[] = [
  {
    id: 'checkup',
    brand: 'pimento-works',
    name: 'Free Checkup Studio',
    short: '6-pillar local growth checkup',
    promise:
      'What a nearby customer sees when they look for the trade: whether AI assistants recommend the business, whether the site answers on a phone, and the three fixes worth doing first.',
    roomTitle: 'Private Checkup',
    deliverables: ['AI answer readout with sources', 'Site basics: speed, tap-to-call, crawl access', 'LocalBusiness JSON-LD patch', 'Take-home fix list'],
    boundaries: `No one can guarantee map or AI rankings. Everything here comes from public pages and live AI answers on the date shown, and the fixes only touch things the business owns. ${CHECKUP_NEXT}`,
    probeFocus: 'whether AI assistants recommend the business for its trade in its city, and whether facts like services, service area, phone and hours are right',
  },
  {
    id: 'ai-answers',
    brand: 'pimento-works',
    name: 'AI Answer Check',
    short: 'Pillar 5: AI search visibility',
    promise:
      'Whether ChatGPT, Perplexity, Gemini and Claude name the business when a nearby customer asks for the trade, whether what they say is right, and the schema patch that makes it easier to describe accurately.',
    roomTitle: 'Private AI Answer Check',
    deliverables: ['4-assistant answer readout with sources', 'AI crawler access check', 'LocalBusiness and Service JSON-LD patch', 'Take-home fix list'],
    boundaries: `No one can guarantee placement or mentions inside AI answers. This check covers the levers the business controls: crawler access, clear business facts, structured data and the listings assistants cite. ${CHECKUP_NEXT}`,
    probeFocus: 'which local providers AI assistants recommend for the trade in the city, whether this business is named, and which sources they cite',
  },
  {
    id: 'lead-leaks',
    brand: 'pimento-works',
    name: 'Website Lead Leak Check',
    short: 'Pillar 2: conversion UX, speed, tracking',
    promise:
      'What a customer on a phone runs into on the site: how fast it answers, whether calling is one tap, what the first screen says, and the basics Google and AI assistants read, with the leaks worth closing first.',
    roomTitle: 'Private Lead Leak Check',
    deliverables: ['Mobile response and tap-to-call read', 'Crawl, sitemap and schema basics', 'AI answer readout with sources', 'Take-home fix list'],
    boundaries: `This is a passive outside-in read of public pages. Nothing was submitted, booked or called. Conversion tracking, call attribution and form checks need access the business grants, and are part of the full checkup. ${CHECKUP_NEXT}`,
    probeFocus: 'whether AI assistants have the right phone number, hours, services and service area for the business, and where those facts come from',
  },
  {
    id: 'one-partner',
    brand: 'pimento-works',
    name: 'One Partner, Not Five Vendors',
    short: 'Foundation Sprint, then Growth',
    promise:
      'Where the SEO shop, ads agency, web host and review tool leave gaps between them, as seen from outside, and what one accountable partner would fix first in a 30-day Foundation Sprint.',
    roomTitle: 'Private Growth Checkup',
    deliverables: ['Outside-in read of site, schema and AI answers', 'Where public facts disagree', 'First 30 days, in order', 'Take-home fix list'],
    boundaries: `This is an outside-in read from public signals only, not a review of any vendor's work. Clients own their domain, site, Business Profile, analytics and ad accounts from day one, and ad spend is paid straight to the platforms with zero markup. ${CHECKUP_NEXT}`,
    probeFocus: 'how consistently assistants and the site describe the business, its services and service area, and where the facts disagree',
  },
];

export function defaultSettings(env: AppEnv): Settings {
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
    enginesEnabled: { claude: true, chatgpt: true, perplexity: true, gemini: true },
    models: {
      anthropic: env.ANTHROPIC_MODEL || DEFAULT_MODELS.anthropic,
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
  return {
    ...base,
    ...saved,
    enginesEnabled: { ...base.enginesEnabled, ...(saved.enginesEnabled ?? {}) },
    models: { ...base.models, ...(saved.models ?? {}) },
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
