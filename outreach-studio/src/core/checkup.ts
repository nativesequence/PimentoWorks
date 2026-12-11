// The six-area checkup report: Google Maps, website, reviews, listings, AI search and social.
// Built only from observed readings (site scan, Places lookup, answer-engine probes). An area with no
// reading says "Not checked" and why. Status rules are fixed here so every report is graded the same way.
import type { CheckupArea, CheckupReport, CheckupStatus, EngineReading, Fix, PlacesReading, Prospect, SiteScan } from './types.ts';
import { phoneKey } from './scan.ts';
import { domainOf } from './util.ts';

const DAY = 86_400_000;

export const STATUS_LABEL: Record<CheckupStatus, string> = {
  good: 'Working',
  mixed: 'Needs work',
  gap: 'Broken',
  not_checked: 'Not checked',
};

const SOCIAL_NAMES: Array<[RegExp, string]> = [
  [/facebook\.com/i, 'Facebook'],
  [/instagram\.com/i, 'Instagram'],
  [/linkedin\.com/i, 'LinkedIn'],
  [/youtube\.com/i, 'YouTube'],
  [/tiktok\.com/i, 'TikTok'],
  [/(^|\/\/|\.)x\.com|twitter\.com/i, 'X'],
  [/nextdoor\.com/i, 'Nextdoor'],
  [/yelp\.com/i, 'Yelp'],
  [/pinterest\.com/i, 'Pinterest'],
  [/threads\.net/i, 'Threads'],
  [/bsky\.app/i, 'Bluesky'],
];

export function socialPlatforms(scan: SiteScan | null): string[] {
  const urls = [...(scan?.socialLinks ?? []), ...(scan?.sameAs ?? [])];
  const out = new Set<string>();
  for (const u of urls) for (const [re, name] of SOCIAL_NAMES) if (re.test(u)) out.add(name);
  return [...out];
}

function list(xs: string[]): string {
  return xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
}

function ago(ts: number, now: number): string {
  const d = Math.max(0, Math.round((now - ts) / DAY));
  if (d === 0) return 'today';
  if (d === 1) return '1 day ago';
  if (d < 60) return `${d} days ago`;
  const m = Math.round(d / 30);
  return m < 24 ? `${m} months ago` : `${Math.round(d / 365)} years ago`;
}

function secs(ms: number): string {
  return ms < 100 ? 'under 0.1s' : `${(ms / 1000).toFixed(1)}s`;
}

function grade(problems: number, total: number): CheckupStatus {
  if (problems === 0) return 'good';
  return problems >= Math.max(2, Math.ceil(total / 2)) ? 'gap' : 'mixed';
}

interface Built {
  area: CheckupArea;
  pros: string[];
  cons: string[];
}

const PLACES_SOURCE = 'Google Maps, via the Google Places API';

function notChecked(id: CheckupArea['id'], label: string, reason: string, source: string, method: string, limitation: string): Built {
  return { area: { id, label, status: 'not_checked', line: `Not checked: ${reason}.`, facts: [], source, method, checkedAt: null, limitation }, pros: [], cons: [] };
}

function mapsArea(p: Prospect, g: PlacesReading | null): Built {
  const method = `Looked up "${g?.query ?? [p.company, p.city].filter(Boolean).join(' ')}"${g?.localQuery ? `, then searched "${g.localQuery}" and noted where the profile appeared` : ''}.`;
  const limitation = 'One search, from Google\'s default location for the query. Map results change by where the customer stands; the full checkup maps positions across the service area.';
  if (!g || g.status === 'unavailable' || g.status === 'error') return notChecked('maps', 'Google Maps', g?.reason ?? 'research has not run yet', PLACES_SOURCE, method, limitation);
  if (g.status === 'no_match')
    return {
      area: { id: 'maps', label: 'Google Maps', status: 'gap', line: `No Google Business Profile came up for "${g.query}".`, facts: [{ label: 'Business Profile found', value: 'No', ok: false }], source: PLACES_SOURCE, method, checkedAt: g.checkedAt ?? null, limitation },
      pros: [],
      cons: [`No Google Business Profile came up when we looked up ${p.company}.`],
    };
  const facts: CheckupArea['facts'] = [{ label: 'Business Profile found', value: 'Yes', ok: true }];
  const pros: string[] = [];
  const cons: string[] = [];
  let problems = 0;
  if (g.category) facts.push({ label: 'Primary category', value: g.category, ok: null });
  facts.push({ label: 'Hours listed', value: g.hoursListed ? 'Yes' : 'No', ok: !!g.hoursListed });
  if (!g.hoursListed) {
    problems++;
    cons.push('The Google Business Profile shows no opening hours.');
  }
  const photos = g.photoCount ?? 0;
  facts.push({ label: 'Photos', value: photos >= 10 ? '10 or more' : String(photos), ok: photos >= 5 });
  if (photos < 5) {
    problems++;
    cons.push(`The Business Profile has ${photos === 0 ? 'no photos' : `only ${photos} photo${photos === 1 ? '' : 's'}`}.`);
  }
  if (g.businessStatus && g.businessStatus !== 'OPERATIONAL') {
    problems += 2;
    facts.push({ label: 'Status on Google', value: g.businessStatus.replace(/_/g, ' ').toLowerCase(), ok: false });
    cons.push(`Google lists the business as ${g.businessStatus.replace(/_/g, ' ').toLowerCase()}.`);
  }
  let line: string;
  if (g.localStatus === 'ok' && g.localQuery) {
    const rank = g.localRank ?? null;
    facts.push({ label: `Position for "${g.localQuery}"`, value: rank ? `#${rank} of ${g.localResults}` : `Not in the top ${g.localResults}`, ok: rank !== null && rank <= 3 });
    if (rank !== null && rank <= 3) {
      pros.push(`Shows up #${rank} on Google Maps for "${g.localQuery}".`);
      line = `#${rank} on Google Maps for "${g.localQuery}".`;
    } else if (rank !== null) {
      problems++;
      cons.unshift(`Shows up #${rank} for "${g.localQuery}", below the top three most callers pick from.`);
      line = `#${rank} on Google Maps for "${g.localQuery}", below the top three.`;
    } else {
      problems += 2;
      cons.unshift(`Did not show up in the top ${g.localResults} on Google Maps for "${g.localQuery}".`);
      line = `Not in the top ${g.localResults} on Google Maps for "${g.localQuery}".`;
    }
  } else {
    line = g.hoursListed && photos >= 5 ? 'Business Profile found, with hours and photos.' : `Business Profile found, but ${!g.hoursListed ? 'no hours listed' : `only ${photos} photo${photos === 1 ? '' : 's'}`}.`;
    if (g.localQuery || g.localReason) facts.push({ label: 'Local search position', value: `Not checked (${g.localReason ?? 'skipped'})`, ok: null });
  }
  if (g.hoursListed && photos >= 5) pros.push('The Business Profile has hours and photos filled in.');
  return { area: { id: 'maps', label: 'Google Maps', status: grade(problems, 6), line, facts, source: PLACES_SOURCE, method, checkedAt: g.checkedAt ?? null, limitation }, pros, cons };
}

function reviewsArea(g: PlacesReading | null): Built {
  const method = 'Read the rating, the review total and the reviews Google returns with the Business Profile.';
  const limitation = 'Google returns up to 5 reviews per lookup, picked by relevance, so "newest" means the newest of that sample. Owner replies are not available from Google\'s API; the full checkup reads them.';
  if (!g || g.status !== 'ok') return notChecked('reviews', 'Reviews', g?.status === 'no_match' ? 'no Google Business Profile to read reviews from' : g?.reason ?? 'research has not run yet', PLACES_SOURCE, method, limitation);
  const count = g.reviewCount ?? 0;
  const rating = g.rating ?? null;
  const facts: CheckupArea['facts'] = [
    { label: 'Google rating', value: rating !== null ? `${rating.toFixed(1)} of 5` : 'None yet', ok: rating !== null ? rating >= 4.5 : false },
    { label: 'Total reviews', value: String(count), ok: count >= 50 },
  ];
  const pros: string[] = [];
  const cons: string[] = [];
  let problems = 0;
  if (rating === null || count === 0) {
    problems += 2;
    cons.push('No Google reviews yet.');
  } else {
    if (rating >= 4.5) pros.push(`${rating.toFixed(1)} stars on Google.`);
    else {
      problems += rating < 4 ? 2 : 1;
      cons.push(`${rating.toFixed(1)} stars on Google, below the 4.5 most customers filter for.`);
    }
    if (count >= 50) pros.push(`${count} Google reviews, enough for customers to trust the rating.`);
    else {
      problems += count < 10 ? 2 : 1;
      cons.push(`Only ${count} Google review${count === 1 ? '' : 's'}.`);
    }
  }
  const checked = g.checkedAt ?? Date.now();
  if (g.newestReviewAt) {
    const age = (checked - g.newestReviewAt) / DAY;
    facts.push({ label: 'Newest review in sample', value: ago(g.newestReviewAt, checked), ok: age <= 60 });
    if (age > 90) {
      problems++;
      cons.push(`The newest review we saw is from ${ago(g.newestReviewAt, checked)}.`);
    } else if (age <= 30) pros.push(`A new review came in ${ago(g.newestReviewAt, checked)}.`);
  }
  if (g.reviewSample) facts.push({ label: '1 to 3 stars in sample', value: `${g.lowInSample ?? 0} of ${g.reviewSample}`, ok: (g.lowInSample ?? 0) === 0 });
  const line = rating !== null && count ? `${rating.toFixed(1)} stars from ${count} Google review${count === 1 ? '' : 's'}${g.newestReviewAt ? `, newest we saw ${ago(g.newestReviewAt, checked)}` : ''}.` : 'No Google reviews yet.';
  return { area: { id: 'reviews', label: 'Reviews', status: grade(problems, 3), line, facts, source: PLACES_SOURCE, method, checkedAt: g.checkedAt ?? null, limitation }, pros, cons };
}

function websiteArea(p: Prospect, scan: SiteScan | null): Built {
  const method = 'Loaded the homepage, robots.txt, llms.txt and sitemap.xml with plain GET requests, the way a crawler would.';
  const limitation = 'One page load from a data center, not a phone on cellular. The full checkup tests key pages on a real phone.';
  const source = p.domain ?? 'the website';
  if (!p.url) return notChecked('website', 'Website', 'no website on file', source, method, limitation);
  if (!scan) return notChecked('website', 'Website', 'research has not run yet', source, method, limitation);
  if (scan.status !== 'ok') {
    return {
      area: { id: 'website', label: 'Website', status: 'gap', line: `The site did not load for us (${scan.error ?? 'error'}).`, facts: [{ label: 'Loads', value: 'No', ok: false }], source, method, checkedAt: scan.scannedAt, limitation },
      pros: [],
      cons: [`${p.domain ?? 'The site'} did not load when we checked (${scan.error ?? 'error'}).`],
    };
  }
  const facts: CheckupArea['facts'] = [];
  const pros: string[] = [];
  const cons: string[] = [];
  let problems = 0;
  const ms = scan.responseMs ?? 0;
  facts.push({ label: 'First response', value: `${secs(ms)}`, ok: ms <= 1500 });
  if (ms > 2500) {
    problems++;
    cons.push(`The homepage took ${secs(ms)} to start loading.`);
  } else if (ms <= 1500) pros.push(`The homepage starts loading in ${secs(ms)}.`);
  facts.push({ label: 'HTTPS', value: scan.https ? 'Yes' : 'No', ok: !!scan.https });
  if (!scan.https) {
    problems++;
    cons.push('The site does not load over HTTPS, so browsers mark it "Not secure".');
  }
  facts.push({ label: 'Tap-to-call link', value: scan.phoneLinks ? 'Yes' : 'No', ok: scan.phoneLinks > 0 });
  if (!scan.phoneLinks) {
    problems++;
    cons.push('No tap-to-call link, so phone visitors have to copy the number by hand.');
  } else pros.push('Phone visitors can call with one tap.');
  if (scan.viewport !== undefined) {
    facts.push({ label: 'Built for phones', value: scan.viewport ? 'Yes' : 'No', ok: scan.viewport });
    if (!scan.viewport) {
      problems++;
      cons.push('The homepage has no mobile viewport tag, so it may render zoomed out on phones.');
    }
  }
  const city = (p.city ?? '').split(',')[0].trim().toLowerCase();
  if (city) {
    const says = `${scan.title ?? ''} ${scan.h1 ?? ''} ${scan.description ?? ''}`.toLowerCase().includes(city);
    facts.push({ label: `Says "${p.city!.split(',')[0].trim()}" up top`, value: says ? 'Yes' : 'No', ok: says });
    if (!says) {
      problems++;
      cons.push(`The page title and headline never say ${p.city!.split(',')[0].trim()}, so search has to guess where you work.`);
    }
  }
  facts.push({ label: 'Business markup (JSON-LD)', value: scan.jsonLdBlocks ? scan.jsonLdTypes.slice(0, 2).join(', ') || 'Yes' : 'None', ok: scan.jsonLdBlocks > 0 && !scan.jsonLdErrors });
  if (!scan.jsonLdBlocks) {
    problems++;
    cons.push('No structured business data for Google and AI assistants to read.');
  }
  const line = cons.length ? cons[0] : `Loads in ${secs(ms)} over HTTPS, with tap-to-call and business markup.`;
  return { area: { id: 'website', label: 'Website', status: grade(problems, 6), line, facts, source, method, checkedAt: scan.scannedAt, limitation }, pros, cons };
}

function listingsArea(p: Prospect, scan: SiteScan | null, g: PlacesReading | null): Built {
  const method = 'Compared the phone number and website on the Google Business Profile with what the website itself publishes.';
  const limitation = 'Google and the website only. Yelp, Apple Maps, Bing, Facebook and industry directories are compared in the full checkup.';
  const source = `${PLACES_SOURCE}, and ${p.domain ?? 'the website'}`;
  if (!g || g.status !== 'ok') return notChecked('listings', 'Listings', g?.status === 'no_match' ? 'no Google Business Profile to compare with the site' : g?.reason ?? 'research has not run yet', source, method, limitation);
  const facts: CheckupArea['facts'] = [];
  const pros: string[] = [];
  const cons: string[] = [];
  let problems = 0;
  const gd = g.website ? domainOf(g.website) : null;
  const linkOk = !!gd && !!p.domain && (gd === p.domain || gd.endsWith(`.${p.domain}`) || p.domain.endsWith(`.${gd}`));
  facts.push({ label: 'Google profile links to the site', value: gd ? (linkOk ? 'Yes' : `Links to ${gd}`) : 'No website listed', ok: linkOk });
  if (!linkOk) {
    problems++;
    cons.push(gd ? `The Google profile links to ${gd}, not ${p.domain}.` : 'The Google profile lists no website.');
  }
  const gp = g.phone ? phoneKey(g.phone) : null;
  const sitePhones = scan?.status === 'ok' ? scan.phones ?? [] : [];
  if (!gp) {
    problems++;
    facts.push({ label: 'Phone on Google', value: 'None listed', ok: false });
    cons.push('The Google profile shows no phone number.');
  } else if (scan?.status !== 'ok') {
    facts.push({ label: 'Phone on Google and site match', value: 'Site not readable', ok: null });
  } else if (!sitePhones.length) {
    facts.push({ label: 'Phone on Google and site match', value: 'No number found on the site to compare', ok: null });
  } else if (sitePhones.includes(gp)) {
    facts.push({ label: 'Phone on Google and site match', value: 'Yes', ok: true });
    pros.push('Google and the website show the same phone number.');
  } else {
    problems += 2;
    facts.push({ label: 'Phone on Google and site match', value: `No: Google shows ${g.phone}`, ok: false });
    cons.push(`Google shows ${g.phone}, a different number from the one on the website.`);
  }
  if (linkOk && !cons.length && !pros.length) pros.push('The Google profile points to the right website.');
  const line = cons[0] ?? (pros.length ? 'Google and the website agree on the phone number and the web address.' : 'The Google profile points to the right website.');
  return { area: { id: 'listings', label: 'Listings', status: grade(problems, 2), line, facts, source, method, checkedAt: g.checkedAt ?? null, limitation }, pros, cons };
}

function aiArea(p: Prospect, engines: EngineReading[]): Built {
  const ok = engines.filter((e) => e.status === 'ok');
  const method = 'Asked each assistant, live with web search on, what it knows about the business and who it recommends for the trade in the city.';
  const limitation = 'One answer per assistant on the date shown. Answers vary by wording, account and day.';
  const source = ok.map((e) => e.label).join(', ') || engines.map((e) => e.label).join(', ') || 'Configured AI engines';
  if (!ok.length) return notChecked('ai', 'AI search', engines.find((e) => e.reason)?.reason ?? 'no assistants were asked for this room', source, method, limitation);
  const asked = ok.filter((e) => e.mentioned !== undefined);
  const named = asked.filter((e) => e.mentioned);
  const citing = ok.filter((e) => e.citesDomain);
  const facts: CheckupArea['facts'] = [];
  const pros: string[] = [];
  const cons: string[] = [];
  let problems = 0;
  const q = p.category ? `${p.category}${p.city ? ` in ${p.city}` : ''}` : null;
  if (asked.length) {
    facts.push({ label: q ? `Named for "${q}"` : 'Named in category answers', value: `${named.length} of ${asked.length}`, ok: named.length > 0 });
    if (!named.length) {
      problems += 2;
      cons.push(`None of the ${asked.length} AI assistants we asked named ${p.company}${q ? ` for "${q}"` : ''}.`);
    } else if (named.length < asked.length) {
      problems++;
      pros.push(`${list(named.map((e) => e.label))} name${named.length === 1 ? 's' : ''} ${p.company}${q ? ` for "${q}"` : ''}.`);
      cons.push(`${list(asked.filter((e) => !e.mentioned).map((e) => e.label))} left ${p.company} out.`);
    } else pros.push(`Every AI assistant we asked named ${p.company}${q ? ` for "${q}"` : ''}.`);
  }
  facts.push({ label: `Cites ${p.domain ?? 'the site'}`, value: `${citing.length} of ${ok.length}`, ok: citing.length > 0 });
  if (!citing.length) {
    problems++;
    cons.push(`No assistant cited ${p.domain ?? 'the website'}; they lean on other sites to describe the business.`);
  }
  const line = asked.length ? `Named by ${named.length} of ${asked.length} AI assistants${q ? ` for "${q}"` : ''}${citing.length ? `, ${citing.length} cite${citing.length === 1 ? 's' : ''} the site` : ', none cite the site'}.` : `${citing.length} of ${ok.length} assistants cite ${p.domain ?? 'the site'}.`;
  return { area: { id: 'ai', label: 'AI search', status: grade(problems, 3), line, facts, source, method, checkedAt: Math.max(...ok.map((e) => e.probedAt ?? 0)) || null, limitation }, pros, cons };
}

function socialArea(p: Prospect, scan: SiteScan | null): Built {
  const method = 'Read the social links on the homepage and in its business markup.';
  const limitation = 'We did not open the social profiles themselves, so posting activity and followers are checked in the full checkup, along with ad presence.';
  const source = p.domain ?? 'the website';
  if (!scan || scan.status !== 'ok') return notChecked('social', 'Social', 'the website could not be read for social links', source, method, limitation);
  const found = socialPlatforms(scan);
  const facts: CheckupArea['facts'] = [{ label: 'Profiles linked from the site', value: found.length ? found.join(', ') : 'None', ok: found.length > 0 }];
  if (found.length >= 2)
    return { area: { id: 'social', label: 'Social', status: 'good', line: `The site links to ${list(found)}.`, facts, source, method, checkedAt: scan.scannedAt, limitation }, pros: [`The site links to ${list(found)}.`], cons: [] };
  if (found.length === 1)
    return {
      area: { id: 'social', label: 'Social', status: 'mixed', line: `The site links to ${found[0]} only.`, facts, source, method, checkedAt: scan.scannedAt, limitation },
      pros: [],
      cons: [`The site links to ${found[0]} only. Customers check Facebook, Instagram or Nextdoor for recent work.`],
    };
  return {
    area: { id: 'social', label: 'Social', status: 'gap', line: 'No social profiles are linked from the site.', facts, source, method, checkedAt: scan.scannedAt, limitation },
    pros: [],
    cons: ['No social profiles are linked from the site, so customers cannot see recent work.'],
  };
}

export function buildCheckup(p: Prospect, scan: SiteScan | null, engines: EngineReading[], places: PlacesReading | null): CheckupReport {
  const built = [mapsArea(p, places), websiteArea(p, scan), reviewsArea(places), listingsArea(p, scan, places), aiArea(p, engines), socialArea(p, scan)];
  const take = (pick: (b: Built) => string[], n: number) => {
    const out: string[] = [];
    for (let i = 0; out.length < n && i < 3; i++) for (const b of built) if (pick(b)[i] && out.length < n) out.push(pick(b)[i]);
    return out;
  };
  return { areas: built.map((b) => b.area), working: take((b) => b.pros, 6), broken: take((b) => b.cons, 6) };
}

export function checkupSnapshot(r: CheckupReport | undefined | null): Array<{ label: string; status: CheckupStatus; line: string }> | undefined {
  if (!r?.areas?.length) return undefined;
  return r.areas.map((a) => ({ label: a.label, status: a.status, line: a.line }));
}

export function checkupScore(r: CheckupReport): { good: number; mixed: number; gap: number; notChecked: number } {
  const n = (s: CheckupStatus) => r.areas.filter((a) => a.status === s).length;
  return { good: n('good'), mixed: n('mixed'), gap: n('gap'), notChecked: n('not_checked') };
}

/** Quick wins from the Maps, reviews and listings readings, written as steps the owner controls. */
export function placesFixes(p: Prospect, g: PlacesReading | null, scan: SiteScan | null): Array<{ headline: string; fix: Fix }> {
  if (!g) return [];
  const out: Array<{ headline: string; fix: Fix }> = [];
  if (g.status === 'no_match') {
    out.push({
      headline: `We looked up ${p.company}${p.city ? ` in ${p.city}` : ''} on Google and no Business Profile came up.`,
      fix: { title: 'Claim and complete the Google Business Profile', why: 'Most local calls start from the map. Without a verified profile the business is not on it.', steps: ['Search for the business on Google Maps and claim it, or create it at business.google.com', 'Set the main category, hours, phone and website', 'Add 10 real photos of the team and the work'], effort: 'M' },
    });
    return out;
  }
  if (g.status !== 'ok') return out;
  const gp = g.phone ? phoneKey(g.phone) : null;
  const sitePhones = scan?.status === 'ok' ? scan.phones ?? [] : [];
  if (gp && sitePhones.length && !sitePhones.includes(gp))
    out.push({
      headline: `Google lists ${g.phone} for ${p.company}, a different number from the one on the website.`,
      fix: { title: 'Use one phone number everywhere', why: 'When Google and the site disagree, some callers dial the wrong number and assistants repeat whichever they saw first.', steps: ['Pick the number that rings the office', 'Update the Google Business Profile and the site header the same day', 'Put the same number in the JSON-LD telephone field'], effort: 'S' },
    });
  if (g.localStatus === 'ok' && g.localQuery && (g.localRank === null || (g.localRank ?? 0) > 3))
    out.push({
      headline: g.localRank ? `${p.company} shows up #${g.localRank} on Google Maps for "${g.localQuery}", below the top three.` : `${p.company} did not show up in the top ${g.localResults} on Google Maps for "${g.localQuery}".`,
      fix: { title: 'Strengthen the Maps profile for your main service', why: 'Google ranks profiles that clearly match the search, are close by and look active.', steps: [`Set the primary category to match "${p.category ?? 'your main service'}" exactly`, 'List every service and the towns you serve in the profile', 'Post a photo of a finished job each week'], effort: 'M' },
    });
  if (!g.hoursListed)
    out.push({ headline: `The Google Business Profile for ${p.company} shows no opening hours.`, fix: { title: 'Add hours to the Business Profile', why: 'Google hides or demotes profiles that may be closed, and callers skip them.', steps: ['Add regular hours in the Business Profile', 'Add holiday hours before each holiday', 'Match the hours on the website'], effort: 'S' } });
  const count = g.reviewCount ?? 0;
  const stale = g.newestReviewAt && g.checkedAt ? (g.checkedAt - g.newestReviewAt) / DAY > 90 : false;
  if (count < 25 || stale)
    out.push({
      headline: count < 25 ? `${p.company} has ${count} Google review${count === 1 ? '' : 's'}, fewer than most competitors customers compare it with.` : `The newest Google review we saw for ${p.company} is more than three months old.`,
      fix: { title: 'Ask every finished job for a review', why: 'Recent reviews are what new customers read right before they call, and Google weighs them for Maps.', steps: ['Make a short review link from the Business Profile', 'Have the tech or owner ask in person when the job is done and text the link from their own phone', 'Reply to every review, good or bad, within two days'], effort: 'S' },
    });
  if ((g.photoCount ?? 0) < 5)
    out.push({ headline: `The Google Business Profile for ${p.company} has ${g.photoCount ? `only ${g.photoCount}` : 'no'} photo${g.photoCount === 1 ? '' : 's'}.`, fix: { title: 'Add real photos to the profile', why: 'Profiles with photos of the team and real jobs get more calls than ones without.', steps: ['Add 10 photos: storefront or truck, team, and finished jobs', 'Add one new job photo each week'], effort: 'S' } });
  return out;
}
