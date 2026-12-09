// Records a Demo Data workspace by driving the real Outreach Studio core through a week of sample activity.
// Every company, person and domain here is fictional (.example). No network calls leave this process:
// research, Claude, the other answer engines and Gmail are all answered by the local mock below.
//
//   node --experimental-strip-types --no-warnings demo/snapshot.ts
//
// Writes demo/data.json (API responses the demo page serves) and demo/rooms/*.html (rendered rooms).
import { mkdirSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { OutreachApp } from '../src/core/app.ts';
import { nodeDb } from '../src/core/db.ts';
import { exchangeCode } from '../src/core/gmail.ts';
import type { AppEnv } from '../src/core/types.ts';
import { b64urlDecodeText } from '../src/core/util.ts';

const D = (day: number, h: number, m = 0) => Date.UTC(2026, 11, day, h, m);
const NOW = D(8, 15, 0); // Tue Dec 8 2026, 10:00 in New York

interface Co {
  company: string;
  domain: string;
  email?: string;
  first?: string;
  category: string;
  city: string;
  brand: 'pimento-works';
  offer: string;
  noTel?: boolean;
  desc: string;
  services: string[];
  audience: string;
  jsonLd: boolean;
  blocked: string[];
  llms: boolean;
  alts: string;
  cites: Partial<Record<'claude' | 'chatgpt' | 'perplexity' | 'gemini', boolean>>;
  named: boolean; // appears in the unbranded category answers
  headline: string;
  fix: { title: string; why: string; steps: string[] };
  fit: [number, string[]];
  social?: string[]; // extra social profile URLs linked from the site
  /** Demo Data Google Maps profile, served by the mock Places API. rank is the position in the local search. */
  place?: { rating: number; count: number; newestDays: number; photos: number; hours: boolean; rank: number | null; phone: string };
}

const COS: Co[] = [
  {
    company: 'Larkspur Lawn & Hardscape',
    domain: 'larkspurlawn.example',
    email: 'maya@larkspurlawn.example',
    first: 'Maya',
    category: 'landscaping and hardscape',
    city: 'Atlanta, GA',
    brand: 'pimento-works',
    offer: 'ai-answers',
    desc: 'Larkspur designs and builds patios, retaining walls and low-water landscapes across intown Atlanta.',
    services: ['Patios and walkways', 'Retaining walls', 'Landscape design'],
    audience: 'Homeowners in Virginia-Highland, Morningside and Candler Park',
    jsonLd: false,
    blocked: ['GPTBot', 'OAI-SearchBot', 'ClaudeBot'],
    llms: false,
    alts: 'two larger landscape companies',
    cites: { perplexity: true },
    named: false,
    headline: 'Three of four assistants describe Larkspur from a 2023 directory listing, and its robots.txt blocks the crawlers that would read the current site.',
    fix: { title: 'Unblock OAI-SearchBot and ClaudeBot', why: 'Assistants can only cite pages their search crawler is allowed to read. A security plugin added the block; training crawlers can stay blocked.', steps: ['Allow OAI-SearchBot, ClaudeBot and PerplexityBot in robots.txt', 'Keep GPTBot blocked if you prefer to opt out of training', 'Re-run the check in a week'] },
    fit: [86, ['Clear crawler block on search bots', 'Category answers name two competitors, not Larkspur', 'Spring patio season is when people ask']],
  },
  {
    company: 'Cobalt Electric Co',
    domain: 'cobaltelectric.example',
    email: 'dev@cobaltelectric.example',
    first: 'Dev',
    category: 'residential electrician',
    city: 'Kennesaw, GA',
    brand: 'pimento-works',
    offer: 'lead-leaks',
    noTel: true,
    desc: 'Cobalt Electric handles panel upgrades, EV charger installs and repairs for homes in Cobb County.',
    services: ['Panel upgrades', 'EV charger installation', 'Electrical repair'],
    audience: 'Homeowners in Kennesaw, Acworth and Marietta',
    jsonLd: true,
    blocked: [],
    llms: false,
    alts: 'two franchise electricians',
    cites: { chatgpt: true, gemini: true },
    named: true,
    headline: 'Gemini and ChatGPT name Cobalt for electricians in Kennesaw, but the site has no tap-to-call link and the phone number is an image.',
    fix: { title: 'Make calling one tap', why: 'The people assistants send over are on phones. A number they cannot tap is a call that goes to the next name on the list.', steps: ['Replace the phone image with a tel: link in the header', 'Repeat it above the fold on the EV charger page', 'Use the same number as the Google Business Profile'] },
    fit: [78, ['Already named, the site loses the call', 'One-day fix with a visible payoff']],
  },
  {
    company: 'Northside HVAC',
    domain: 'northside-hvac.example',
    email: 'jo@northside-hvac.example',
    first: 'Jo',
    category: 'HVAC repair',
    city: 'Decatur, GA',
    brand: 'pimento-works',
    offer: 'checkup',
    desc: 'Northside HVAC is a family-run heating and cooling repair company serving Decatur and east Atlanta.',
    services: ['AC repair', 'Furnace repair', 'Maintenance plans'],
    audience: 'Homeowners in Decatur, Avondale Estates and Kirkwood',
    jsonLd: false,
    blocked: [],
    llms: false,
    alts: 'two larger Atlanta chains',
    cites: {},
    named: false,
    headline: 'Asked for HVAC repair near Decatur, all four assistants named larger Atlanta chains. Northside did not appear in any answer.',
    fix: { title: 'Publish a LocalBusiness entity with service area', why: 'Assistants pick local providers they can place on a map and tie to a service list.', steps: ['Paste the HVACBusiness JSON-LD from this room', 'List each neighborhood you serve', 'Match the name and phone to the Google Business Profile exactly'] },
    fit: [81, ['Not named in any local answer', 'Strong reviews to point to', 'Owner answers the phone']],
    social: ['https://www.facebook.com/northsidehvac', 'https://www.instagram.com/northsidehvac'],
    place: { rating: 4.9, count: 127, newestDays: 6, photos: 10, hours: true, rank: 7, phone: '(555) 555-0142' },
  },
  {
    company: 'Brightwater Dental',
    domain: 'brightwaterdental.example',
    email: 'office@brightwaterdental.example',
    first: 'Priya',
    category: 'family dentist',
    city: 'Marietta, GA',
    brand: 'pimento-works',
    offer: 'ai-answers',
    desc: 'Brightwater Dental is a family and cosmetic dental practice in Marietta.',
    services: ['Family dentistry', 'Invisalign', 'Same-day crowns'],
    audience: 'Families in east Cobb County',
    jsonLd: true,
    blocked: ['PerplexityBot'],
    llms: false,
    alts: 'three nearby practices',
    cites: { gemini: true },
    named: true,
    headline: 'Brightwater is named for family dentist in Marietta by two assistants, but Perplexity cannot read the site because robots.txt blocks it.',
    fix: { title: 'Allow PerplexityBot', why: 'A single robots.txt line keeps the practice out of Perplexity answers.', steps: ['Remove the PerplexityBot disallow', 'Keep patient portal paths disallowed for every bot'] },
    fit: [72, ['One-line fix with visible payoff', 'Already named by two assistants']],
  },
  {
    company: 'Halden & Pike Kitchen',
    domain: 'haldenpike.example',
    email: 'sofia@haldenpike.example',
    first: 'Sofia',
    category: 'restaurant',
    city: 'Macon, GA',
    brand: 'pimento-works',
    offer: 'one-partner',
    desc: 'Halden & Pike is a wood-fired Southern kitchen in downtown Macon with a private dining room.',
    services: ['Dinner service', 'Private dining', 'Catering'],
    audience: 'Diners and event planners in Macon',
    jsonLd: false,
    blocked: [],
    llms: false,
    alts: 'two downtown restaurants',
    cites: { claude: true },
    named: false,
    headline: 'Claude lists Halden & Pike for private dining in Macon, the other three give old hours and no catering, and the site and listings disagree on both.',
    fix: { title: 'Put one set of hours and services everywhere', why: 'The site, the Business Profile and two directories each show different hours, so assistants pick one at random.', steps: ['Pick the true hours and services list', 'Update the site, Business Profile, Yelp and Apple Business Connect the same day', 'Ship the Restaurant JSON-LD with openingHours'] },
    fit: [69, ['Facts disagree across four places', 'Owner runs marketing between services']],
  },
  {
    company: 'Fernbank Roofing Co',
    domain: 'fernbankroofing.example',
    email: 'luis@fernbankroofing.example',
    first: 'Luis',
    category: 'roof replacement',
    city: 'Atlanta, GA',
    brand: 'pimento-works',
    offer: 'checkup',
    desc: 'Fernbank Roofing replaces and repairs residential roofs across intown Atlanta.',
    services: ['Roof replacement', 'Storm damage repair', 'Gutters'],
    audience: 'Homeowners inside the Perimeter',
    jsonLd: false,
    blocked: [],
    llms: false,
    alts: 'several storm-chasing outfits',
    cites: {},
    named: false,
    headline: 'Fernbank is not named in any roof replacement answer for Atlanta, and two assistants confuse it with a roofer in Fernbank, Ohio.',
    fix: { title: 'Disambiguate the business name', why: 'Assistants merge businesses with similar names when nothing states the city and service area.', steps: ['Ship the RoofingContractor JSON-LD with address and areaServed', 'Add Atlanta to the site title', 'Link the Google Business Profile with sameAs'] },
    fit: [84, ['Name collision is fixable in a day', 'Storm season starts in March']],
    place: { rating: 4.3, count: 18, newestDays: 140, photos: 2, hours: false, rank: null, phone: '(555) 555-0187' },
  },
  {
    company: 'Meridian Garage Door Co',
    domain: 'meridiangaragedoor.example',
    email: 'grant@meridiangaragedoor.example',
    first: 'Grant',
    category: 'garage door repair',
    city: 'Smyrna, GA',
    brand: 'pimento-works',
    offer: 'safe-workflows',
    desc: 'Meridian repairs and installs residential garage doors and openers in Smyrna and Vinings.',
    services: ['Spring replacement', 'Opener repair', 'New garage doors'],
    audience: 'Homeowners in Smyrna, Vinings and Mableton',
    jsonLd: false,
    blocked: [],
    llms: true,
    alts: 'two national franchises',
    cites: { perplexity: true, claude: true },
    named: true,
    headline: 'Meridian is named by Perplexity and Claude for garage door repair in Smyrna, but ChatGPT and Gemini read an old phone number from a 2021 directory listing.',
    fix: { title: 'Put one phone number everywhere', why: 'A broken spring is an urgent call. An old number in an AI answer is a call that never reaches Meridian.', steps: ['Fix the number on the two old directory listings', 'Ship the LocalBusiness JSON-LD with the current telephone', 'Match the Google Business Profile exactly'] },
    fit: [61, ['Visible in answers already', 'Owner says the site is handled by a nephew']],
  },
  {
    company: 'Summit Ridge Plumbing',
    domain: 'summitridgeplumbing.example',
    email: 'carla@summitridgeplumbing.example',
    first: 'Carla',
    category: 'emergency plumber',
    city: 'Roswell, GA',
    brand: 'pimento-works',
    offer: 'checkup',
    desc: 'Summit Ridge is a 24-hour residential plumbing company in Roswell and Alpharetta.',
    services: ['Emergency plumbing', 'Water heaters', 'Drain cleaning'],
    audience: 'Homeowners in north Fulton County',
    jsonLd: false,
    blocked: ['GPTBot', 'OAI-SearchBot'],
    llms: false,
    alts: 'two franchise plumbers',
    cites: { gemini: true },
    named: false,
    headline: 'ChatGPT cannot read summitridgeplumbing.example because robots.txt blocks OAI-SearchBot, and no assistant names Summit Ridge for emergency plumbing in Roswell.',
    fix: { title: 'Unblock OAI-SearchBot and publish the Plumber entity', why: 'The search crawler block keeps ChatGPT on old third-party listings with the wrong hours.', steps: ['Allow OAI-SearchBot in robots.txt', 'Paste the Plumber JSON-LD with 24-hour openingHours', 'List Roswell, Alpharetta and Milton in areaServed'] },
    fit: [88, ['Hard block on ChatGPT search', 'Emergency service where being named matters most']],
    social: ['https://www.facebook.com/summitridgeplumbing'],
    place: { rating: 4.6, count: 41, newestDays: 20, photos: 6, hours: true, rank: 2, phone: '(555) 555-0142' },
  },
  {
    company: 'Quarry Lane Bakery',
    domain: 'quarrylanebakery.example',
    category: 'wholesale bakery',
    city: 'Athens, GA',
    brand: 'pimento-works',
    offer: 'checkup',
    desc: '',
    services: [],
    audience: '',
    jsonLd: false,
    blocked: [],
    llms: false,
    alts: '',
    cites: {},
    named: false,
    headline: '',
    fix: { title: '', why: '', steps: [] },
    fit: [0, []],
  },
  {
    company: 'Tidewater Pediatric Therapy',
    domain: 'tidewaterpt.example',
    email: 'hello@tidewaterpt.example',
    category: 'pediatric physical therapy',
    city: 'Savannah, GA',
    brand: 'pimento-works',
    offer: 'checkup',
    desc: '',
    services: [],
    audience: '',
    jsonLd: false,
    blocked: [],
    llms: false,
    alts: '',
    cites: {},
    named: false,
    headline: '',
    fix: { title: '', why: '', steps: [] },
    fit: [0, []],
  },
  {
    company: 'Oakhurst Lock & Key',
    domain: 'oakhurstlock.example',
    email: 'ray@oakhurstlock.example',
    first: 'Ray',
    category: 'locksmith',
    city: 'Decatur, GA',
    brand: 'pimento-works',
    offer: 'six-minute',
    desc: '',
    services: [],
    audience: '',
    jsonLd: false,
    blocked: [],
    llms: false,
    alts: '',
    cites: {},
    named: false,
    headline: '',
    fix: { title: '', why: '', steps: [] },
    fit: [0, []],
  },
  {
    company: 'Ponce Pet Grooming',
    domain: 'poncepets.example',
    email: 'ana@poncepets.example',
    first: 'Ana',
    category: 'pet grooming',
    city: 'Atlanta, GA',
    brand: 'pimento-works',
    offer: 'six-minute',
    desc: '',
    services: [],
    audience: '',
    jsonLd: false,
    blocked: [],
    llms: false,
    alts: '',
    cites: {},
    named: false,
    headline: '',
    fix: { title: '', why: '', steps: [] },
    fit: [0, []],
  },
];

const byText = (s: string) => COS.find((c) => s.includes(c.company) || s.includes(c.domain)) ?? COS.find((c) => s.includes(c.category));

function siteHtml(c: Co): string {
  const ld = c.jsonLd ? `<script type="application/ld+json">{"@context":"https://schema.org","@type":"Organization","name":"${c.company}","url":"https://${c.domain}/"}</script>` : '';
  return `<!doctype html><html lang="en"><head><title>${c.company} | ${c.services[0] ?? c.category}</title><meta name="description" content="${c.desc}"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="canonical" href="https://${c.domain}/">${ld}</head><body><h1>${c.services[0] ?? c.company}</h1><a href="https://www.linkedin.com/company/${c.domain.split('.')[0]}">LinkedIn</a>${(c.social ?? []).map((u) => `<a href="${u}">Profile</a>`).join('')}${c.noTel ? '<img src="/phone.png" alt="Call us">' : '<a href="tel:+15555550142">Call</a>'}<p>${(c.desc + ' ').repeat(30)}</p></body></html>`;
}

function robots(c: Co): string {
  return `User-agent: *\nAllow: /\nDisallow: /portal/\n${c.blocked.map((b) => `\nUser-agent: ${b}\nDisallow: /\n`).join('')}`;
}

const ANGLE: Record<string, (c: Co) => string> = {
  claude: (c) => `${c.desc} Sources describe its main services as ${c.services.slice(0, 2).join(' and ').toLowerCase()}. If you are comparing options, ${c.alts} come up most often.`,
  chatgpt: (c) => `${c.company} appears in directory listings as a ${c.category} business in ${c.city}. ${c.cites.chatgpt ? c.desc : 'Its own site was not among the sources I could read, so details come from third-party listings.'} Alternatives: ${c.alts}.`,
  perplexity: (c) => `${c.company} (${c.domain}) is a ${c.category} provider based in ${c.city}. ${c.cites.perplexity ? c.desc : 'Most coverage comes from review sites and older articles.'} Commonly compared with ${c.alts}.`,
  gemini: (c) => `${c.company} is listed as a ${c.category} company in ${c.city}. ${c.desc} For comparison, look at ${c.alts}.`,
};

function cites(c: Co, engine: string): Array<{ url: string; title: string }> {
  const out = [
    { url: `https://directory.example/${c.domain.split('.')[0]}`, title: `${c.company} listing` },
    { url: `https://reviews.example/${c.domain.split('.')[0]}`, title: `${c.company} reviews` },
  ];
  if (c.cites[engine as keyof Co['cites']]) out.unshift({ url: `https://${c.domain}/`, title: c.company });
  return out;
}

function categoryAnswer(c: Co): string {
  const names = c.named ? [`${c.company}`, 'a larger regional provider', 'a national chain'] : ['a larger regional provider', 'a national chain', 'a well-reviewed competitor'];
  return `Here are options for ${c.category} near ${c.city}: ${names.map((n, i) => `${i + 1}. ${n}`).join(' ')}`;
}

function placeFixes(c: Co): Array<Record<string, unknown>> {
  const g = c.place;
  if (!g) return [];
  const out: Array<Record<string, unknown>> = [];
  if (g.rank === null || g.rank > 3)
    out.push({ title: `Strengthen the Maps profile for ${c.category}`, why: `${c.company} ${g.rank ? `shows up #${g.rank}` : 'is not in the top 20'} for "${c.category} in ${c.city}". Google ranks profiles that clearly match the search and look active.`, steps: [`Set the primary category to match "${c.category}" exactly`, 'List every service and the towns you serve in the profile', 'Post a photo of a finished job each week'], effort: 'M' });
  if (g.phone !== '(555) 555-0142') out.push({ title: 'Use one phone number everywhere', why: `Google lists ${g.phone}; the website shows a different number.`, steps: ['Pick the number that rings the office', 'Update the Business Profile and the site header the same day'], effort: 'S' });
  if (g.count < 25 || g.newestDays > 90) out.push({ title: 'Ask every finished job for a review', why: `${g.count} reviews, the newest ${g.newestDays} days old. New customers read recent reviews right before they call.`, steps: ['Make a short review link from the Business Profile', 'Ask in person when the job is done and text the link from your own phone', 'Reply to every review within two days'], effort: 'S' });
  if (!g.hours || g.photos < 5) out.push({ title: 'Add hours and photos to the Business Profile', why: 'Profiles without hours look closed, and photos of real jobs get more calls.', steps: ['Add regular and holiday hours', 'Add 10 photos: truck, team and finished jobs'], effort: 'S' });
  return out;
}

function synth(c: Co): Record<string, unknown> {
  const first = c.company.split(' ')[0];
  const checkup = c.offer === 'checkup';
  return {
    headline: c.headline,
    summary: `Four assistants were asked about ${c.company} with web search on, once by name and once by category. ${c.named ? `${first} is named in the category answers.` : `${first} is not named in the category answers.`} The site scan read ${c.domain} passively.`,
    engineSummaries: (['claude', 'chatgpt', 'perplexity', 'gemini'] as const).map((engine) => ({ engine, summary: c.cites[engine] ? `Cites ${c.domain} directly.` : `Relies on third-party listings, not ${c.domain}.` })),
    primaryFix: { ...c.fix, effort: 'S' },
    nextFixes: [
      ...placeFixes(c).slice(0, 2),
      { title: 'Add an llms.txt with your services and service area', why: 'Gives assistants a short, current summary to quote.', steps: ['Publish /llms.txt', 'Link the five pages that matter most'], effort: 'S' },
      { title: 'Match name, address and phone everywhere', why: 'Mismatched listings split the entity.', steps: ['Audit the top five directories', 'Fix the differences'], effort: 'M' },
    ],
    entity: { description: c.desc, knowsAbout: c.services, services: c.services, audience: c.audience },
    email: {
      subjects: checkup ? [`A quick checkup on ${c.company}`, `${c.company}: what customers see before they call`, `What's working for ${c.company}, and what isn't`] : [`How AI assistants describe ${c.company}`, `${c.company} in four AI answers`, `A private readout for ${c.company}`],
      opening: checkup ? `I ran a quick checkup on ${c.company} this week: Google Maps, your website, reviews, listings, AI search and social. ${c.headline}` : `I asked four AI assistants about ${c.company} this week. ${c.headline}`,
      cardBody: `A private room with what each assistant said, the sources it used, and a JSON-LD patch your team can paste in today.`,
      context: `No login and nothing to install. The room archives itself in 72 hours.`,
      followUpOpening: `The ${c.company} room archives tomorrow morning. If the readout was useful, the patch is still there to copy until then.`,
      lastNote: `Closing the file on ${c.company}. If it is ever useful, reply with 01 and I will send the brief.`,
    },
    fit: { score: c.fit[0], reasons: c.fit[1] },
  };
}

const TRIAGE: Array<[RegExp, Record<string, string>]> = [
  [/^01/, { intent: 'interested', summary: 'Asked for the raw brief and the JSON-LD files.', suggestedReply: 'Here are both files, attached. The patch goes in the site head; happy to check it once it is live.' }],
  [/^02/, { intent: 'interested', summary: 'Wants the 15-minute review.', suggestedReply: 'Glad it landed. Here is my calendar; pick any 15 minutes that suits you and I will walk through the room.' }],
  [/^03/, { intent: 'unsubscribe', summary: 'Asked not to be contacted again.', suggestedReply: 'Understood, you will not hear from me again.' }],
  [/^01/, { intent: 'interested', summary: 'Ran four of the six checks and wants the free checkup run for them.', suggestedReply: 'Will do. You will have your private checkup within 2 business days, and I will flag the listings first since that one bugged you.' }],
];

// ---------- mock network ----------

const sent: Array<{ raw: string; threadId?: string }> = [];
const inbox = new Map<string, Record<string, unknown>>();
const history: Array<{ id: string; threadId: string; labelIds: string[] }> = [];
let seq = 0;
const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json' } });

const fetchMock = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
  const body = init?.body ? String(init.body) : input instanceof Request ? await input.text() : '';
  if (url.startsWith('https://cloudflare-dns.com/dns-query')) {
    const u = new URL(url);
    const type = u.searchParams.get('type');
    const name = u.searchParams.get('name') ?? '';
    if (type === 'MX') return json({ Status: 0, Answer: [{ type: 15, data: '1 smtp.google.com.' }] });
    if (type === 'TXT' && name.startsWith('_dmarc')) return json({ Status: 0, Answer: [{ type: 16, data: '"v=DMARC1; p=quarantine"' }] });
    if (type === 'TXT') return json({ Status: 0, Answer: [{ type: 16, data: '"v=spf1 include:_spf.google.com ~all"' }] });
    return json({ Status: 0, Answer: [{ type: 1, data: '93.184.216.34' }] });
  }
  const site = COS.find((c) => url.startsWith(`https://${c.domain}`));
  if (site) {
    const path = new URL(url).pathname;
    if (path === '/' || path === '') {
      await new Promise((r) => setTimeout(r, site.company.startsWith('Fernbank') ? 2900 : 380 + site.company.length * 9));
      return new Response(siteHtml(site), { headers: { 'content-type': 'text/html' } });
    }
    if (path === '/robots.txt') return new Response(robots(site));
    if (path === '/llms.txt') return site.llms ? new Response(`# ${site.company}\n> ${site.desc}\n`) : new Response('not found', { status: 404 });
    if (path === '/sitemap.xml') return new Response('<urlset></urlset>');
    return new Response('not found', { status: 404 });
  }
  if (url === 'https://places.googleapis.com/v1/places:searchText') {
    const q = (JSON.parse(body) as { textQuery: string }).textQuery;
    const mask = new Headers(init?.headers).get('x-goog-fieldmask') ?? '';
    const c = byText(q);
    const id = c ? `demo_${c.domain.split('.')[0]}` : 'demo_none';
    if (mask.includes('places.reviews')) {
      const g = c?.place;
      if (!c || !g) return json({ places: [] });
      const day = 86_400_000;
      return json({
        places: [
          {
            id,
            displayName: { text: c.company },
            formattedAddress: `100 Main St, ${c.city} 30000`,
            nationalPhoneNumber: g.phone,
            websiteUri: `https://${c.domain}/`,
            googleMapsUri: `https://maps.example/${id}`,
            primaryTypeDisplayName: { text: c.category.replace(/^\w/, (x) => x.toUpperCase()) },
            businessStatus: 'OPERATIONAL',
            regularOpeningHours: g.hours ? { weekdayDescriptions: ['Monday: 7 AM to 7 PM'] } : undefined,
            photos: Array.from({ length: g.photos }, () => ({})),
            rating: g.rating,
            userRatingCount: g.count,
            reviews: [g.newestDays, g.newestDays + 19, g.newestDays + 44, g.newestDays + 80, g.newestDays + 130].map((d, i) => ({ rating: i === 3 && g.rating < 4.5 ? 2 : 5, publishTime: new Date(clock.t - d * day).toISOString() })),
          },
        ],
      });
    }
    const ids = Array.from({ length: 20 }, (_, i) => `demo_rival_${i + 1}`);
    if (c?.place?.rank) ids.splice(c.place.rank - 1, 0, id);
    return json({ places: ids.slice(0, 20).map((x) => ({ id: x, displayName: { text: x } })) });
  }
  if (url.startsWith('https://api.anthropic.com/v1/messages')) {
    const b = JSON.parse(body) as { tools?: unknown[]; system?: string };
    const base = { id: `msg_${++seq}`, type: 'message', role: 'assistant', model: 'claude-opus-5-5', stop_sequence: null, usage: { input_tokens: 2400, output_tokens: 700, server_tool_use: { web_search_requests: 1 } } };
    const c = byText(body)!;
    if (b.tools?.length) {
      const branded = body.includes(c.company);
      const text = branded ? ANGLE.claude(c) : categoryAnswer(c);
      return json({ ...base, stop_reason: 'end_turn', content: [{ type: 'text', text, citations: cites(c, 'claude').map((x) => ({ type: 'web_search_result_location', url: x.url, title: x.title, cited_text: 'x', encrypted_index: 'e' })) }] });
    }
    if (String(b.system ?? '').startsWith('Classify')) {
      const cmd: Record<string, number> = { 'Larkspur Lawn & Hardscape': 0, 'Fernbank Roofing Co': 1, 'Meridian Garage Door Co': 2, 'Oakhurst Lock & Key': 3 };
      const t = TRIAGE[cmd[c.company] ?? 0];
      return json({ ...base, stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(t[1]) }] });
    }
    return json({ ...base, stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(synth(c)) }] });
  }
  if (url.startsWith('https://api.openai.com/v1/responses')) {
    const c = byText(body)!;
    const branded = body.includes(c.company);
    const text = branded ? ANGLE.chatgpt(c) : categoryAnswer(c);
    return json({ output: [{ type: 'message', content: [{ type: 'output_text', text, annotations: cites(c, 'chatgpt').map((x) => ({ type: 'url_citation', url: x.url, title: x.title })) }] }], usage: { input_tokens: 1800, output_tokens: 420 } });
  }
  if (url.startsWith('https://api.perplexity.ai/chat/completions')) {
    const c = byText(body)!;
    const branded = body.includes(c.company);
    return json({ choices: [{ message: { content: branded ? ANGLE.perplexity(c) : categoryAnswer(c) } }], search_results: cites(c, 'perplexity'), usage: { prompt_tokens: 900, completion_tokens: 380, cost: { total_cost: 0.0071 } } });
  }
  if (url.startsWith('https://generativelanguage.googleapis.com/')) {
    const c = byText(body)!;
    const branded = body.includes(c.company);
    return json({ candidates: [{ content: { parts: [{ text: branded ? ANGLE.gemini(c) : categoryAnswer(c) }] }, groundingMetadata: { webSearchQueries: ['q'], groundingChunks: cites(c, 'gemini').map((x) => ({ web: { uri: x.url, title: x.title } })) } }], usageMetadata: { promptTokenCount: 1100, candidatesTokenCount: 360 } });
  }
  if (url === 'https://oauth2.googleapis.com/token') return json({ access_token: 'ya29.demo', expires_in: 3600, refresh_token: 'rt' });
  if (url.startsWith('https://gmail.googleapis.com/gmail/v1/users/me/')) {
    const path = url.slice('https://gmail.googleapis.com/gmail/v1/users/me'.length);
    if (path.startsWith('/messages/send')) {
      const b = JSON.parse(body) as { raw: string; threadId?: string };
      const raw = b64urlDecodeText(b.raw);
      sent.push({ raw, threadId: b.threadId });
      const id = `m${sent.length}`;
      const threadId = b.threadId ?? `th${sent.length}`;
      inbox.set(id, { id, threadId, labelIds: ['SENT'], payload: { headers: [{ name: 'Message-ID', value: raw.match(/^Message-ID: (.+)$/m)?.[1]?.trim() }] } });
      return json({ id, threadId });
    }
    if (path.startsWith('/drafts')) return json({ id: `d${++seq}`, message: { id: `dm${seq}`, threadId: 'thd' } });
    if (path.startsWith('/profile')) return json({ emailAddress: 'outreach@studio.example', historyId: '100' });
    if (path.startsWith('/history')) {
      const out = history.splice(0, history.length);
      return json({ historyId: String(200 + ++seq), history: out.length ? [{ messagesAdded: out.map((message) => ({ message })) }] : [] });
    }
    const mm = path.match(/^\/messages\/([^?]+)/);
    if (mm) return inbox.get(mm[1]) ? json(inbox.get(mm[1])) : json({ error: 'nf' }, 404);
  }
  return new Response('not mocked', { status: 599 });
};

// ---------- drive the app ----------

const clock = { t: Date.UTC(2026, 10, 30, 13) };
const env: AppEnv = {
  STUDIO_BASE_URL: 'https://studio.example',
  ROOM_BASE_URL: 'https://for.example',
  SENDER_EMAIL: 'outreach@studio.example',
  SENDER_NAME: 'Christian Gregory',
  TIMEZONE: 'America/New_York',
  SIGNING_KEY: 'demo-signing-key',
  ANTHROPIC_API_KEY: 'demo',
  OPENAI_API_KEY: 'demo',
  PERPLEXITY_API_KEY: 'demo',
  GEMINI_API_KEY: 'demo',
  GOOGLE_PLACES_API_KEY: 'demo',
  GOOGLE_CLIENT_ID: 'demo',
  GOOGLE_CLIENT_SECRET: 'demo',
  AI_DAILY_BUDGET_USD: '5',
  AI_MONTHLY_BUDGET_USD: '60',
  RESEARCH_RUN_BUDGET_USD: '1',
};
const app = new OutreachApp({ db: nodeDb(new DatabaseSync(':memory:')), env, fetch: fetchMock as never, now: () => clock.t, broadcast: () => {} });
const actor = 'christian@studio.example';

async function call<T = Record<string, unknown>>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('x-os-actor', actor);
  if (init.body) headers.set('content-type', 'application/json');
  const res = await app.handle(new Request(`https://studio.example${path}`, { ...init, headers }));
  const text = await res.text();
  if (!res.ok) throw new Error(`${path} ${res.status} ${text}`);
  return (text.startsWith('{') || text.startsWith('[') ? JSON.parse(text) : text) as T;
}
const post = <T = Record<string, unknown>>(path: string, body: unknown) => call<T>(path, { method: 'POST', body: JSON.stringify(body) });

const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1';
async function visit(slug: string, city: string, opts: { engaged?: number; copy?: boolean; download?: boolean; dwell?: number } = {}) {
  const headers = { 'user-agent': UA, 'accept-language': 'en-US', 'x-os-visit': JSON.stringify({ country: 'US', city, asOrg: 'Comcast Cable' }) };
  await app.handle(new Request(`https://for.example/_room/${slug}`, { headers }));
  const sid = `s${++seq}`;
  const ev = (b: Record<string, unknown>) => app.handle(new Request(`https://for.example/_room/${slug}/event`, { method: 'POST', headers, body: JSON.stringify({ sid, ...b }) }));
  if (opts.engaged) await ev({ type: 'engaged', scroll: opts.engaged });
  if (opts.copy) await ev({ type: 'copy_jsonld' });
  if (opts.download) await app.handle(new Request(`https://for.example/_room/${slug}/patch.jsonld`, { headers }));
  if (opts.dwell) await ev({ type: 'leave', scroll: opts.engaged ?? 30, dwell: opts.dwell });
}
async function botHit(slug: string) {
  await app.handle(new Request(`https://for.example/_room/${slug}`, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; Barracuda Sentinel)', 'x-os-visit': JSON.stringify({ asOrg: 'Amazon.com' }) } }));
}
function reply(threadId: string, from: string, text: string) {
  const id = `in${++seq}`;
  const headers = [
    { name: 'From', value: from },
    { name: 'To', value: 'outreach@studio.example' },
    { name: 'Subject', value: 'Re: room' },
    { name: 'Message-ID', value: `<${id}@mail.example>` },
  ];
  inbox.set(id, { id, threadId, labelIds: ['INBOX'], internalDate: String(clock.t), payload: { mimeType: 'text/plain', headers, body: { data: Buffer.from(text).toString('base64url') } } });
  history.push({ id, threadId, labelIds: ['INBOX'] });
}

await call('/api/settings', { method: 'PUT', body: JSON.stringify({ quietDays: ['2026-12-24'] }) });
await exchangeCode(app.db, env, fetchMock as never, 'code', clock.t);

const pid: Record<string, string> = {};
const sid: Record<string, { id: string; slug: string; thread?: string }> = {};
const co = (name: string) => COS.find((c) => c.company.startsWith(name))!;

async function importAndResearch(name: string, at: number, research = true) {
  clock.t = at;
  const c = co(name);
  const r = await post<{ ids: string[] }>('/api/prospects', { rows: [{ company: c.company, website: `https://${c.domain}`, email: c.email ?? '', first_name: c.first ?? '', category: c.category, city: c.city, brand: c.brand, offer: c.offer }], batch: 'week-49' });
  pid[name] = r.ids[0];
  if (research) await app.runResearch(r.ids[0], true);
}
async function publish(name: string, at: number) {
  clock.t = at;
  const r = await post<{ specimen: { id: string; slug: string } }>('/api/specimens', { prospectId: pid[name] });
  sid[name] = { id: r.specimen.id, slug: r.specimen.slug };
}
async function send(name: string, step: 1 | 2 | 3, at: number) {
  clock.t = at;
  const r = await post<{ touch: { gmailThreadId: string } }>(`/api/specimens/${sid[name].id}/send`, { step, mode: 'now' });
  sid[name].thread ??= r.touch.gmailThreadId;
}
async function sync(at: number) {
  clock.t = at;
  await post('/api/gmail/sync', {});
  await app.runDue();
}

// Nov 30 to Dec 8
await importAndResearch('Halden', Date.UTC(2026, 10, 30, 14));
await publish('Halden', Date.UTC(2026, 10, 30, 15));
await send('Halden', 1, D(1, 14, 12));
await importAndResearch('Larkspur', D(1, 13));
await publish('Larkspur', D(1, 13, 40));
await send('Larkspur', 1, D(1, 14, 31));
clock.t = D(1, 19, 5);
await visit(sid.Larkspur.slug, 'Atlanta', { engaged: 74, dwell: 190_000 });
await importAndResearch('Fernbank', D(2, 14));
await publish('Fernbank', D(2, 14, 30));
await send('Fernbank', 1, D(2, 15, 2));
clock.t = D(2, 21, 40);
await visit(sid.Fernbank.slug, 'Atlanta', { engaged: 88, download: true, dwell: 240_000 });
await importAndResearch('Meridian', D(3, 13));
await publish('Meridian', D(3, 13, 20));
await send('Meridian', 1, D(3, 14, 45));
await send('Larkspur', 2, D(3, 14, 50));
await send('Halden', 2, D(3, 14, 55));
clock.t = D(3, 16, 20);
await botHit(sid.Meridian.slug);
await visit(sid.Larkspur.slug, 'Atlanta', { engaged: 92, copy: true, download: true, dwell: 410_000 });
clock.t = D(3, 18);
reply(sid.Fernbank.thread!, 'Luis Ortega <luis@fernbankroofing.example>', '02\n\nThe Ohio mix-up explains a lot of odd calls. Thursday works.\n\nOn Wed, Dec 2 wrote:\n> 01  Send the raw brief');
await sync(D(3, 18, 5));
reply(sid.Meridian.thread!, 'Grant Hale <grant@meridiangaragedoor.example>', '03\n\nThanks, not for us right now.');
await sync(D(4, 16));
// Evergreen: no research, same self-checkup for everyone
await importAndResearch('Oakhurst', D(4, 16, 10), false);
await publish('Oakhurst', D(4, 16, 15));
await send('Oakhurst', 1, D(4, 16, 20));
await visit(sid.Oakhurst.slug, 'Decatur', { engaged: 70, download: true, dwell: 300_000 });
await importAndResearch('Cobalt', D(7, 13));
await publish('Cobalt', D(7, 13, 25));
await send('Cobalt', 1, D(7, 14, 10));
clock.t = D(7, 14, 30);
await botHit(sid.Cobalt.slug);
await importAndResearch('Northside', D(7, 14));
await importAndResearch('Brightwater', D(7, 14, 20));
await publish('Northside', D(7, 14, 40));
await send('Northside', 1, D(7, 15, 3));
clock.t = D(7, 22, 15);
await visit(sid.Northside.slug, 'Decatur', { engaged: 81, copy: true, dwell: 260_000 });
clock.t = D(7, 23);
reply(sid.Larkspur.thread!, 'Maya Chen <maya@larkspurlawn.example>', '01\n\nSend it over, our web person can ship the robots change this week.\n\nOn Thu, Dec 3 wrote:\n> 03  Archive now');
reply(sid.Oakhurst.thread!, 'Ray Dunn <ray@oakhurstlock.example>', '01\n\nDid four of the six. The listings one was a mess. Go ahead and run it.\n\nOn Fri, Dec 4 wrote:\n> 01  Run my free checkup');
await sync(D(7, 23, 5));
await importAndResearch('Ponce', D(8, 13, 40), false);
await publish('Ponce', D(8, 13, 45));
await send('Ponce', 1, D(8, 14, 20));
await importAndResearch('Summit', D(8, 13, 10));
await importAndResearch('Tidewater', D(8, 13, 30), false);
await importAndResearch('Quarry', D(8, 13, 32), false);
await publish('Brightwater', D(8, 14, 5));
clock.t = D(8, 14, 20);
await visit(sid.Cobalt.slug, 'Kennesaw', { engaged: 66, dwell: 150_000 });
clock.t = D(8, 14, 35);
await visit(sid.Halden.slug, 'Birmingham'); // archived room: late hit
clock.t = D(8, 14, 48);
await visit(sid.Northside.slug, 'Decatur', { engaged: 95, download: true, dwell: 120_000 });
clock.t = NOW;
await app.runDue();

// ---------- capture ----------

const state = await call<Record<string, unknown>>('/api/state');
const prospects = state.prospects as Array<{ id: string; status: string }>;
const drafts: Record<string, unknown> = {};
for (const p of prospects) drafts[p.id] = await call(`/api/prospects/${p.id}/draft`);
const specimens: Record<string, unknown> = {};
const rooms: Record<string, string> = {};
mkdirSync(new URL('./rooms/', import.meta.url), { recursive: true });
for (const s of state.specimens as Array<{ id: string; slug: string }>) {
  specimens[s.id] = await call(`/api/specimens/${s.id}`);
  const det = specimens[s.id] as { summary: { previewUrl: string } };
  const preview = new URL(det.summary.previewUrl);
  const res = await app.handle(new Request(`https://for.example/_room/${s.slug}${preview.search}`, { headers: { 'user-agent': UA } }));
  const file = `room-${s.slug}.html`;
  writeFileSync(new URL(`./rooms/${file}`, import.meta.url), await res.text());
  rooms[s.id] = file;
}
const data = {
  recordedAt: NOW,
  state,
  drafts,
  specimens,
  rooms,
  ledger: await call('/api/ledger'),
  deliverability: await call('/api/deliverability'),
  suppression: await call('/api/suppression'),
  jobs: await call('/api/jobs'),
};
writeFileSync(new URL('./data.json', import.meta.url), JSON.stringify(data));
console.log(`Recorded ${prospects.length} prospects, ${Object.keys(specimens).length} rooms, ${sent.length} sends, queue ${(state.queue as unknown[]).length}.`);
