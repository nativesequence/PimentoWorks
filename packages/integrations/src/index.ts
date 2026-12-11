import type { EpistemicStatus } from '../../schemas/src/index.ts';
import type { CrmJobRecord } from '../../domain/src/index.ts';

export * from './search-console.ts';

export type FirstPartyProvider =
  | 'google_business_profile'
  | 'google_analytics_4'
  | 'google_search_console'
  | 'google_ads_data_manager'
  | 'meta_ads';

export type ReadOnlyCrmProvider =
  | 'jobber'
  | 'servicetitan'
  | 'housecall_pro'
  | 'dentrix';

export interface OAuthConnection {
  tenantId: string;
  provider: FirstPartyProvider | ReadOnlyCrmProvider;
  accountId: string;
  scopes: string[];
  accessToken?: string;
  connectedAt?: string;
  clientOwnedAccount: true;
  readOnlyCrm?: boolean;
}

export interface IntegrationSnapshot<T> {
  provider: FirstPartyProvider | ReadOnlyCrmProvider;
  status: EpistemicStatus;
  collectedAt: string;
  data: T | null;
  unavailableReason?: string;
  clientOwnedAccount: true;
}

export const REQUIRED_SCOPES: Record<FirstPartyProvider, string[]> = {
  google_business_profile: ['https://www.googleapis.com/auth/business.manage'],
  google_analytics_4: ['https://www.googleapis.com/auth/analytics.readonly'],
  google_search_console: ['https://www.googleapis.com/auth/webmasters.readonly'],
  google_ads_data_manager: ['https://www.googleapis.com/auth/adwords'],
  meta_ads: ['ads_read']
};

export interface FirstPartyMetrics {
  trackedLeads30d: number;
  bookedConversions30d: number;
  directMediaSpend30dUsd: number;
  impressions30d: number;
  offlineConversionsSynced?: number;
}

/**
 * Fetches or validates a scoped first-party integration snapshot.
 * If the client has not connected OAuth credentials or lacks required scopes,
 * returns an explicit `unavailable` state with zero synthetic fallback numbers.
 */
export async function fetchFirstPartyMetrics(
  conn: OAuthConnection | null | undefined,
  provider: FirstPartyProvider,
  liveFetcher?: (c: OAuthConnection) => Promise<FirstPartyMetrics>
): Promise<IntegrationSnapshot<FirstPartyMetrics>> {
  const now = new Date().toISOString();
  if (!conn || !conn.accessToken) {
    return {
      provider,
      status: 'unavailable',
      collectedAt: now,
      data: null,
      unavailableReason: `${provider} OAuth connection is not active. Connect client-owned account to replace unavailable state.`,
      clientOwnedAccount: true
    };
  }

  const required = REQUIRED_SCOPES[provider];
  const missing = required.filter((s) => !conn.scopes.includes(s));
  if (missing.length > 0) {
    return {
      provider,
      status: 'unavailable',
      collectedAt: now,
      data: null,
      unavailableReason: `Missing required OAuth scope(s): ${missing.join(', ')}`,
      clientOwnedAccount: true
    };
  }

  if (!liveFetcher) {
    return {
      provider,
      status: 'unavailable',
      collectedAt: now,
      data: null,
      unavailableReason: `${provider} live API transport not configured in current runtime.`,
      clientOwnedAccount: true
    };
  }

  try {
    const metrics = await liveFetcher(conn);
    return {
      provider,
      status: 'verified',
      collectedAt: now,
      data: metrics,
      clientOwnedAccount: true
    };
  } catch (err) {
    return {
      provider,
      status: 'unavailable',
      collectedAt: now,
      data: null,
      unavailableReason: `${provider} API error: ${err instanceof Error ? err.message : String(err)}`,
      clientOwnedAccount: true
    };
  }
}

/**
 * Google Ads Data Manager offline conversion payload builder (Stage 2 standard).
 * Uses SHA-256 hashed match keys only; never stores raw unhashed PII in conversion payloads.
 */
export interface OfflineConversionEvent {
  tenantId: string;
  conversionActionResource: string;
  conversionDateTime: string;
  conversionValueUsd: number;
  currencyCode: 'USD';
  orderId: string;
  gclid?: string;
  hashedEmailSha256?: string;
}

export function buildDataManagerOfflineConversion(input: {
  tenantId: string;
  conversionActionResource: string;
  completedAtIso: string;
  collectedRevenueUsd: number;
  jobId: string;
  gclid?: string;
  hashedEmailSha256?: string;
}): OfflineConversionEvent {
  if (!input.gclid && !input.hashedEmailSha256) {
    throw new Error('Offline conversion requires either gclid or hashedEmailSha256 match key.');
  }
  return {
    tenantId: input.tenantId,
    conversionActionResource: input.conversionActionResource,
    conversionDateTime: input.completedAtIso,
    conversionValueUsd: Number(input.collectedRevenueUsd.toFixed(2)),
    currencyCode: 'USD',
    orderId: input.jobId,
    gclid: input.gclid,
    hashedEmailSha256: input.hashedEmailSha256
  };
}

/**
 * PHI fields strictly stripped by default on read-only healthcare/dental CRM syncs (e.g., Dentrix).
 */
const PHI_FIELD_KEYS = new Set([
  'patientName',
  'firstName',
  'lastName',
  'dob',
  'dateOfBirth',
  'ssn',
  'diagnosisCode',
  'cdtCode',
  'icd10',
  'clinicalNotes',
  'insuranceMemberId',
  'chartNumber',
  'phone',
  'email',
  'homeAddress'
]);

export interface RawCrmPayloadRow extends Record<string, unknown> {
  jobId: string;
  locationId: string;
  sourceChannel: string;
  leadCreatedAt: string;
  bookedAt?: string;
  completedAt?: string;
  collectedRevenueUsd: number;
  directJobCostUsd: number;
  monthKey: string;
}

export interface ReadOnlyCrmSyncResult {
  provider: ReadOnlyCrmProvider;
  status: EpistemicStatus;
  records: CrmJobRecord[];
  phiFieldsStrippedCount: number;
  unavailableReason?: string;
}

/**
 * Stage 3 Read-Only Field-Service & Practice CRM Sync.
 * Strictly read-only; strips all PHI fields before persisting commercial revenue/margin telemetry.
 */
export function normalizeReadOnlyCrmRecords(params: {
  tenantId: string;
  provider: ReadOnlyCrmProvider;
  connection: OAuthConnection | null | undefined;
  rawRows: RawCrmPayloadRow[];
}): ReadOnlyCrmSyncResult {
  if (!params.connection || !params.connection.accessToken) {
    return {
      provider: params.provider,
      status: 'unavailable',
      records: [],
      phiFieldsStrippedCount: 0,
      unavailableReason: `${params.provider} read-only CRM connector is not connected.`
    };
  }

  let phiFieldsStrippedCount = 0;
  const records: CrmJobRecord[] = params.rawRows.map((row) => {
    for (const key of Object.keys(row)) {
      if (PHI_FIELD_KEYS.has(key)) phiFieldsStrippedCount++;
    }
    return {
      jobId: String(row.jobId),
      tenantId: params.tenantId,
      locationId: String(row.locationId),
      sourceChannel: String(row.sourceChannel || 'unknown'),
      leadCreatedAt: String(row.leadCreatedAt),
      bookedAt: row.bookedAt ? String(row.bookedAt) : undefined,
      completedAt: row.completedAt ? String(row.completedAt) : undefined,
      collectedRevenueUsd: Number(row.collectedRevenueUsd || 0),
      directJobCostUsd: Number(row.directJobCostUsd || 0),
      monthKey: String(row.monthKey)
    };
  });

  return {
    provider: params.provider,
    status: 'verified',
    records,
    phiFieldsStrippedCount
  };
}
