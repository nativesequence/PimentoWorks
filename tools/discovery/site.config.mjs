// Single source of truth for search, social and AI discovery facts.
// `npm run build:discovery` reads this file and regenerates every discovery
// artifact (head tags, JSON-LD, sitemap, feeds, Markdown twins, llms-full.txt,
// robots.txt, manifest.discovery.json). `npm run verify:discovery` checks them.
//
// House rules: no em dashes, Demo Data stays labeled Demo Data, locked pricing
// only (MASTER_BRIEF.md / ADR-003), and only live, verified profile URLs in sameAs.

export const SITE = {
  origin: 'https://pimentoworks.com',
  // Hosts that may index. Every other host gets noindex + Disallow: / at the edge.
  productionHosts: ['pimentoworks.com'],
  // Hosts that 301 to the production origin.
  redirectHosts: ['www.pimentoworks.com'],
  name: 'Pimento Works',
  locale: 'en_US',
  language: 'en',
  themeColor: '#f2e8d2',
  slogan: 'New-school engine. Old-school accountability.',
  // One consistent entity sentence, reused in HTML, JSON-LD, llms.txt, feeds and Markdown.
  entitySentence:
    'Pimento Works is a done-for-you local growth partner based in Metro Atlanta, Georgia, founded by Christian Gregory. It runs Google Maps, local SEO, AI search visibility, website conversion, reviews, paid ads and GA4 attribution as one accountable system, and clients own every account from day one.',
  email: 'hello@pimentoworks.com',
  telephone: '+1-770-750-5607',
  bookingUrl: 'https://calendar.app.google/8i3FsRTyvRMFNKi76',
  // Service-area business: no street address is published.
  address: { addressLocality: 'Atlanta', addressRegion: 'GA', addressCountry: 'US' },
  areaServed: [
    { '@type': 'City', name: 'Atlanta', containedInPlace: { '@type': 'State', name: 'Georgia' } },
    { '@type': 'State', name: 'Georgia' },
    { '@type': 'Place', name: 'Southeastern United States' }
  ],
  knowsLanguage: ['en', 'es'],
  knowsAbout: [
    'Google Maps and Google Business Profile optimization',
    'Local SEO',
    'AI search visibility (GEO)',
    'Website conversion UX',
    'Reputation and review velocity',
    'Paid local ads and GA4 call attribution',
    'CRM-native and human-approved client automations',
    'Two-Layer Truth evidence labeling'
  ],
  logo: '/brand/pimento-works-logo.png',
  // Add only live, verified profile URLs (Google Business Profile, LinkedIn, etc.).
  // Left empty on purpose until each profile is confirmed by the owner.
  sameAs: [],
  founder: {
    name: 'Christian Gregory',
    jobTitle: 'Founder',
    sameAs: []
  },
  // IndexNow key (public by design: it is also served at /<key>.txt).
  indexNowKey: 'b7d3e9a14c6f42e8a0d5c1f97e2b6a38'
};

// Locked offer ladder: MASTER_BRIEF.md Section 02, DECISIONS.md ADR-003.
export const OFFERS = [
  {
    sku: 'free-checkup',
    name: 'Free Checkup Studio',
    price: { kind: 'fixed', amount: 0 },
    label: '$0',
    term: 'One-time private diagnostic',
    description:
      'Private 6-pillar local diagnostic covering Google Maps, website conversion, reviews, listings and NAP, answers from five AI services (each shown with the question asked and the date), and social and ads, delivered as a non-indexed Studio link. Passive and login-free.'
  },
  {
  "sku": "quick-fix",
  "name": "Pimento Quick Fix",
  "price": {
    "kind": "fixed",
    "amount": 500
  },
  "label": "$500 one-time",
  "term": "One eligible repair, one existing verified Google Business Profile",
  "path": "/quick-fix/",
  "description": "One Google Profile Tune-Up with approved corrections, a before-and-after handoff, and a seven-day correction window. Access and written scope confirmed before payment. No ongoing management or ranking guarantee."
},
  {
  "sku": "owners-growth-desk",
  "name": "Owner’s Growth Desk",
  "price": {
    "kind": "fixed",
    "amount": 500,
    "unit": "MON"
  },
  "label": "$500/mo",
  "term": "One location, month-to-month; owner implements",
  "path": "/owners-growth-desk/",
  "description": "Three monthly priorities and matched templates, one 30-minute working session, one bounded review, and one consolidated question thread per week. Pimento plans, prepares, and coaches; the owner publishes and manages the work."
},
  {
  "sku": "growth-desk-plus",
  "name": "Growth Desk Plus",
  "price": {
    "kind": "fixed",
    "amount": 1000,
    "unit": "MON"
  },
  "label": "$1,000/mo",
  "term": "One location, month-to-month; owner implements",
  "path": "/owners-growth-desk/#plus",
  "description": "Three monthly priorities and templates, two working sessions and two reviews total, one bounded draft package, and one question thread per week. More preparation and feedback, with no managed execution."
},
  {
    sku: 'foundation-sprint',
    name: 'Foundation Sprint',
    price: { kind: 'range', min: 2500, max: 4500 },
    label: '$2,500-$4,500 one-time',
    term: '30 days',
    description:
      'One-time 30-day sprint that fixes core visibility leaks, Google Business Profile and NAP conflicts, mobile conversion friction, GA4 call and form tracking, sets up Search Console in the client\'s name with a dated AI baseline, and runs a 14-day vendor switchover.'
  },
  {
    sku: 'growth',
    name: 'Growth Retainer',
    price: { kind: 'range', min: 2500, max: 4500, unit: 'MON' },
    label: '$2,500-$4,500/mo (default $3,000/mo)',
    term: '1 location, 90-day initial commitment, then month-to-month',
    description:
      'Ongoing managed local growth for one location across Maps, local SEO, AI search, website, reviews, paid ads and weekly Pulse guardrails, with a monthly AI report from the client\'s own Search Console and a cost-per-booked-job scorecard. Default $3,000/mo.'
  },
  {
    sku: 'workflow-automation-sprint',
    name: 'Workflow Automation Sprint',
    price: { kind: 'range', min: 2500, max: 4500 },
    label: '$2,500-$4,500 one-time',
    term: '3 weeks, optional Growth add-on',
    description:
      'Optional 3-week add-on that deploys 3-5 custom CRM-native or human-approved (L2) workflows for single-location Growth clients.'
  },
  {
    sku: 'expansion',
    name: 'Expansion Retainer',
    price: { kind: 'range', min: 5000, max: 8500, unit: 'MON' },
    label: '$5,000-$8,500+/mo',
    term: '2-5 locations',
    description:
      'Multi-location managed growth with per-location cost-per-booking scorecards, location-page AI reporting with shared brand profiles shown once, and the full catalog of safe Layer A and Layer B workflows.'
  },
  {
    sku: 'enterprise',
    name: 'Enterprise',
    price: { kind: 'custom' },
    label: 'Custom',
    term: '6+ locations',
    description: 'Custom programs for regional brands with 6 or more locations.'
  }
];

export const OFFER_POLICY =
  'Paid media spend is always separate and paid directly by the client to Google and Meta with 0% agency markup. Clients own 100% of their domain, website, GA4, Google Business Profile, Search Console and ad accounts from day one. AI reporting from the client\'s own Search Console is included in Foundation, Growth, Expansion and Enterprise at no extra fee; it is not included in Quick Fix or either Growth Desk level.';

// Public, indexable routes. `file` is the HTML source; `md` is its Markdown twin.
export const PUBLIC_ROUTES = [
  {
  "path": "/quick-fix/",
  "file": "quick-fix/index.html",
  "md": "quick-fix/index.md",
  "kind": "offer",
  "offerSkus": [
    "quick-fix"
  ],
  "breadcrumb": "Quick Fix",
  "title": "$500 Google Business Profile Tune-Up | Pimento Works",
  "description": "Fix one verified Google Business Profile for $500. Pimento Works reviews details, makes approved corrections, and provides a change record and instructions.",
  "ogImage": "/images/og/quick-fix.png",
  "ogAlt": "Pimento Quick Fix: one Google Profile Tune-Up for $500 one-time."
},
  {
  "path": "/owners-growth-desk/",
  "file": "owners-growth-desk/index.html",
  "md": "owners-growth-desk/index.md",
  "kind": "offer",
  "offerSkus": [
    "owners-growth-desk",
    "growth-desk-plus"
  ],
  "breadcrumb": "Owner’s Growth Desk",
  "title": "Small Business Marketing Coaching | Pimento Growth Desk",
  "description": "Get a monthly marketing plan, templates, coaching and feedback for $500 or $1,000. Pimento Works guides your business while you implement and publish the work.",
  "ogImage": "/images/og/growth-desk.png",
  "ogAlt": "Owner’s Growth Desk: $500 or $1,000 per month. Pimento guides; you implement."
},
  {
  "path": "/fieldnotes/choose-your-marketing-help/",
  "file": "fieldnotes/choose-your-marketing-help/index.html",
  "md": "fieldnotes/choose-your-marketing-help/index.md",
  "kind": "fieldnote",
  "articleType": "Article",
  "breadcrumb": "Choose your marketing help",
  "title": "Marketing Fix, Coaching or Agency? | Pimento Fieldnotes",
  "description": "Choose a one-time marketing fix, owner coaching or managed growth. Compare who does the work, what each scope includes, and when a larger plan fits better.",
  "ogImage": "/images/og/marketing-help.png",
  "ogAlt": "Pimento Fieldnotes: choose a fix, guidance, or managed growth."
},

  {
    path: '/',
    file: 'index.html',
    md: 'index.md',
    kind: 'home',
    breadcrumb: 'Home',
    title: 'Pimento Works | More Booked Jobs for Atlanta Businesses',
    description:
      'Pimento Works is a done-for-you local growth partner in Metro Atlanta: Google Maps, local SEO, AI search, websites, reviews, ads and GA4 run as one system.',
    ogImage: '/images/og/home.png',
    ogAlt: 'Pimento Works: more booked jobs from people already searching for you. Local growth partner in Metro Atlanta.'
  },
  {
    path: '/automations/',
    file: 'automations/index.html',
    md: 'automations/index.md',
    kind: 'automations',
    breadcrumb: 'Safe Automations',
    title: 'Safe CRM Automations for Local Businesses | Pimento Works',
    description:
      'Safe CRM-native and human-approved automations for local businesses: lead alerts, estimate watchdogs and review co-pilots. No AI voice bots or SMS blasts.',
    ogImage: '/images/og/automations.png',
    ogAlt: 'Pimento Works safe client automations: CRM-native and human-approved workflows, with no unsupervised bots.'
  },
  {
    path: '/about/',
    file: 'about/index.html',
    md: 'about/index.md',
    kind: 'about',
    breadcrumb: 'About',
    title: 'About Pimento Works | Metro Atlanta Local Growth Partner',
    description:
      'Pimento Works is rooted in Metro Atlanta and serves local and multi-location businesses across Georgia and the Southeast. Meet founder Christian Gregory.',
    ogImage: '/images/og/about.png',
    ogAlt: 'About Pimento Works: rooted in Metro Atlanta, serving Georgia and the Southeast. Founder Christian Gregory.'
  },
  {
    path: '/fieldnotes/',
    file: 'fieldnotes/index.html',
    md: 'fieldnotes/index.md',
    kind: 'fieldnotes',
    breadcrumb: 'Fieldnotes',
    title: 'Fieldnotes: Georgia Local Growth Index | Pimento Works',
    description:
      'Fieldnotes from Pimento Works: open-method local search studies and a Georgia Local Growth Index that only publishes cohorts of 10 or more businesses.',
    ogImage: '/images/og/fieldnotes.png',
    ogAlt: 'Pimento Works Fieldnotes: open-method local market studies and the Local Growth Index.'
  },
  {
    path: '/free-checkup/',
    file: 'free-checkup/index.html',
    md: 'free-checkup/index.md',
    kind: 'checkup',
    breadcrumb: 'Free Checkup',
    title: 'Free Local Business Checkup | Pimento Works, Metro Atlanta',
    description: 'Request a free local business checkup of your Google Maps visibility, website, listings, reviews and ads. Get a private report within two business days.',
    ogImage: '/images/og/home.png',
    ogAlt: 'Pimento Works local growth checkup for Metro Atlanta businesses.'
  },
  {
    path: '/foundation-sprint/',
    file: 'foundation-sprint/index.html',
    md: 'foundation-sprint/index.md',
    kind: 'sprint',
    breadcrumb: 'Foundation Sprint',
    title: '30-Day Local Marketing Sprint and Pricing | Pimento Works',
    description: 'See what a 30-day Foundation Sprint costs, what changes the quote, and how Pimento Works repairs local listings, mobile contact paths and GA4 tracking.',
    ogImage: '/images/og/home.png',
    ogAlt: 'Pimento Works Foundation Sprint'
  },
  {
    path: '/fieldnotes/google-maps-grid/',
    file: 'fieldnotes/google-maps-grid/index.html',
    md: 'fieldnotes/google-maps-grid/index.md',
    kind: 'fieldnote',
    breadcrumb: 'Google Maps grid',
    title: 'Why HVAC Google Maps Rankings Vary by Neighborhood',
    description: 'See how a five-by-five local search grid reveals where an HVAC business appears in Google Maps. Read a labeled example and choose a neighborhood to investigate.',
    ogImage: '/images/og/fieldnotes.png',
    ogAlt: 'Pimento Works Google Maps grid'
  }
];

// Never indexed, never in the sitemap. Enforced by meta robots, _headers and the edge middleware.
export const PRIVATE_PATHS = [
  '/studio/',
  '/studio-preview/',
  '/growth-room/',
  '/callback-desk/',
  '/growth-room-preview/',
  '/ops/',
  '/pipeline/',
  '/apps/',
  '/outreach-studio/' // source of the Outreach Studio Worker (served at studio.pimentoworks.com), never a page here
];

// Crawled paths that must still never be indexed. /studio/ stays crawlable so
// crawlers can see its noindex (a robots.txt block would hide the noindex).
export const ROBOTS_DISALLOW = [
  '/ops/',
  '/pipeline/',
  '/growth-room/',
  '/callback-desk/',
  '/growth-room-preview/',
  '/studio-preview/',
  '/apps/',
  '/outreach-studio/',
  '/api/'
];

// Crawler policy. Flip `allow` to false to opt a bot out; robots.txt is regenerated.
export const CRAWLERS = [
  { agent: 'Googlebot', purpose: 'search', allow: true },
  { agent: 'Bingbot', purpose: 'search (also feeds ChatGPT Search and Copilot)', allow: true },
  { agent: 'Applebot', purpose: 'search (Siri, Spotlight, Apple Intelligence answers)', allow: true },
  { agent: 'DuckDuckBot', purpose: 'search', allow: true },
  { agent: 'OAI-SearchBot', purpose: 'AI search citations (ChatGPT Search)', allow: true },
  { agent: 'ChatGPT-User', purpose: 'AI user-triggered fetch', allow: true },
  { agent: 'PerplexityBot', purpose: 'AI search citations', allow: true },
  { agent: 'Perplexity-User', purpose: 'AI user-triggered fetch', allow: true },
  { agent: 'Claude-SearchBot', purpose: 'AI search citations', allow: true },
  { agent: 'Claude-User', purpose: 'AI user-triggered fetch', allow: true },
  { agent: 'ClaudeBot', purpose: 'AI model training', allow: true },
  { agent: 'GPTBot', purpose: 'AI model training', allow: true },
  { agent: 'Google-Extended', purpose: 'AI model training and grounding (Gemini); not Google Search', allow: true },
  { agent: 'Applebot-Extended', purpose: 'AI model training (Apple); not Apple search', allow: true }
];
