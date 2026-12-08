import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import type { EvidenceRecord, WebsiteAudit } from '../../../../packages/schemas/src/index.ts';
import { assertSafePublicUrl, type DnsResolver } from '../ssrf.ts';
import { CostTracker } from '../cost-tracker.ts';

const execFileAsync = promisify(execFile);

export interface PassiveHtmlSignals {
  title: string | null;
  hasViewportMeta: boolean;
  hasTelLink: boolean;
  formCount: number;
  hasLocalBusinessSchema: boolean;
  hasGa4Tag: boolean;
  hasGtmTag: boolean;
  hasGoogleAdsTag: boolean;
  hasMetaPixel: boolean;
}

/**
 * Strictly passive, read-only HTML signal inspector.
 * Never executes scripts or submits prospect forms.
 */
export function inspectPassiveHtml(html: string): PassiveHtmlSignals {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim() : null;
  const hasViewportMeta = /<meta[^>]+name=["']viewport["']/i.test(html);
  const hasTelLink = /href=["']tel:/i.test(html);
  const formMatches = html.match(/<form\b/gi);
  const formCount = formMatches ? formMatches.length : 0;

  // Detect JSON-LD LocalBusiness subtypes
  const jsonLdBlocks = [...html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  const hasLocalBusinessSchema = jsonLdBlocks.some((m) =>
    /LocalBusiness|HVACBusiness|Plumber|Electrician|RoofingContractor|HomeAndConstructionBusiness|Dentist|MedicalClinic|Bakery|Restaurant|AutoRepair|LegalService/i.test(
      m[1]
    )
  );

  const hasGa4Tag = /G-[A-Z0-9]{6,}|googletagmanager\.com\/gtag\/js\?id=G-/i.test(html);
  const hasGtmTag = /GTM-[A-Z0-9]{4,}/i.test(html);
  const hasGoogleAdsTag = /AW-[0-9]{7,}|googleadservices\.com\/pagead\/conversion/i.test(html);
  const hasMetaPixel = /connect\.facebook\.net\/[^"']*fbevents\.js|\bfbq\s*\(/i.test(html);

  return {
    title,
    hasViewportMeta,
    hasTelLink,
    formCount,
    hasLocalBusinessSchema,
    hasGa4Tag,
    hasGtmTag,
    hasGoogleAdsTag,
    hasMetaPixel
  };
}

export interface PageSpeedResult {
  status: 'observed' | 'unavailable';
  mobileLabLcpMs: number | null;
  mobileFieldLcpMs: number | null;
  mobilePerformanceScore: number | null;
  note: string;
}

export async function fetchPageSpeedInsights(
  targetUrl: string,
  apiKey: string | undefined,
  costTracker: CostTracker,
  fetchImpl: typeof fetch = fetch
): Promise<PageSpeedResult> {
  const endpoint = new URL('https://www.googleapis.com/pagespeedonline/v5/runPagespeed');
  endpoint.searchParams.set('url', targetUrl);
  endpoint.searchParams.set('strategy', 'mobile');
  endpoint.searchParams.set('category', 'performance');
  if (apiKey) endpoint.searchParams.set('key', apiKey);

  try {
    const res = await fetchImpl(endpoint.toString(), {
      method: 'GET',
      signal: AbortSignal.timeout(25000)
    });
    if (!res.ok) {
      costTracker.record({
        adapter: 'website-psi',
        provider: 'google-pagespeed-insights',
        calls: 1,
        costUsd: 0,
        status: 'error',
        note: `HTTP ${res.status}`
      });
      return {
        status: 'unavailable',
        mobileLabLcpMs: null,
        mobileFieldLcpMs: null,
        mobilePerformanceScore: null,
        note: `PageSpeed Insights API returned HTTP ${res.status}`
      };
    }

    const data = (await res.json()) as Record<string, any>;
    const labLcp = data?.lighthouseResult?.audits?.['largest-contentful-paint']?.numericValue;
    const perfScore = data?.lighthouseResult?.categories?.performance?.score;
    const fieldLcp = data?.loadingExperience?.metrics?.LARGEST_CONTENTFUL_PAINT_MS?.percentile;

    costTracker.record({
      adapter: 'website-psi',
      provider: 'google-pagespeed-insights',
      calls: 1,
      costUsd: 0,
      status: 'ok'
    });

    return {
      status: 'observed',
      mobileLabLcpMs: typeof labLcp === 'number' ? Math.round(labLcp) : null,
      mobileFieldLcpMs: typeof fieldLcp === 'number' ? Math.round(fieldLcp) : null,
      mobilePerformanceScore: typeof perfScore === 'number' ? Math.round(perfScore * 100) : null,
      note:
        typeof fieldLcp === 'number'
          ? `CrUX field LCP: ${(fieldLcp / 1000).toFixed(1)}s | Lab Lighthouse LCP: ${typeof labLcp === 'number' ? (labLcp / 1000).toFixed(1) + 's' : 'N/A'}`
          : `Lab Lighthouse LCP only (CrUX field sample unavailable for low-traffic domain).`
    };
  } catch (err) {
    costTracker.record({
      adapter: 'website-psi',
      provider: 'google-pagespeed-insights',
      calls: 1,
      costUsd: 0,
      status: 'error',
      note: err instanceof Error ? err.message : String(err)
    });
    return {
      status: 'unavailable',
      mobileLabLcpMs: null,
      mobileFieldLcpMs: null,
      mobilePerformanceScore: null,
      note: `PageSpeed request failed: ${err instanceof Error ? err.message : String(err)}`
    };
  }
}

export async function captureReadOnlyScreenshots(
  safeUrl: string,
  outDir: string
): Promise<{ mobilePath?: string; desktopPath?: string; note: string }> {
  const mobilePath = path.join(outDir, 'mobile-390x844.png');
  const desktopPath = path.join(outDir, 'desktop-1440x900.png');
  const pyScript = `
import sys
from playwright.sync_api import sync_playwright
url, mobile_out, desktop_out = sys.argv[1], sys.argv[2], sys.argv[3]
with sync_playwright() as p:
    b = p.chromium.launch()
    m = b.new_page(viewport={"width": 390, "height": 844}, is_mobile=True)
    m.goto(url, wait_until="domcontentloaded", timeout=20000)
    m.wait_for_timeout(1200)
    m.screenshot(path=mobile_out, full_page=False)
    m.close()
    d = b.new_page(viewport={"width": 1440, "height": 900})
    d.goto(url, wait_until="domcontentloaded", timeout=20000)
    d.wait_for_timeout(1200)
    d.screenshot(path=desktop_out, full_page=False)
    d.close()
    b.close()
`;
  try {
    await execFileAsync('python3', ['-c', pyScript, safeUrl, mobilePath, desktopPath], {
      timeout: 45000
    });
    return {
      mobilePath,
      desktopPath,
      note: 'Captured read-only 390x844 mobile and 1440x900 desktop screenshots via headless Chromium.'
    };
  } catch (err) {
    return {
      note: `Playwright screenshot capture unavailable: ${err instanceof Error ? err.message : String(err)}`
    };
  }
}

export interface WebsiteAdapterOptions {
  websiteUrl?: string;
  outDir?: string;
  captureScreenshots?: boolean;
  pageSpeedApiKey?: string;
  skipPageSpeed?: boolean;
  costTracker: CostTracker;
  fetchImpl?: typeof fetch;
  dnsResolver?: DnsResolver;
}

export interface WebsiteAdapterResult {
  status: 'observed' | 'unavailable';
  score: number | null;
  summary: string;
  unavailableReason?: string;
  websiteAudit: WebsiteAudit;
  evidence: EvidenceRecord;
  artifacts: { mobileScreenshotUrl?: string; desktopScreenshotUrl?: string };
}

export async function collectWebsitePillar(
  opts: WebsiteAdapterOptions
): Promise<WebsiteAdapterResult> {
  const now = new Date().toISOString();
  const fetchImpl = opts.fetchImpl ?? fetch;

  if (!opts.websiteUrl) {
    const reason = 'No website URL provided for prospect.';
    opts.costTracker.record({
      adapter: 'website',
      provider: 'passive-http',
      calls: 0,
      costUsd: 0,
      status: 'unavailable',
      note: reason
    });
    return {
      status: 'unavailable',
      score: null,
      summary: reason,
      unavailableReason: reason,
      websiteAudit: { issues: [reason], findings: [] },
      evidence: {
        id: 'ev-web-1',
        pillar: 'web',
        title: 'Website Speed, Conversion UX & Tags',
        status: 'unavailable',
        source: 'Passive HTTP GET + PageSpeed Insights',
        collectedAt: now,
        collectionMethod: 'Read-only passive HTML inspection (skipped: no URL)',
        limitations: reason,
        costUsd: 0,
        errorReason: reason
      },
      artifacts: {}
    };
  }

  let safeUrl: URL;
  try {
    safeUrl = await assertSafePublicUrl(opts.websiteUrl, opts.dnsResolver);
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    opts.costTracker.record({
      adapter: 'website',
      provider: 'ssrf-guard',
      calls: 0,
      costUsd: 0,
      status: 'error',
      note: reason
    });
    return {
      status: 'unavailable',
      score: null,
      summary: `Blocked by SSRF guard: ${reason}`,
      unavailableReason: reason,
      websiteAudit: { issues: [reason], findings: [] },
      evidence: {
        id: 'ev-web-1',
        pillar: 'web',
        title: 'Website Speed, Conversion UX & Tags',
        status: 'unavailable',
        source: 'SSRF Validation Guard',
        collectedAt: now,
        collectionMethod: 'Strict public URL & DNS validation',
        limitations: reason,
        costUsd: 0,
        errorReason: reason
      },
      artifacts: {}
    };
  }

  let html = '';
  let httpStatus = 0;
  let finalUrl = safeUrl.toString();

  try {
    const res = await fetchImpl(safeUrl.toString(), {
      method: 'GET',
      redirect: 'follow',
      headers: {
        'User-Agent': 'PimentoWorksCheckupBot/1.0 (+https://pimentoworks.com; passive-readonly)'
      },
      signal: AbortSignal.timeout(15000)
    });
    httpStatus = res.status;
    finalUrl = res.url || safeUrl.toString();
    html = await res.text();
    opts.costTracker.record({
      adapter: 'website-html',
      provider: 'passive-http',
      calls: 1,
      costUsd: 0,
      status: 'ok'
    });
  } catch (err) {
    const reason = `HTTP GET failed: ${err instanceof Error ? err.message : String(err)}`;
    opts.costTracker.record({
      adapter: 'website-html',
      provider: 'passive-http',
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
      websiteAudit: { issues: [reason], findings: [] },
      evidence: {
        id: 'ev-web-1',
        pillar: 'web',
        title: 'Website Speed, Conversion UX & Tags',
        status: 'unavailable',
        source: 'Passive HTTP GET',
        collectedAt: now,
        collectionMethod: 'Read-only HTTP GET inspection',
        limitations: reason,
        costUsd: 0,
        errorReason: reason
      },
      artifacts: {}
    };
  }

  const signals = inspectPassiveHtml(html);

  const psi = opts.skipPageSpeed
    ? {
        status: 'unavailable' as const,
        mobileLabLcpMs: null,
        mobileFieldLcpMs: null,
        mobilePerformanceScore: null,
        note: 'PageSpeed check skipped by CLI flag.'
      }
    : await fetchPageSpeedInsights(finalUrl, opts.pageSpeedApiKey, opts.costTracker, fetchImpl);

  const shotResult =
    opts.captureScreenshots && opts.outDir
      ? await captureReadOnlyScreenshots(finalUrl, opts.outDir)
      : { note: 'Screenshot capture skipped.' };

  const issues: string[] = [];
  const findings: Array<{ title: string; status: 'observed' | 'unavailable'; detail: string }> = [];

  if (!signals.hasGa4Tag && !signals.hasGtmTag) {
    issues.push('GA4 / GTM Tag: Not detected in public HTML');
    findings.push({
      title: 'Missing GA4 / GTM Conversion Tagging',
      status: 'observed',
      detail: 'No GA4 measurement ID (G-*) or Google Tag Manager container (GTM-*) was found in the public page source.'
    });
  }
  if (!signals.hasLocalBusinessSchema) {
    issues.push('LocalBusiness JSON-LD Schema: Not detected');
    findings.push({
      title: 'Missing LocalBusiness Structured Schema',
      status: 'observed',
      detail: 'No LocalBusiness or trade-specific JSON-LD block was found, reducing machine-readable trust for Google and AI search.'
    });
  }
  if (!signals.hasTelLink) {
    issues.push('Tap-to-Call Link (tel:): Not detected on page');
  }
  if (!signals.hasViewportMeta) {
    issues.push('Mobile Viewport Meta Tag: Missing');
  }
  if (psi.mobileLabLcpMs !== null && psi.mobileLabLcpMs > 2500) {
    issues.push(`Mobile Lab LCP: ${(psi.mobileLabLcpMs / 1000).toFixed(1)}s (target < 2.5s)`);
    findings.push({
      title: `Slow Mobile Lab LCP (${(psi.mobileLabLcpMs / 1000).toFixed(1)}s)`,
      status: 'observed',
      detail: psi.note
    });
  } else if (psi.status === 'unavailable') {
    findings.push({
      title: 'PageSpeed Lab/Field Metrics Unavailable',
      status: 'unavailable',
      detail: psi.note
    });
  }

  // Transparent heuristic score based strictly on observed signals
  let score = 40;
  if (httpStatus >= 200 && httpStatus < 400) score += 10;
  if (signals.hasViewportMeta) score += 10;
  if (signals.hasTelLink) score += 10;
  if (signals.hasGa4Tag || signals.hasGtmTag) score += 10;
  if (signals.hasLocalBusinessSchema) score += 10;
  if (psi.mobileLabLcpMs !== null && psi.mobileLabLcpMs <= 2500) score += 10;
  score = Math.min(100, Math.max(0, score));

  return {
    status: 'observed',
    score,
    summary: [
      psi.mobileLabLcpMs ? `${(psi.mobileLabLcpMs / 1000).toFixed(1)}s Lab LCP` : 'HTTP ' + httpStatus,
      signals.hasGa4Tag || signals.hasGtmTag ? 'GA4/GTM found' : 'No GA4/GTM',
      signals.hasLocalBusinessSchema ? 'Schema found' : 'No JSON-LD'
    ].join(' · '),
    websiteAudit: {
      finalUrl,
      httpStatus,
      mobileLabLcpMs: psi.mobileLabLcpMs,
      mobileFieldLcpMs: psi.mobileFieldLcpMs,
      mobilePerformanceScore: psi.mobilePerformanceScore,
      hasTelLink: signals.hasTelLink,
      hasFormElement: signals.formCount > 0,
      hasLocalBusinessSchema: signals.hasLocalBusinessSchema,
      hasGa4Tag: signals.hasGa4Tag,
      hasGtmTag: signals.hasGtmTag,
      hasGoogleAdsTag: signals.hasGoogleAdsTag,
      hasMetaPixel: signals.hasMetaPixel,
      bannerNote: signals.title ? `Page title: ${signals.title}` : 'Public homepage inspected',
      fieldNote: psi.note,
      issues,
      findings
    },
    evidence: {
      id: 'ev-web-1',
      pillar: 'web',
      title: 'Website Speed, Conversion UX & Tags',
      status: 'observed',
      source: 'Passive HTTP GET + Google PageSpeed Insights + Headless Chromium',
      collectedAt: now,
      collectionMethod: `Read-only passive HTML inspection (forms never submitted). ${shotResult.note}`,
      limitations: `${psi.note} Dynamic client-side tags injected after user interaction may not appear in initial HTML.`,
      costUsd: 0
    },
    artifacts: {
      mobileScreenshotUrl: shotResult.mobilePath ? './mobile-390x844.png' : undefined,
      desktopScreenshotUrl: shotResult.desktopPath ? './desktop-1440x900.png' : undefined
    }
  };
}
