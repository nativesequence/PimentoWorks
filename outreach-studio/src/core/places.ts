// Google Maps and reviews readings from the Google Places API (New), for the six-area checkup.
// Two paid calls per prospect at most, each budget-checked first and written to the ledger after.
// A missing key, a reached cap or a failed call returns an explicit status with the reason.
// Nothing is estimated or filled in: a reading is either observed on the date shown or not shown.
import type { AiCtx } from './ai.ts';
import type { PlacesReading, Prospect } from './types.ts';
import { budgetBlock, record, WORST_CASE_USD } from './ledger.ts';
import { clip, domainOf } from './util.ts';

const ENDPOINT = 'https://places.googleapis.com/v1/places:searchText';

/** Google list prices per call (USD). Places does not report cost per call, so the ledger records these. */
export const PLACES_PRICE_USD = {
  profile: 0.04, // Text Search, Enterprise + Atmosphere fields (rating, reviews)
  local: 0.032, // Text Search, Pro fields (id and name)
};

const PROFILE_FIELDS = [
  'places.id',
  'places.displayName',
  'places.formattedAddress',
  'places.nationalPhoneNumber',
  'places.internationalPhoneNumber',
  'places.websiteUri',
  'places.googleMapsUri',
  'places.primaryTypeDisplayName',
  'places.businessStatus',
  'places.regularOpeningHours',
  'places.photos',
  'places.rating',
  'places.userRatingCount',
  'places.reviews',
].join(',');

const LOCAL_FIELDS = 'places.id,places.displayName';

interface PlaceJson {
  id?: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  nationalPhoneNumber?: string;
  internationalPhoneNumber?: string;
  websiteUri?: string;
  googleMapsUri?: string;
  primaryTypeDisplayName?: { text?: string };
  businessStatus?: string;
  regularOpeningHours?: { weekdayDescriptions?: string[]; periods?: unknown[] };
  photos?: unknown[];
  rating?: number;
  userRatingCount?: number;
  reviews?: Array<{ rating?: number; publishTime?: string }>;
}

export function normName(s: string): string {
  return s
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/\b(inc|llc|ltd|co|corp|company|the)\b\.?/g, ' ')
    .replace(/[^a-z0-9]/g, '');
}

/** Picks the place that is this business: same website domain first, then the same normalized name. */
export function matchPlace(places: PlaceJson[], p: Pick<Prospect, 'company' | 'domain'>): PlaceJson | null {
  const dom = p.domain?.toLowerCase().replace(/^www\./, '') ?? null;
  if (dom) {
    const byDomain = places.find((x) => {
      const d = x.websiteUri ? domainOf(x.websiteUri) : null;
      return !!d && (d === dom || d.endsWith(`.${dom}`));
    });
    if (byDomain) return byDomain;
  }
  const want = normName(p.company);
  if (want.length < 3) return null;
  return places.find((x) => {
    const got = normName(x.displayName?.text ?? '');
    return got.length >= 3 && (got === want || got.startsWith(want) || want.startsWith(got));
  }) ?? null;
}

async function search(ctx: AiCtx, key: string, textQuery: string, fields: string, max: number): Promise<{ ok: true; places: PlaceJson[] } | { ok: false; reason: string }> {
  const res = await ctx.fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': key, 'x-goog-fieldmask': fields },
    body: JSON.stringify({ textQuery, maxResultCount: max, languageCode: 'en', regionCode: 'US' }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    let detail = '';
    try {
      detail = ((await res.json()) as { error?: { message?: string } }).error?.message ?? '';
    } catch {
      /* ignore */
    }
    return { ok: false, reason: clip(`Google Places returned HTTP ${res.status}${detail ? `: ${detail}` : ''}`, 240) };
  }
  const data = (await res.json()) as { places?: PlaceJson[] };
  return { ok: true, places: Array.isArray(data.places) ? data.places : [] };
}

export function localQuery(p: Pick<Prospect, 'category' | 'city'>): string | null {
  if (!p.category || !p.city) return null;
  return `${p.category} in ${p.city}`;
}

export async function lookupPlaces(ctx: AiCtx, p: Prospect, runSpent: { usd: number }): Promise<PlacesReading> {
  const key = ctx.env.GOOGLE_PLACES_API_KEY;
  if (!key) return { status: 'unavailable', reason: 'no Google Places API key configured' };
  const query = [p.company, p.city].filter(Boolean).join(' ');
  const blocked = budgetBlock(ctx.db, ctx.env, ctx.now(), WORST_CASE_USD.places_profile, runSpent.usd);
  if (blocked) {
    record(ctx.db, ctx.now(), { provider: 'google-places', model: 'places-v1', purpose: 'places:profile', ref: p.id, status: 'capped', costUsd: 0, note: blocked });
    return { status: 'unavailable', reason: blocked, query };
  }
  let found: PlaceJson | null;
  const reading: PlacesReading = { status: 'no_match', query, checkedAt: ctx.now(), costUsd: 0 };
  try {
    const r = await search(ctx, key, query, PROFILE_FIELDS, 5);
    if (!r.ok) {
      record(ctx.db, ctx.now(), { provider: 'google-places', model: 'places-v1', purpose: 'places:profile', ref: p.id, status: 'error', costUsd: 0, note: r.reason });
      return { status: 'error', reason: r.reason, query };
    }
    runSpent.usd += PLACES_PRICE_USD.profile;
    reading.costUsd = PLACES_PRICE_USD.profile;
    record(ctx.db, ctx.now(), { provider: 'google-places', model: 'places-v1', purpose: 'places:profile', ref: p.id, status: 'ok', costUsd: PLACES_PRICE_USD.profile, note: `${r.places.length} result(s)` });
    found = matchPlace(r.places, p);
  } catch (err) {
    const message = clip((err as Error).message, 240);
    record(ctx.db, ctx.now(), { provider: 'google-places', model: 'places-v1', purpose: 'places:profile', ref: p.id, status: 'error', costUsd: 0, note: message });
    return { status: 'error', reason: message, query };
  }
  if (!found?.id) return { ...reading, status: 'no_match', reason: `no Google Business Profile matched "${query}"` };

  const reviews = Array.isArray(found.reviews) ? found.reviews : [];
  const times = reviews.map((x) => Date.parse(x.publishTime ?? '')).filter((t) => Number.isFinite(t));
  Object.assign(reading, {
    status: 'ok',
    reason: undefined,
    placeId: found.id,
    name: found.displayName?.text,
    address: found.formattedAddress,
    phone: found.nationalPhoneNumber ?? found.internationalPhoneNumber,
    website: found.websiteUri,
    mapsUrl: found.googleMapsUri,
    category: found.primaryTypeDisplayName?.text,
    businessStatus: found.businessStatus,
    hoursListed: !!(found.regularOpeningHours?.weekdayDescriptions?.length || found.regularOpeningHours?.periods?.length),
    photoCount: Array.isArray(found.photos) ? found.photos.length : 0,
    rating: typeof found.rating === 'number' ? found.rating : null,
    reviewCount: typeof found.userRatingCount === 'number' ? found.userRatingCount : 0,
    reviewSample: reviews.length,
    newestReviewAt: times.length ? Math.max(...times) : null,
    lowInSample: reviews.filter((x) => typeof x.rating === 'number' && x.rating <= 3).length,
  } satisfies Partial<PlacesReading>);

  const lq = localQuery(p);
  if (!lq) {
    reading.localStatus = 'skipped';
    reading.localReason = 'no category and city on the prospect';
    return reading;
  }
  reading.localQuery = lq;
  const blocked2 = budgetBlock(ctx.db, ctx.env, ctx.now(), WORST_CASE_USD.places_local, runSpent.usd);
  if (blocked2) {
    record(ctx.db, ctx.now(), { provider: 'google-places', model: 'places-v1', purpose: 'places:local', ref: p.id, status: 'capped', costUsd: 0, note: blocked2 });
    reading.localStatus = 'unavailable';
    reading.localReason = blocked2;
    return reading;
  }
  try {
    const r = await search(ctx, key, lq, LOCAL_FIELDS, 20);
    if (!r.ok) {
      record(ctx.db, ctx.now(), { provider: 'google-places', model: 'places-v1', purpose: 'places:local', ref: p.id, status: 'error', costUsd: 0, note: r.reason });
      reading.localStatus = 'error';
      reading.localReason = r.reason;
      return reading;
    }
    runSpent.usd += PLACES_PRICE_USD.local;
    reading.costUsd = (reading.costUsd ?? 0) + PLACES_PRICE_USD.local;
    record(ctx.db, ctx.now(), { provider: 'google-places', model: 'places-v1', purpose: 'places:local', ref: p.id, status: 'ok', costUsd: PLACES_PRICE_USD.local, note: `${r.places.length} result(s)` });
    const idx = r.places.findIndex((x) => x.id === found.id);
    reading.localStatus = 'ok';
    reading.localResults = r.places.length;
    reading.localRank = idx >= 0 ? idx + 1 : null;
  } catch (err) {
    const message = clip((err as Error).message, 240);
    record(ctx.db, ctx.now(), { provider: 'google-places', model: 'places-v1', purpose: 'places:local', ref: p.id, status: 'error', costUsd: 0, note: message });
    reading.localStatus = 'error';
    reading.localReason = message;
  }
  return reading;
}
