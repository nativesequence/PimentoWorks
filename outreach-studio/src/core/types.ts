// Shared types for Outreach Studio. Runs in Cloudflare Workers and in Node tests.

export interface AppEnv {
  STUDIO_BASE_URL: string; // e.g. https://studio.example.com
  ROOM_BASE_URL: string; // e.g. https://for.example.com (rooms live at /<slug>)
  SENDER_EMAIL: string;
  SENDER_NAME: string;
  TIMEZONE: string; // operator business timezone, e.g. America/New_York
  SIGNING_KEY?: string; // HMAC + AES-GCM key material (secret)
  STUDIO_TOKEN?: string; // bearer token for API/MCP and token login (secret)
  ANTHROPIC_API_KEY?: string;
  META_API_KEY?: string;
  ANTHROPIC_MODEL?: string;
  OPENAI_API_KEY?: string;
  OPENAI_MODEL?: string;
  PERPLEXITY_API_KEY?: string;
  PERPLEXITY_MODEL?: string;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  GOOGLE_PLACES_API_KEY?: string; // Google Maps Platform key with Places API (New) enabled
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  AI_DAILY_BUDGET_USD?: string;
  AI_MONTHLY_BUDGET_USD?: string;
  RESEARCH_RUN_BUDGET_USD?: string;
  DAILY_SEND_CAP?: string;
  SCANNER_USER_AGENT?: string;
}

export type EvidenceLabel = 'observed' | 'modeled' | 'operator' | 'template' | 'unavailable';

export type ProspectStatus = 'new' | 'researching' | 'ready' | 'published' | 'skipped' | 'dnc';

export interface Prospect {
  id: string;
  createdAt: number;
  updatedAt: number;
  batch: string | null;
  source: string | null;
  company: string;
  url: string | null;
  domain: string | null;
  category: string | null;
  city: string | null;
  firstName: string | null;
  lastName: string | null;
  title: string | null;
  email: string | null;
  linkedin: string | null;
  timezone: string | null;
  brand: string;
  offer: string;
  hook: string | null;
  notes: string | null;
  fitScore: number | null;
  fitReasons: string[];
  status: ProspectStatus;
  specimenId: string | null;
}

export interface SiteScan {
  status: 'ok' | 'error' | 'blocked';
  scannedAt: number;
  requestedUrl: string;
  finalUrl?: string;
  httpStatus?: number;
  responseMs?: number;
  https?: boolean;
  title?: string;
  description?: string;
  canonical?: string;
  lang?: string;
  h1?: string;
  ogTitle?: string;
  ogImage?: string;
  wordCount?: number;
  jsonLdTypes: string[];
  jsonLdBlocks: number;
  jsonLdErrors: number;
  organizationName?: string;
  sameAs: string[];
  socialLinks: string[];
  phoneLinks: number;
  /** Phone numbers the site publishes (tel: links and JSON-LD telephone), digits only, last 10. */
  phones?: string[];
  /** Has a mobile viewport meta tag. */
  viewport?: boolean;
  emailLinks: number;
  robots: { found: boolean; aiBots: Array<{ bot: string; owner: string; purpose: string; access: 'allowed' | 'blocked' | 'partial' | 'unspecified' }> };
  llmsTxt: boolean;
  sitemap: boolean;
  server?: string;
  error?: string;
}

export type EngineId = 'muse' | 'claude' | 'chatgpt' | 'perplexity' | 'gemini';

export interface EngineReading {
  engine: EngineId;
  label: string;
  status: 'ok' | 'unavailable' | 'error' | 'skipped';
  reason?: string;
  model?: string;
  query?: string;
  probedAt?: number;
  answerExcerpt?: string;
  mentioned?: boolean; // named in the unbranded category answer (only when a category probe ran)
  categoryQuery?: string;
  categoryExcerpt?: string;
  citesDomain?: boolean; // the branded answer cites the company's own domain
  citations: Array<{ url: string; title?: string }>;
  costUsd?: number;
  summary?: string; // short framing line (synthesized from the observed answer)
  operatorNote?: string; // edits by the operator are labeled separately
}

/** One Google Places (New) lookup: the Business Profile, its reviews summary and one local search position. */
export interface PlacesReading {
  status: 'ok' | 'no_match' | 'unavailable' | 'error';
  reason?: string;
  checkedAt?: number;
  query?: string;
  placeId?: string;
  name?: string;
  address?: string;
  phone?: string;
  website?: string;
  mapsUrl?: string;
  category?: string;
  businessStatus?: string;
  hoursListed?: boolean;
  photoCount?: number; // Places returns at most 10 photo references
  rating?: number | null;
  reviewCount?: number;
  reviewSample?: number; // reviews returned with the profile (at most 5, by relevance)
  newestReviewAt?: number | null; // newest review in that sample
  lowInSample?: number; // 1 to 3 star reviews in that sample
  localQuery?: string;
  localRank?: number | null; // 1-based position in the local text search, null when not in the results
  localResults?: number;
  localStatus?: 'ok' | 'skipped' | 'unavailable' | 'error';
  localReason?: string;
  costUsd?: number;
}

export type CheckupAreaId = 'maps' | 'website' | 'reviews' | 'listings' | 'ai' | 'social';
export type CheckupStatus = 'good' | 'mixed' | 'gap' | 'not_checked';

export interface CheckupArea {
  id: CheckupAreaId;
  label: string;
  status: CheckupStatus;
  line: string; // one-sentence finding, observed facts only
  facts: Array<{ label: string; value: string; ok: boolean | null }>;
  source: string;
  method: string;
  checkedAt: number | null;
  limitation: string;
}

/** The six-area checkup: built deterministically from observed readings, never from model guesses. */
export interface CheckupReport {
  areas: CheckupArea[];
  working: string[];
  broken: string[];
}

export interface Fix {
  title: string;
  why: string;
  steps: string[];
  effort: 'S' | 'M' | 'L';
}

export interface SpecimenContent {
  headline: string; // observed signal callout
  signalLabel: EvidenceLabel;
  summary: string;
  engines: EngineReading[];
  scan: SiteScan | null;
  primaryFix: Fix;
  nextFixes: Fix[];
  jsonLd: string; // pretty JSON string of the @graph patch
  boundaries: string;
  sources: Array<{ url: string; title?: string }>;
  generatedBy: 'claude' | 'muse' | 'template';
  generatedAt: number;
  /** Six-area checkup report (offers with checkupReport). Quick wins are primaryFix and nextFixes. */
  checkup?: CheckupReport;
  /** Evergreen rooms carry the same self-checkup for everyone; nothing in them was observed about the prospect. */
  mode?: 'evergreen';
}

export interface EmailCopy {
  t1Subject: string;
  t1SubjectVariants: string[];
  t1Greeting: string;
  t1Opening: string;
  t1CardTitle: string;
  t1CardBody: string;
  t1Context: string;
  t1ReplyLead: string;
  /** Labels for the 01 / 02 / 03 reply menu. Unset means the research-offer defaults. */
  menu?: [string, string, string];
  /** Read-only checkup preview rows shown in the first email. Derived from content.checkup on publish. */
  snapshot?: Array<{ label: string; status: CheckupStatus; line: string }>;
  t2Subject: string;
  t2Headline: string;
  t2Opening: string;
  t2Closing: string;
  t3Subject: string;
  t3Body: string;
}

export type SpecimenState = 'live' | 'archived';
export type Outcome = 'active' | 'files_sent' | 'call_booked' | 'proposal' | 'won' | 'closed' | 'dnc';
export type ReplyCommand = '01' | '02' | '03' | null;
export type ReplyIntent = 'interested' | 'question' | 'not_now' | 'referral' | 'unsubscribe' | 'negative' | 'other';

export interface Specimen {
  id: string; // PW-042
  num: number;
  slug: string;
  prospectId: string | null;
  brand: string;
  offer: string;
  company: string;
  url: string | null;
  domain: string | null;
  firstName: string | null;
  email: string | null;
  timezone: string | null;
  content: SpecimenContent;
  copy: EmailCopy;
  state: SpecimenState;
  publishedAt: number;
  expiresAt: number;
  archivedAt: number | null;
  retainUntil: number;
  outcome: Outcome;
  notes: string;
  snoozedUntil: number | null;
  done: boolean;
  touch1SentAt: number | null;
  touch2SentAt: number | null;
  touch3SentAt: number | null;
  subjectVariant: number;
  gmailThreadId: string | null;
  lastMessageId: string | null;
  repliedAt: number | null;
  replyCommand: ReplyCommand;
  replyIntent: ReplyIntent | null;
  replySnippet: string | null;
  replyDraft: string | null;
  oooUntil: number | null;
  bouncedAt: number | null;
  unsubscribedAt: number | null;
  views: number;
  humanReads: number;
  suspectHits: number;
  downloadsMd: number;
  downloadsJson: number;
  copies: number;
  lateHits: number;
  maxScroll: number;
  dwellMs: number;
  firstViewAt: number | null;
  lastViewAt: number | null;
  lastHumanAt: number | null;
  updatedAt: number;
}

export interface Touch {
  id: string;
  specimenId: string;
  step: 1 | 2 | 3;
  status: 'scheduled' | 'sending' | 'sent' | 'failed' | 'canceled' | 'drafted';
  subject: string;
  toEmail: string;
  scheduledFor: number | null;
  sentAt: number | null;
  gmailMessageId: string | null;
  gmailThreadId: string | null;
  rfcMessageId: string | null;
  error: string | null;
  createdAt: number;
  approvedBy: string | null;
}

export interface QueueItem {
  specimenId: string;
  company: string;
  firstName: string | null;
  email: string | null;
  brand: string;
  priority: number;
  step: string;
  label: string;
  detail: string;
  dueAt: number;
  bucket: 'overdue' | 'due_now' | 'today' | 'upcoming';
  actions: string[];
}

export interface Brand {
  id: string;
  name: string;
  idPrefix: string;
  senderName: string;
  senderEmail: string;
  signature: string;
  address: string; // postal address for CAN-SPAM footer
  website: string;
  bookingUrl: string;
  palette: { paper: string; ink: string; accent: string; accent2: string; accent3: string; night: string; nightInk: string };
  voice: string; // short style guide for AI drafting
}

export interface Offer {
  id: string;
  brand: string;
  name: string;
  short: string;
  promise: string;
  roomTitle: string;
  deliverables: string[];
  boundaries: string;
  probeFocus: string;
  /** Same message for everyone: no research, no paid calls, nothing claimed about the prospect. */
  evergreen?: boolean;
  /** Research adds Google Maps and reviews lookups and the room leads with the six-area checkup report. */
  checkupReport?: boolean;
}

export interface Settings {
  brands: Brand[];
  offers: Offer[];
  roomTtlHours: number;
  retainDays: number;
  touch2BusinessDays: number;
  touch3Enabled: boolean;
  touch3BusinessDays: number;
  sendWindowStart: string; // HH:MM in recipient tz
  sendWindowEnd: string;
  dailySendCap: number;
  minGapMinutes: number;
  primaryEngine: 'claude' | 'muse';
  thinkingEffort: 'auto' | 'low' | 'medium' | 'high' | 'xhigh' | 'max' | 'minimal';
  probeEfforts: Record<'openai' | 'perplexity' | 'gemini', Settings['thinkingEffort']>;
  draftingEfforts: Record<'claude' | 'muse', Settings['thinkingEffort']>;
  enginesEnabled: Record<EngineId, boolean>;
  models: { openai: string; perplexity: string; gemini: string; anthropic: string };
  quietDays: string[]; // extra YYYY-MM-DD dates to skip
}

export interface LiveEvent {
  type: string;
  at: number;
  specimenId?: string;
  company?: string;
  message: string;
  data?: Record<string, unknown>;
}
