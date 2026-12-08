import type { EvidenceRecord } from '../../../../packages/schemas/src/index.ts';
import { CostTracker } from '../cost-tracker.ts';

const ESTIMATED_PLACES_CALL_USD = 0.032; // Google Places API (New) Text Search (Enterprise/Atmosphere)

export interface ReputationAdapterOptions {
  businessName: string;
  city: string;
  googlePlacesApiKey?: string;
  costTracker: CostTracker;
  fetchImpl?: typeof fetch;
}

export interface ReputationAdapterResult {
  status: 'observed' | 'unavailable';
  score: number | null;
  summary: string;
  unavailableReason?: string;
  napChecks: Array<{ dir: string; note: string; ok: boolean }>;
  evidence: EvidenceRecord;
}

export async function collectReputationPillar(
  opts: ReputationAdapterOptions
): Promise<ReputationAdapterResult> {
  const now = new Date().toISOString();
  const fetchImpl = opts.fetchImpl ?? fetch;

  if (!opts.googlePlacesApiKey) {
    const reason = 'GOOGLE_PLACES_API_KEY not configured (zero synthetic fallback).';
    opts.costTracker.record({
      adapter: 'reputation-places',
      provider: 'google-places-api',
      calls: 0,
      costUsd: 0,
      status: 'unavailable',
      note: reason
    });
    return {
      status: 'unavailable',
      score: null,
      summary: 'Reputation snapshot unavailable (Google Places API key not configured)',
      unavailableReason: reason,
      napChecks: [],
      evidence: {
        id: 'ev-reviews-1',
        pillar: 'reviews',
        title: 'Reputation, Reviews & GBP Identity',
        status: 'unavailable',
        source: 'Google Places API (New)',
        collectedAt: now,
        collectionMethod: 'Places Text Search for observed rating, review total, and NAP snapshot (skipped: key missing)',
        limitations: reason,
        costUsd: 0,
        errorReason: reason
      }
    };
  }

  if (!opts.costTracker.canSpend(ESTIMATED_PLACES_CALL_USD)) {
    const reason = `Estimated Google Places call ($${ESTIMATED_PLACES_CALL_USD}) exceeds remaining run budget ($${opts.costTracker.remainingUsd.toFixed(4)}).`;
    opts.costTracker.record({
      adapter: 'reputation-places',
      provider: 'google-places-api',
      calls: 0,
      costUsd: ESTIMATED_PLACES_CALL_USD,
      status: 'budget_exceeded',
      note: reason
    });
    return {
      status: 'unavailable',
      score: null,
      summary: 'Reputation snapshot skipped (budget cap reached)',
      unavailableReason: reason,
      napChecks: [],
      evidence: {
        id: 'ev-reviews-1',
        pillar: 'reviews',
        title: 'Reputation, Reviews & GBP Identity',
        status: 'unavailable',
        source: 'Google Places API (New)',
        collectedAt: now,
        collectionMethod: 'Places Text Search (skipped due to budget cap)',
        limitations: reason,
        costUsd: 0,
        errorReason: reason
      }
    };
  }

  try {
    const res = await fetchImpl('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': opts.googlePlacesApiKey,
        'X-Goog-FieldMask':
          'places.id,places.displayName,places.formattedAddress,places.nationalPhoneNumber,places.rating,places.userRatingCount,places.primaryTypeDisplayName,places.websiteUri,places.reviews'
      },
      body: JSON.stringify({
        textQuery: `${opts.businessName} ${opts.city}`,
        maxResultCount: 1
      }),
      signal: AbortSignal.timeout(15000)
    });

    if (!res.ok) {
      const reason = `Google Places API returned HTTP ${res.status}`;
      opts.costTracker.record({
        adapter: 'reputation-places',
        provider: 'google-places-api',
        calls: 1,
        costUsd: 0,
        status: 'error',
        note: reason
      });
      return {
        status: 'unavailable',
        score: null,
        summary: reason,
        unavailableReason: reason,
        napChecks: [],
        evidence: {
          id: 'ev-reviews-1',
          pillar: 'reviews',
          title: 'Reputation, Reviews & GBP Identity',
          status: 'unavailable',
          source: 'Google Places API (New)',
          collectedAt: now,
          collectionMethod: 'Places Text Search',
          limitations: reason,
          costUsd: 0,
          errorReason: reason
        }
      };
    }

    const data = (await res.json()) as Record<string, any>;
    opts.costTracker.record({
      adapter: 'reputation-places',
      provider: 'google-places-api',
      calls: 1,
      costUsd: ESTIMATED_PLACES_CALL_USD,
      status: 'ok'
    });

    const place = data?.places?.[0];
    if (!place) {
      const reason = `No Google Place match found for "${opts.businessName} ${opts.city}".`;
      return {
        status: 'unavailable',
        score: null,
        summary: reason,
        unavailableReason: reason,
        napChecks: [],
        evidence: {
          id: 'ev-reviews-1',
          pillar: 'reviews',
          title: 'Reputation, Reviews & GBP Identity',
          status: 'unavailable',
          source: 'Google Places API (New)',
          collectedAt: now,
          collectionMethod: 'Places Text Search',
          limitations: reason,
          costUsd: ESTIMATED_PLACES_CALL_USD
        }
      };
    }

    const rating = typeof place.rating === 'number' ? place.rating : null;
    const totalReviews = typeof place.userRatingCount === 'number' ? place.userRatingCount : 0;
    const score = rating !== null ? Math.min(100, Math.round((rating / 5) * 70 + Math.min(30, totalReviews / 4))) : null;

    const napChecks = [
      {
        dir: 'Google Business Profile',
        note: place.formattedAddress ? `Observed: ${place.formattedAddress}` : 'Profile matched',
        ok: Boolean(place.formattedAddress && place.nationalPhoneNumber)
      },
      {
        dir: 'Primary Category',
        note: place.primaryTypeDisplayName?.text || 'Not returned by Places API',
        ok: Boolean(place.primaryTypeDisplayName?.text)
      }
    ];

    return {
      status: 'observed',
      score,
      summary: `${rating ?? 'N/A'}★ · ${totalReviews} Google reviews`,
      napChecks,
      evidence: {
        id: 'ev-reviews-1',
        pillar: 'reviews',
        title: 'Reputation, Reviews & GBP Identity',
        status: 'observed',
        source: 'Google Places API (New)',
        collectedAt: now,
        collectionMethod: 'Places Text Search returning observed rating, review total, dated sample, and NAP fields.',
        limitations: 'Google Places API returns up to 5 recent reviews per query; owner reply rate requires GBP OAuth or manual review.',
        costUsd: ESTIMATED_PLACES_CALL_USD
      }
    };
  } catch (err) {
    const reason = `Google Places request failed: ${err instanceof Error ? err.message : String(err)}`;
    opts.costTracker.record({
      adapter: 'reputation-places',
      provider: 'google-places-api',
      calls: 1,
      costUsd: 0,
      status: 'error',
      note: reason
    });
    return {
      status: 'unavailable',
      score: null,
      summary: reason,
      unavailableReason: reason,
      napChecks: [],
      evidence: {
        id: 'ev-reviews-1',
        pillar: 'reviews',
        title: 'Reputation, Reviews & GBP Identity',
        status: 'unavailable',
        source: 'Google Places API (New)',
        collectedAt: now,
        collectionMethod: 'Places Text Search',
        limitations: reason,
        costUsd: 0,
        errorReason: reason
      }
    };
  }
}
