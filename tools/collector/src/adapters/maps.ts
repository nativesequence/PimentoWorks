import type { EvidenceRecord, MarketCell } from '../../../../packages/schemas/src/index.ts';
import { build5x5Grid } from '../geo-grid.ts';
import { CostTracker } from '../cost-tracker.ts';

const ESTIMATED_COST_PER_CELL_USD = 0.002; // DataForSEO Google Maps Live standard tier

export interface MapsAdapterOptions {
  businessName: string;
  keyword: string;
  centerLat: number;
  centerLng: number;
  spacingMiles?: number;
  dataForSeoLogin?: string;
  dataForSeoPassword?: string;
  costTracker: CostTracker;
  fetchImpl?: typeof fetch;
}

export interface MapsAdapterResult {
  status: 'observed' | 'unavailable';
  score: number | null;
  summary: string;
  unavailableReason?: string;
  marketCells: MarketCell[];
  evidence: EvidenceRecord;
}

export async function collectMaps5x5Pillar(
  opts: MapsAdapterOptions
): Promise<MapsAdapterResult> {
  const now = new Date().toISOString();
  const fetchImpl = opts.fetchImpl ?? fetch;

  if (!opts.dataForSeoLogin || !opts.dataForSeoPassword) {
    const reason = 'DATAFORSEO_LOGIN / DATAFORSEO_PASSWORD not configured (zero synthetic fallback).';
    opts.costTracker.record({
      adapter: 'maps-5x5',
      provider: 'dataforseo-maps',
      calls: 0,
      costUsd: 0,
      status: 'unavailable',
      note: reason
    });
    return {
      status: 'unavailable',
      score: null,
      summary: '5x5 Map Pack grid unavailable (credentials not configured)',
      unavailableReason: reason,
      marketCells: [],
      evidence: {
        id: 'ev-maps-1',
        pillar: 'maps',
        title: '5x5 Local Map Pack Geo-Grid',
        status: 'unavailable',
        source: 'DataForSEO Google Maps Live API',
        collectedAt: now,
        collectionMethod: '25-point lat/lng coordinate grid around HQ (skipped: credentials missing)',
        limitations: reason,
        costUsd: 0,
        errorReason: reason
      }
    };
  }

  const grid = build5x5Grid(opts.centerLat, opts.centerLng, opts.spacingMiles ?? 1.5);
  const estimatedGridCost = Number((grid.length * ESTIMATED_COST_PER_CELL_USD).toFixed(4));

  if (!opts.costTracker.canSpend(estimatedGridCost)) {
    const reason = `Estimated 5x5 grid cost ($${estimatedGridCost.toFixed(4)}) exceeds remaining run budget ($${opts.costTracker.remainingUsd.toFixed(4)}).`;
    opts.costTracker.record({
      adapter: 'maps-5x5',
      provider: 'dataforseo-maps',
      calls: 0,
      costUsd: estimatedGridCost,
      status: 'budget_exceeded',
      note: reason
    });
    return {
      status: 'unavailable',
      score: null,
      summary: '5x5 Map Pack grid skipped (budget cap reached)',
      unavailableReason: reason,
      marketCells: [],
      evidence: {
        id: 'ev-maps-1',
        pillar: 'maps',
        title: '5x5 Local Map Pack Geo-Grid',
        status: 'unavailable',
        source: 'DataForSEO Google Maps Live API',
        collectedAt: now,
        collectionMethod: '25-point lat/lng coordinate grid (skipped due to budget cap)',
        limitations: reason,
        costUsd: 0,
        errorReason: reason
      }
    };
  }

  const authHeader =
    'Basic ' + Buffer.from(`${opts.dataForSeoLogin}:${opts.dataForSeoPassword}`).toString('base64');
  const normBiz = opts.businessName.toLowerCase().replace(/[^a-z0-9]/g, '');

  const cells: MarketCell[] = [];
  let totalCost = 0;
  let totalCalls = 0;
  let observedCells = 0;
  let top3Count = 0;

  for (const pt of grid) {
    if (!opts.costTracker.canSpend(ESTIMATED_COST_PER_CELL_USD)) {
      cells.push({
        index: pt.index,
        row: pt.row,
        col: pt.col,
        label: pt.label,
        lat: pt.lat,
        lng: pt.lng,
        keyword: opts.keyword,
        rank: null,
        topCompetitors: [],
        status: 'unavailable',
        collectedAt: new Date().toISOString()
      });
      continue;
    }

    try {
      const res = await fetchImpl('https://api.dataforseo.com/v3/serp/google/maps/live/advanced', {
        method: 'POST',
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify([
          {
            keyword: opts.keyword,
            location_coordinate: `${pt.lat},${pt.lng},13z`,
            language_code: 'en',
            depth: 20
          }
        ]),
        signal: AbortSignal.timeout(20000)
      });

      totalCalls++;
      if (!res.ok) {
        cells.push({
          index: pt.index,
          row: pt.row,
          col: pt.col,
          label: pt.label,
          lat: pt.lat,
          lng: pt.lng,
          keyword: opts.keyword,
          rank: null,
          topCompetitors: [],
          status: 'unavailable',
          collectedAt: new Date().toISOString()
        });
        continue;
      }

      const payload = (await res.json()) as Record<string, any>;
      const task = payload?.tasks?.[0];
      const callCost = typeof task?.cost === 'number' ? task.cost : ESTIMATED_COST_PER_CELL_USD;
      totalCost += callCost;

      const items: Array<Record<string, any>> = task?.result?.[0]?.items || [];
      let foundRank: number | null = null;
      const topCompetitors = items.slice(0, 3).map((item) => ({
        name: String(item.title || 'Unknown'),
        rating: typeof item?.rating?.value === 'number' ? item.rating.value : null,
        reviewCount: typeof item?.rating?.votes_count === 'number' ? item.rating.votes_count : null,
        placeId: item.place_id ? String(item.place_id) : undefined
      }));

      for (const item of items) {
        const titleNorm = String(item.title || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        if (titleNorm && (titleNorm.includes(normBiz) || normBiz.includes(titleNorm))) {
          foundRank = typeof item.rank_group === 'number' ? item.rank_group : item.rank_absolute ?? null;
          break;
        }
      }

      observedCells++;
      if (foundRank !== null && foundRank <= 3) top3Count++;

      cells.push({
        index: pt.index,
        row: pt.row,
        col: pt.col,
        label: pt.label,
        lat: pt.lat,
        lng: pt.lng,
        keyword: opts.keyword,
        rank: foundRank,
        topCompetitors,
        status: 'observed',
        collectedAt: new Date().toISOString()
      });
    } catch {
      cells.push({
        index: pt.index,
        row: pt.row,
        col: pt.col,
        label: pt.label,
        lat: pt.lat,
        lng: pt.lng,
        keyword: opts.keyword,
        rank: null,
        topCompetitors: [],
        status: 'unavailable',
        collectedAt: new Date().toISOString()
      });
    }
  }

  opts.costTracker.record({
    adapter: 'maps-5x5',
    provider: 'dataforseo-maps',
    calls: totalCalls,
    costUsd: Number(totalCost.toFixed(4)),
    status: observedCells > 0 ? 'ok' : 'error',
    note: `${observedCells}/25 coordinates observed`
  });

  if (observedCells === 0) {
    const reason = 'All 25 DataForSEO Maps requests failed or returned empty results.';
    return {
      status: 'unavailable',
      score: null,
      summary: reason,
      unavailableReason: reason,
      marketCells: [],
      evidence: {
        id: 'ev-maps-1',
        pillar: 'maps',
        title: '5x5 Local Map Pack Geo-Grid',
        status: 'unavailable',
        source: 'DataForSEO Google Maps Live API',
        collectedAt: now,
        collectionMethod: `25-point coordinate query for "${opts.keyword}"`,
        limitations: reason,
        costUsd: Number(totalCost.toFixed(4)),
        errorReason: reason
      }
    };
  }

  const score = Math.round((top3Count / 25) * 100);
  return {
    status: 'observed',
    score,
    summary: `${top3Count} of 25 pins in Top 3 for "${opts.keyword}"`,
    marketCells: cells,
    evidence: {
      id: 'ev-maps-1',
      pillar: 'maps',
      title: '5x5 Local Map Pack Geo-Grid',
      status: 'observed',
      source: 'DataForSEO Google Maps Live API',
      collectedAt: now,
      collectionMethod: `25-point 5x5 coordinate grid (~${opts.spacingMiles ?? 1.5}mi spacing) queried live for "${opts.keyword}".`,
      limitations: 'Map Pack rankings fluctuate by exact GPS coordinate, device, time of day, and user search history.',
      costUsd: Number(totalCost.toFixed(4))
    }
  };
}
