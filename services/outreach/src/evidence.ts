/* Turns a human-reviewed CheckupReport (packages/schemas, v1.0.0) into outreach findings.
   A finding is one thing the owner can check for themselves in under a minute, with the source,
   time, method and limits it came from. Only `observed` findings may appear in an email: demo
   reports and missing data never do (POLICIES.md section 1, AGENTS.md section 2.4). */

export type FindingKind =
  | 'no_tap_to_call'
  | 'slow_mobile'
  | 'weak_map_pack'
  | 'no_analytics'
  | 'no_quote_form'
  | 'nap_conflict'
  | 'no_local_schema'
  | 'operator_note';

export type FindingStatus = 'observed' | 'demo' | 'unavailable';

export interface Finding {
  id: string;
  kind: FindingKind;
  pillar: 'maps' | 'reviews' | 'web' | 'nap' | 'geo' | 'social';
  severity: 1 | 2 | 3;
  status: FindingStatus;
  /** One plain sentence for the email. Every number in it is in `facts`. */
  sentence: string;
  /** How the owner can see it for themselves. */
  checkYourself: string;
  /** The fix, in one line, for the "1 - send me the quick fixes" reply. */
  fix: string;
  /** Short subject-line hook, lower case. */
  hook: string;
  facts: Record<string, string | number>;
  source: string;
  collectedAt: string;
  method: string;
  limitations: string;
}

interface EvidenceRecordLike {
  pillar?: string;
  status?: string;
  source?: string;
  collectedAt?: string;
  collectionMethod?: string;
  limitations?: string;
}

interface CompetitorLike { name?: string }
interface MarketCellLike { rank?: number | null; status?: string; keyword?: string; topCompetitors?: CompetitorLike[] }

export interface CheckupReportLike {
  schemaVersion?: string;
  runId?: string;
  dataOrigin?: 'demo' | 'observed';
  collectedAt?: string;
  business?: { name?: string; city?: string; websiteUrl?: string; primaryKeyword?: string };
  evidenceRecords?: EvidenceRecordLike[];
  marketCells?: MarketCellLike[];
  websiteAudit?: {
    finalUrl?: string;
    mobileLabLcpMs?: number | null;
    mobileFieldLcpMs?: number | null;
    hasTelLink?: boolean;
    hasFormElement?: boolean;
    hasLocalBusinessSchema?: boolean;
    hasGa4Tag?: boolean;
    hasGtmTag?: boolean;
  };
  napChecks?: Array<{ dir?: string; ok?: boolean; note?: string }>;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export function domainOf(url?: string | null): string {
  if (!url) return '';
  try {
    return new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return '';
  }
}

function provenance(report: CheckupReportLike, pillar: Finding['pillar']) {
  const rec = (report.evidenceRecords || []).find((r) => r.pillar === pillar && (r.status === 'observed' || r.status === 'demo'));
  return {
    source: rec?.source || 'Pimento Works passive checkup',
    collectedAt: rec?.collectedAt || report.collectedAt || '',
    method: rec?.collectionMethod || 'Passive public read (no forms submitted, no logins)',
    limitations: rec?.limitations || 'Single snapshot; results can change day to day.'
  };
}

/** Extracts outreach findings, strongest first. Demo reports yield `demo` findings, which can never be sent. */
export function findingsFromReport(report: CheckupReportLike): Finding[] {
  const status: FindingStatus = report.dataOrigin === 'observed' ? 'observed' : 'demo';
  const biz = report.business || {};
  const domain = domainOf(biz.websiteUrl || report.websiteAudit?.finalUrl) || 'your site';
  const keyword = biz.primaryKeyword || 'your service';
  const city = biz.city || 'town';
  const out: Finding[] = [];
  const web = report.websiteAudit;

  if (web) {
    const p = provenance(report, 'web');
    if (web.hasTelLink === false) {
      out.push({
        id: 'f_tap_to_call', kind: 'no_tap_to_call', pillar: 'web', severity: 3, status, ...p,
        sentence: `On a phone, your homepage has no tap-to-call button, so someone who searched "${keyword}" has to copy your number by hand.`,
        checkYourself: `open ${domain} on your phone and look for a call button without scrolling.`,
        fix: 'Add a tap-to-call button (tel: link) to the top of every page on phones.',
        hook: 'the call button on your phone site',
        facts: { keyword, domain }
      });
    }
    const lcp = typeof web.mobileFieldLcpMs === 'number' ? web.mobileFieldLcpMs : typeof web.mobileLabLcpMs === 'number' ? web.mobileLabLcpMs : null;
    if (lcp !== null && lcp > 2500) {
      const seconds = round1(lcp / 1000);
      const field = typeof web.mobileFieldLcpMs === 'number';
      out.push({
        id: 'f_slow_mobile', kind: 'slow_mobile', pillar: 'web', severity: lcp > 4000 ? 3 : 2, status, ...p,
        sentence: `Your homepage took ${seconds} seconds to show its main content on a phone (${field ? "Google's real-visitor data" : "Google's phone test"}).`,
        checkYourself: `run ${domain} through pagespeed.web.dev and look at "Largest Contentful Paint" on mobile.`,
        fix: 'Compress the hero image and defer third-party scripts so the main content shows in under 2.5 seconds on phones.',
        hook: 'how fast your site loads on phones',
        facts: { seconds, domain }
      });
    }
    if (web.hasGa4Tag === false && web.hasGtmTag === false) {
      out.push({
        id: 'f_no_analytics', kind: 'no_analytics', pillar: 'web', severity: 2, status, ...p,
        sentence: 'I could not find a Google Analytics or Tag Manager tag on the site, so calls and form fills from Google are likely not being counted.',
        checkYourself: 'ask whoever built the site where the GA4 property lives and who can log in to it.',
        fix: 'Install GA4 (ideally through Tag Manager) and mark calls and form submits as conversions.',
        hook: 'tracking on your site',
        facts: { domain }
      });
    }
    if (web.hasFormElement === false) {
      out.push({
        id: 'f_no_form', kind: 'no_quote_form', pillar: 'web', severity: 2, status, ...p,
        sentence: 'There is no quote or contact form on the homepage, so after-hours visitors have no way to reach you except calling.',
        checkYourself: `open ${domain} and look for a form on the first page.`,
        fix: 'Add a short 3-field request form (name, phone, what you need) above the fold.',
        hook: 'the after-hours visitors on your site',
        facts: { domain }
      });
    }
    if (web.hasLocalBusinessSchema === false) {
      out.push({
        id: 'f_no_schema', kind: 'no_local_schema', pillar: 'geo', severity: 1, status, ...p,
        sentence: 'The site does not describe the business in the structured format Google and AI assistants read (no LocalBusiness markup).',
        checkYourself: `paste ${domain} into search.google.com/test/rich-results.`,
        fix: 'Add LocalBusiness JSON-LD with your hours, service area and services.',
        hook: 'how AI assistants read your site',
        facts: { domain }
      });
    }
  }

  const cells = (report.marketCells || []).filter((c) => c.status === 'observed' || c.status === 'demo');
  if (cells.length === 25) {
    const inTop3 = cells.filter((c) => typeof c.rank === 'number' && c.rank <= 3).length;
    if (inTop3 <= 10) {
      const counts = new Map<string, number>();
      for (const c of cells) for (const comp of (c.topCompetitors || []).slice(0, 3)) if (comp.name) counts.set(comp.name, (counts.get(comp.name) || 0) + 1);
      const [rival, rivalCells] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0] || ['', 0];
      const p = provenance(report, 'maps');
      const rivalPart = rival && rivalCells > inTop3 ? ` ${rival} was in the top 3 in ${rivalCells}.` : '';
      out.push({
        id: 'f_map_pack', kind: 'weak_map_pack', pillar: 'maps', severity: inTop3 <= 5 ? 3 : 2, status, ...p,
        sentence: `I searched "${cells[0].keyword || keyword}" from 25 points around ${city}: you showed in Google's top 3 map results in ${inTop3} of them.${rivalPart}`,
        checkYourself: `search "${cells[0].keyword || keyword}" on your phone from a customer's street, not your shop.`,
        fix: 'Tighten Google Business Profile categories and services, and add photos and posts from the areas you are missing.',
        hook: 'where you show up on Google Maps',
        facts: rivalPart ? { points: 25, top: 3, inTop3, rival, rivalCells, city } : { points: 25, top: 3, inTop3, city }
      });
    }
  }

  const napBad = (report.napChecks || []).filter((n) => n.ok === false && n.dir);
  if (napBad.length) {
    const dirs = napBad.slice(0, 2).map((n) => n.dir as string);
    const p = provenance(report, 'nap');
    out.push({
      id: 'f_nap', kind: 'nap_conflict', pillar: 'nap', severity: 2, status, ...p,
      sentence: `Your name, address or phone reads differently on ${dirs.join(' and ')} than on Google, which makes Google less sure which listing is right.`,
      checkYourself: `look yourself up on ${dirs[0]} and compare the phone number with your Google listing.`,
      fix: `Correct the listing on ${dirs.join(' and ')} so name, address and phone match Google exactly.`,
      hook: 'your listings',
      facts: { directories: dirs.join(', ') }
    });
  }

  return out.sort((a, b) => b.severity - a.severity);
}

/** A finding the operator observed by hand (for example, calling the office after hours). It must name how and when. */
export function operatorFinding(input: { sentence: string; checkYourself: string; fix: string; method: string; observedAt: string; severity?: number }): Finding | { error: string } {
  const sentence = String(input.sentence || '').trim().slice(0, 280);
  const method = String(input.method || '').trim().slice(0, 200);
  const observedAt = String(input.observedAt || '');
  if (sentence.length < 20) return { error: 'Describe what you saw in one full sentence.' };
  if (method.length < 8) return { error: 'Say how you checked it (for example, "called the main line at 6:40 PM").' };
  if (!Number.isFinite(Date.parse(observedAt))) return { error: 'Give the date and time you checked it.' };
  const numbers = [...sentence.matchAll(/\d+(?:[.,]\d+)?/g)].map((m) => m[0]);
  const facts: Record<string, string> = {};
  numbers.forEach((n, i) => { facts[`n${i}`] = n; });
  return {
    id: `f_op_${Date.parse(observedAt).toString(36)}`,
    kind: 'operator_note', pillar: 'web', severity: (Math.min(3, Math.max(1, Number(input.severity) || 2)) as 1 | 2 | 3), status: 'observed',
    sentence,
    checkYourself: String(input.checkYourself || '').trim().slice(0, 200) || 'reply and I will show you exactly what I saw.',
    fix: String(input.fix || '').trim().slice(0, 200) || 'Happy to walk through the fix on a call.',
    hook: 'something I noticed',
    facts,
    source: 'Pimento Works operator check',
    collectedAt: new Date(observedAt).toISOString(),
    method,
    limitations: 'One manual check at the time shown.'
  };
}

export function sendableFindings(findings: Finding[]): Finding[] {
  return findings.filter((f) => f.status === 'observed');
}
