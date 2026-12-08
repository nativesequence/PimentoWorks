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
      id: 'native-sequence',
      name: 'Native Sequence',
      idPrefix: 'NS',
      senderName: env.SENDER_NAME || 'Christian Gregory',
      senderEmail: '',
      signature: 'Christian Gregory\nNative Sequence, Atlanta GA',
      address: 'Native Sequence, Atlanta, GA',
      website: 'https://nativesequence.com',
      bookingUrl: '',
      palette: {
        paper: '#f3eee4',
        ink: '#16150f',
        accent: '#6b5cf6',
        accent2: '#17a8bb',
        accent3: '#e8a33d',
        night: '#0e1013',
        nightInk: '#ebe5d8',
      },
      voice:
        'Calm, exact, senior. Short sentences. Lead with one specific observation about their company, never flattery. No hype words (revolutionary, game-changing, unlock, leverage, synergy). No em dashes or en dashes. Never promise rankings or mentions in AI answers.',
    },
    {
      id: 'pimento-works',
      name: 'Pimento Works',
      idPrefix: 'PW',
      senderName: env.SENDER_NAME || 'Christian Gregory',
      senderEmail: '',
      signature: 'Christian Gregory\nPimento Works, Georgia',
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
        'Warm, plain-spoken, local. Talk like a neighbor who knows the trade. One concrete thing we saw, one thing they can fix this week. No jargon, no hype, no em dashes or en dashes. Never promise map rankings, never describe automated texting, call answering or reactivation bots.',
    },
  ];
}

export const DEFAULT_OFFERS: Offer[] = [
  {
    id: 'ai-search',
    brand: 'native-sequence',
    name: 'AI Search Readout',
    short: 'GEO / AEO / modern SEO',
    promise: 'How ChatGPT, Perplexity, Gemini and Claude describe the company today, and the structured-data patch that makes the company easier to describe accurately.',
    roomTitle: 'AI Search Readout',
    deliverables: ['4-engine readout with sources', 'AI crawler access audit', 'Schema.org @graph JSON-LD patch', 'Markdown brief'],
    boundaries:
      'No one can guarantee placement or mentions inside AI answers. This readout covers the engineering levers a team controls: crawl access, entity clarity, structured data and citable third-party sources.',
    probeFocus: 'how AI assistants identify, describe and cite the company, and whether answers are accurate',
  },
  {
    id: 'one-room',
    brand: 'native-sequence',
    name: 'One Room, Not Four Vendors',
    short: 'Brand + web + growth',
    promise: 'Where brand, flagship site and discovery are pulling in different directions, and the smallest set of moves that puts them back in one room.',
    roomTitle: 'Structural Brand Brief',
    deliverables: ['Positioning consistency check', 'Flagship site craft notes', 'Discovery alignment fixes', 'Markdown brief'],
    boundaries: 'This is an outside-in read from public signals only. It does not replace a working session with the team that owns the brand.',
    probeFocus: 'how consistently the company is positioned across its own site and how assistants summarize it',
  },
  {
    id: 'applied-ai',
    brand: 'native-sequence',
    name: 'Applied AI & Sequence Labs',
    short: 'Prototypes + governed agents',
    promise: 'One workflow where a governed AI agent or an MCP knowledge surface would remove real work, with a feasibility read and a prototype outline.',
    roomTitle: 'Applied AI Feasibility Brief',
    deliverables: ['Candidate workflow and feasibility read', 'MCP knowledge surface sketch', 'Guardrails and human approval points', 'Markdown brief'],
    boundaries: 'Feasibility notes are based on public information. Nothing here touches company systems; every agent design keeps a human approval step.',
    probeFocus: 'what the company does, its products, and where public information shows repeatable knowledge work',
  },
  {
    id: 'market-checkup',
    brand: 'pimento-works',
    name: 'Private Market Checkup',
    short: 'Local maps + AI answers + site basics',
    promise: 'What a nearby customer sees when they search for the trade, what AI assistants say about the business, and the three fixes worth doing first.',
    roomTitle: 'Private Market Checkup',
    deliverables: ['AI answer readout with sources', 'Site basics and crawl access', 'LocalBusiness JSON-LD patch', 'Take-home fix list'],
    boundaries:
      'No one can guarantee map or AI rankings. Everything here is from public pages and live AI answers on the date shown. Fixes only touch things the business controls.',
    probeFocus: 'whether AI assistants recommend the business for its trade in its city, and whether facts like services, area and hours are right',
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
  return {
    ...base,
    ...saved,
    enginesEnabled: { ...base.enginesEnabled, ...(saved.enginesEnabled ?? {}) },
    models: { ...base.models, ...(saved.models ?? {}) },
    brands: saved.brands?.length ? saved.brands : base.brands,
    offers: saved.offers?.length ? saved.offers : base.offers,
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
