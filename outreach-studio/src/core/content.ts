// Builds the Specimen content, the JSON-LD patch, the Markdown brief and default email copy,
// from Claude synthesis when available and from deterministic templates otherwise.
import type { Brand, EmailCopy, EngineReading, Fix, Offer, Prospect, SiteScan, SpecimenContent } from './types.ts';
import type { Synthesis } from './ai.ts';
import { ENGINE_LABELS, ENGINE_ORDER } from './ai.ts';
import { deepFixDashes, firstName } from './util.ts';

export function buildJsonLd(
  p: Pick<Prospect, 'company' | 'url' | 'domain' | 'category' | 'city'>,
  brand: Brand,
  offer: Offer,
  scan: SiteScan | null,
  entity?: Synthesis['entity'],
): string {
  const origin = (() => {
    try {
      return new URL(scan?.finalUrl ?? p.url ?? `https://${p.domain}`).origin;
    } catch {
      return p.domain ? `https://${p.domain}` : 'https://example.com';
    }
  })();
  const sameAs = [...new Set([...(scan?.sameAs ?? []), ...(scan?.socialLinks ?? [])])].slice(0, 8);
  const org: Record<string, unknown> = {
    '@type': 'LocalBusiness',
    '@id': `${origin}/#organization`,
    name: p.company,
    url: `${origin}/`,
  };
  const description = entity?.description || scan?.description;
  if (description) org.description = description;
  if (entity?.knowsAbout?.length) org.knowsAbout = entity.knowsAbout.slice(0, 8);
  if (p.city) org.areaServed = { '@type': 'City', name: p.city };
  if (sameAs.length) org.sameAs = sameAs;
  if (scan?.ogImage) org.logo = scan.ogImage;
  const graph: Array<Record<string, unknown>> = [
    org,
    {
      '@type': 'WebSite',
      '@id': `${origin}/#website`,
      url: `${origin}/`,
      name: p.company,
      publisher: { '@id': `${origin}/#organization` },
      ...(scan?.lang ? { inLanguage: scan.lang } : {}),
    },
  ];
  const services = entity?.services?.length ? entity.services : p.category ? [p.category] : [];
  services.slice(0, 5).forEach((name, i) => {
    graph.push({
      '@type': 'Service',
      '@id': `${origin}/#service-${i + 1}`,
      name,
      provider: { '@id': `${origin}/#organization` },
      ...(entity?.audience ? { audience: { '@type': 'Audience', audienceType: entity.audience } } : {}),
      ...(p.city ? { areaServed: { '@type': 'City', name: p.city } } : {}),
    });
  });
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }, null, 2);
}

function blockedBots(scan: SiteScan | null): string[] {
  return (scan?.robots.aiBots ?? []).filter((b) => b.access === 'blocked' && !/training/i.test(b.purpose)).map((b) => b.bot);
}

export function templateFindings(p: Prospect, scan: SiteScan | null, engines: EngineReading[]): { headline: string; primary: Fix; next: Fix[] } {
  const dom = p.domain ?? 'the site';
  const blocked = blockedBots(scan);
  const fixes: Array<{ headline: string; fix: Fix }> = [];
  if (scan?.status === 'ok') {
    if (blocked.length)
      fixes.push({
        headline: `robots.txt on ${dom} blocks ${blocked.slice(0, 2).join(' and ')}, the crawlers that fetch pages for AI answers.`,
        fix: {
          title: 'Let answer-engine crawlers read the site',
          why: `${blocked.join(', ')} cannot fetch pages, so assistants describe ${p.company} from third-party sources instead.`,
          steps: [`Add explicit Allow rules for ${blocked.join(', ')} in robots.txt`, 'Keep training crawlers (GPTBot, ClaudeBot, CCBot) as a separate business decision', 'Re-test with each bot user agent after deploy'],
          effort: 'S',
        },
      });
    if (!scan.jsonLdBlocks)
      fixes.push({
        headline: `${dom} publishes no structured data, so assistants have to infer what ${p.company} is from page copy.`,
        fix: {
          title: 'Ship a LocalBusiness and Service @graph',
          why: 'A single JSON-LD graph gives Google and every assistant the same name, services, service area and official profiles to anchor on.',
          steps: ['Paste the JSON-LD patch from this room into the site head', 'Match the name and phone to the Google Business Profile exactly', 'Validate with the Schema.org validator'],
          effort: 'S',
        },
      });
    else if (!scan.jsonLdTypes.some((t) => /Organization|LocalBusiness|Corporation/i.test(t)))
      fixes.push({
        headline: `${dom} has structured data (${scan.jsonLdTypes.slice(0, 3).join(', ') || 'unknown types'}) but no LocalBusiness entity tying it together.`,
        fix: {
          title: 'Anchor the existing markup to one LocalBusiness entity',
          why: 'Without a LocalBusiness node, engines cannot connect the site, its services, service area and profiles into one business.',
          steps: ['Add the LocalBusiness node from the patch with a stable @id', 'Point existing nodes at it with publisher or provider', 'Validate and re-crawl'],
          effort: 'S',
        },
      });
    if (!scan.phoneLinks)
      fixes.push({
        headline: `${dom} has no tap-to-call link, so a customer on a phone has to copy the number by hand.`,
        fix: { title: 'Make calling one tap', why: 'Most local service searches happen on a phone, and every extra step loses calls.', steps: ['Wrap the phone number in a tel: link in the header', 'Repeat it above the fold on service pages', 'Use the same number as the Google Business Profile'], effort: 'S' },
      });
    if ((scan.responseMs ?? 0) > 2500)
      fixes.push({
        headline: `${dom} took ${((scan.responseMs ?? 0) / 1000).toFixed(1)}s to answer the first request, before anything drew on screen.`,
        fix: { title: 'Cut the first response time', why: 'A slow first byte delays everything on a phone connection and loses impatient callers.', steps: ['Turn on page caching at the host or CDN', 'Check for slow plugins on the homepage', 'Re-test from a phone on cellular'], effort: 'M' },
      });
    if (scan.jsonLdErrors)
      fixes.push({
        headline: `${scan.jsonLdErrors} JSON-LD block${scan.jsonLdErrors > 1 ? 's' : ''} on ${dom} fail${scan.jsonLdErrors > 1 ? '' : 's'} to parse, so engines skip them.`,
        fix: { title: 'Repair broken JSON-LD', why: 'Invalid JSON is ignored entirely by parsers.', steps: ['Run each block through a JSON validator', 'Fix trailing commas and unescaped quotes', 'Add a build-time check'], effort: 'S' },
      });
    if (!scan.llmsTxt)
      fixes.push({
        headline: `${dom} has no llms.txt summary for AI agents.`,
        fix: { title: 'Publish a short llms.txt', why: 'A plain-text map of key pages helps agents and assistants find the canonical answers.', steps: ['List the 5 to 10 pages that answer what the business does and where', 'Serve it at /llms.txt', 'Link the same pages from the footer'], effort: 'S' },
      });
  }
  const uncited = engines.filter((e) => e.status === 'ok' && !e.citesDomain).map((e) => e.label);
  if (uncited.length)
    fixes.push({
      headline: `${uncited.slice(0, 2).join(' and ')} describe${uncited.length === 1 ? 's' : ''} ${p.company} without citing ${dom}.`,
      fix: {
        title: 'Give engines a page worth citing',
        why: 'When answers cite third parties instead of the company site, the company does not control how it is framed.',
        steps: ['Publish one plain page per core service that names the service area', 'Link them from the homepage and the LocalBusiness JSON-LD', 'Keep the Google Business Profile and main listings on the same name, phone and hours'],
        effort: 'M',
      },
    });
  const notMentioned = engines.filter((e) => e.status === 'ok' && e.mentioned === false).map((e) => e.label);
  if (notMentioned.length && p.category)
    fixes.unshift({
      headline: `${notMentioned.slice(0, 2).join(' and ')} left ${p.company} off ${notMentioned.length > 1 ? 'their' : 'its'} answer for "${p.category}${p.city ? ` in ${p.city}` : ''}".`,
      fix: {
        title: 'Close the category gap',
        why: 'Assistants build shortlists from pages and profiles that state the category and place in plain words.',
        steps: [`Say "${p.category}" and the service area in the homepage title and first paragraph`, 'Add Service nodes from the JSON-LD patch', 'Collect reviews and listings that repeat the same category wording'],
        effort: 'M',
      },
    });
  if (!fixes.length)
    fixes.push({
      headline: scan?.status === 'ok' ? `${dom} gets the basics right; the next gains are in how clearly ${p.company} is described as one entity.` : `We could not read ${dom} passively (${scan?.error ?? 'no URL'}), which is also what some AI crawlers will see.`,
      fix: {
        title: 'Tighten the entity description',
        why: 'Consistent name, category and description across the site and profiles make answers more accurate.',
        steps: ['Align the homepage title, meta description and About page on one sentence', 'Add the JSON-LD patch', 'Match the same sentence on key profiles'],
        effort: 'S',
      },
    });
  return { headline: fixes[0].headline, primary: fixes[0].fix, next: fixes.slice(1, 4).map((f) => f.fix) };
}

export function defaultCopy(p: Pick<Prospect, 'company' | 'firstName'>, brand: Brand, offer: Offer, headline: string, ttlHours: number): EmailCopy {
  const company = p.company;
  const subjects: Record<string, string[]> = {
    checkup: [`What nearby customers see for ${company}`, `A private checkup for ${company}`, `${company}, from a customer's phone`],
    'ai-answers': [`Who AI recommends instead of ${company}`, `${company} in four AI answers`, `What ChatGPT says about ${company}`],
    'lead-leaks': [`Where ${company}'s site loses calls`, `${company}'s site on a phone`, `A quick website check for ${company}`],
    'one-partner': [`One read on ${company}'s site, search and listings`, `${company}: where the gaps are`, `A first 30 days for ${company}`],
    'safe-workflows': [`Where ${company} leads can slip`, `A lead follow-up check for ${company}`, `${company}: calls that go elsewhere`],
  };
  const list = subjects[offer.id] ?? [`A private brief for ${company}`, `${company}: ${offer.name}`, `Made for ${company}`];
  const senderFirst = firstName(brand.senderName);
  return deepFixDashes({
    t1Subject: list[0],
    t1SubjectVariants: list,
    t1Greeting: `Hi ${firstName(p.firstName)},`,
    t1Opening: `I put ${company} through a few checks this week. ${headline}`,
    t1CardTitle: `${offer.roomTitle} for ${company}`,
    t1CardBody: `A private room with what we found, the sources and a ${offer.deliverables[offer.deliverables.length - 1].toLowerCase()}. No login, no form, nothing to install. It archives itself in ${ttlHours} hours.`,
    t1Context: `I'm ${senderFirst}, founder of ${brand.name} in Atlanta. I build a handful of these each week for local businesses I think will get real use from them.`,
    t1ReplyLead: 'If it is useful, reply with a number:',
    t2Subject: `Re: ${list[0]}`,
    t2Headline: `Archiving the ${company} room in 24 hours`,
    t2Opening: `A short note: the room I made for ${company} archives tomorrow. If you want the files, reply 01 and I will send them, even after it closes.`,
    t2Closing: 'Either way, this is the last note about it unless you write back.',
    t3Subject: `Re: ${list[0]}`,
    t3Body: `Closing the file on ${company}. If the timing is better later, reply any time and I will regenerate the room in a minute with fresh readings.`,
  });
}

export function buildContent(
  p: Prospect,
  brand: Brand,
  offer: Offer,
  scan: SiteScan | null,
  engines: EngineReading[],
  synthesis: Synthesis | null,
  now: number,
): SpecimenContent {
  const ordered = ENGINE_ORDER.map(
    (id) => engines.find((e) => e.engine === id) ?? { engine: id, label: ENGINE_LABELS[id], status: 'unavailable' as const, reason: 'not probed', citations: [] },
  );
  const sources = new Map<string, { url: string; title?: string }>();
  for (const e of ordered) for (const c of e.citations) if (!sources.has(c.url)) sources.set(c.url, c);
  if (synthesis) {
    for (const s of synthesis.engineSummaries) {
      const e = ordered.find((x) => x.engine === s.engine);
      if (e && e.status === 'ok') e.summary = s.summary;
    }
    return deepFixDashes({
      headline: synthesis.headline,
      signalLabel: 'observed',
      summary: synthesis.summary,
      engines: ordered,
      scan,
      primaryFix: synthesis.primaryFix,
      nextFixes: synthesis.nextFixes.slice(0, 4),
      jsonLd: buildJsonLd(p, brand, offer, scan, synthesis.entity),
      boundaries: offer.boundaries,
      sources: [...sources.values()].slice(0, 16),
      generatedBy: 'claude',
      generatedAt: now,
    });
  }
  const t = templateFindings(p, scan, ordered);
  const probed = ordered.filter((e) => e.status === 'ok').length;
  return deepFixDashes({
    headline: t.headline,
    signalLabel: scan?.status === 'ok' || probed ? 'observed' : 'template',
    summary: `${probed ? `${probed} of 4 answer engines were probed live on the date shown.` : 'No answer engines were probed for this room.'} ${scan?.status === 'ok' ? `The site scan read ${p.domain} passively (public pages only).` : 'The site could not be read passively.'}`,
    engines: ordered,
    scan,
    primaryFix: t.primary,
    nextFixes: t.next,
    jsonLd: buildJsonLd(p, brand, offer, scan),
    boundaries: offer.boundaries,
    sources: [...sources.values()].slice(0, 16),
    generatedBy: 'template',
    generatedAt: now,
  });
}

export function buildMarkdown(s: { id: string; company: string; url: string | null; content: SpecimenContent; publishedAt: number }, brand: Brand, offer: Offer): string {
  const c = s.content;
  const date = new Date(s.publishedAt).toISOString().slice(0, 10);
  const lines: string[] = [
    `# ${offer.roomTitle}: ${s.company}`,
    '',
    `Specimen ${s.id} | Prepared by ${brand.name} | ${date}`,
    s.url ? `Site: ${s.url}` : '',
    '',
    '## Observed signal',
    '',
    c.headline,
    '',
    c.summary,
    '',
    '## Answer engine readout',
    '',
  ];
  for (const e of c.engines) {
    if (e.status !== 'ok') {
      lines.push(`### ${e.label}`, '', `Not probed: ${e.reason ?? e.status}.`, '');
      continue;
    }
    lines.push(`### ${e.label}`, '', e.summary ?? e.answerExcerpt ?? '', '');
    lines.push(`- Cites ${s.company}'s own site: ${e.citesDomain ? 'yes' : 'no'}`);
    if (e.mentioned !== undefined) lines.push(`- Named in the unbranded category answer: ${e.mentioned ? 'yes' : 'no'}`);
    lines.push(`- Model: ${e.model ?? 'unknown'}, probed ${e.probedAt ? new Date(e.probedAt).toISOString() : 'n/a'}`);
    lines.push(`- Question: "${e.query}"`, '');
  }
  if (c.scan?.status === 'ok') {
    lines.push('## AI crawler access (robots.txt)', '', '| Crawler | Owner | Purpose | Access |', '| --- | --- | --- | --- |');
    for (const b of c.scan.robots.aiBots) lines.push(`| ${b.bot} | ${b.owner} | ${b.purpose} | ${b.access} |`);
    lines.push('', `Structured data found: ${c.scan.jsonLdTypes.length ? c.scan.jsonLdTypes.join(', ') : 'none'}. llms.txt: ${c.scan.llmsTxt ? 'present' : 'missing'}. Sitemap: ${c.scan.sitemap ? 'present' : 'missing'}.`, '');
  }
  const fix = (f: Fix, n: string) => [`### ${n}. ${f.title} (effort ${f.effort})`, '', f.why, '', ...f.steps.map((st) => `- ${st}`), ''];
  lines.push('## Highest-leverage fix', '', ...fix(c.primaryFix, '1'));
  if (c.nextFixes.length) {
    lines.push('## Next fixes', '');
    c.nextFixes.forEach((f, i) => lines.push(...fix(f, String(i + 2))));
  }
  lines.push('## Schema.org JSON-LD patch', '', '```json', c.jsonLd, '```', '');
  if (c.sources.length) {
    lines.push('## Sources cited by the engines', '');
    for (const src of c.sources) lines.push(`- ${src.title ? `${src.title}: ` : ''}${src.url}`);
    lines.push('');
  }
  lines.push('## Boundaries', '', c.boundaries, '', `Method: public pages read with HTTP GET only; answer engines asked the questions shown, live, on the dates shown. ${c.generatedBy === 'claude' ? 'Summaries written with Claude from those observations.' : 'Summaries generated from templates over those observations.'}`, '');
  return lines.filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n');
}
