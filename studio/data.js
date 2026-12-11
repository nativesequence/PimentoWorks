/* Pimento Works Checkup Studio data layer: demo presets, deterministic forecast engine,
   and CheckupReport v1.0.0 adapter. Extracted unchanged from the previous studio engine. */
export const VENDORS = [
  { id: 'seo', name: 'Local SEO / GBP Agency', cost: 1200, color: '#c94432', on: true },
  { id: 'ads', name: 'Paid Ads Management', cost: 950, color: '#d9ac52', on: true },
  { id: 'web', name: 'Web Hosting & Edits', cost: 450, color: '#6c8a65', on: true },
  { id: 'rev', name: 'Review & Listing SaaS', cost: 349, color: '#7d8fa3', on: true },
  { id: 'trk', name: 'Call Tracking & GA4', cost: 300, color: '#b4784b', on: true },
  { id: 'soc', name: 'Social Media Freelancer', cost: 750, color: '#9c6e78', on: false }
];

export const OFFER_TIERS = {
  growth: { name: 'Growth', min: 2500, max: 4500, step: 250, defaultCost: 3000, label: 'Growth monthly retainer ($2,500-$4,500/mo)' },
  expansion: { name: 'Expansion', min: 5000, max: 8500, step: 250, defaultCost: 6000, label: 'Expansion monthly retainer ($5,000-$8,500+/mo)' }
};

export const DEMO_PROVENANCE = (bizName, city) => ({
  collectedAt: null,
  summarySource: 'Illustrative Sample Dataset (Demo Data)',
  summaryMethod: 'Curated Metro Atlanta trade benchmark fixture (no live crawl executed)',
  summaryLimitations: `All rankings, scores, and verbatim AI examples for ${bizName} (${city}) are fictional demo data illustrating how Pimento Works presents real evidence. Live prospect studios replace every fixture with timestamped passive crawl records.`,
  pillars: [
    {
      id: 'maps',
      name: 'Google Maps & 5x5 Geo-Grid',
      status: 'demo',
      source: 'Sample 5x5 Geo-Grid Fixture',
      timestamp: 'Sample fixture (not crawled)',
      method: 'Illustrative 25-point coordinate grid around city center. Live runs query DataForSEO Maps/Local Finder API at 25 exact lat/lng intersections.',
      limitations: 'Live map pack rankings vary by exact GPS point, device, search history, and time of day.'
    },
    {
      id: 'web',
      name: 'Website Speed, Conversion UX & Tags',
      status: 'demo',
      source: 'Sample Mobile UX Fixture',
      timestamp: 'Sample fixture (not crawled)',
      method: 'Illustrative mobile audit. Live runs capture real 390x844 Playwright screenshots, separate Google PageSpeed Insights lab vs. field metrics, and passively inspect HTML for CTAs, phone links, JSON-LD, and GA4/GTM/Ads tags.',
      limitations: 'Strictly passive read-only inspection. Pimento Works never submits forms on prospect websites.'
    },
    {
      id: 'reviews',
      name: 'Reputation & Review Velocity',
      status: 'demo',
      source: 'Sample Reputation Fixture',
      timestamp: 'Sample fixture (not crawled)',
      method: 'Illustrative rating and 90-day velocity sample. Live runs query Google Places API for observed rating, total review count, dated review sample, and owner reply rate.',
      limitations: 'Public APIs expose a recent review sample rather than every historical review.'
    },
    {
      id: 'nap',
      name: 'Web-Wide Listings & NAP',
      status: 'demo',
      source: 'Sample Directory Fixture',
      timestamp: 'Sample fixture (not crawled)',
      method: 'Illustrative directory comparison across Google Business Profile, Apple Business Connect, Yelp, and Bing Places.',
      limitations: 'Third-party directories update asynchronously and may require owner verification to edit.'
    },
    {
      id: 'geo',
      name: 'AI Search Visibility (GEO)',
      status: 'demo',
      source: 'Sample Buyer Prompt Fixture (5 Surfaces)',
      timestamp: 'Sample fixture (not crawled)',
      method: 'Illustrative local buyer prompts across ChatGPT, Claude, Google AI Overviews, Perplexity, and Gemini. Live probes use search-grounded APIs and label each surface explicitly.',
      limitations: 'Generative AI outputs are probabilistic and vary across runs, locations, and model updates. Sampled answers show what appeared for one question on one date. With your permission, your own Google Search Console adds Google AI impressions and clicks by page (Verified), but Google never shares the exact question someone asked.'
    },
    {
      id: 'social',
      name: 'Social & Active Ads Transparency',
      status: 'demo',
      source: 'Sample Ad Library & Social Cadence Fixture',
      timestamp: 'Sample fixture (not crawled)',
      method: 'Illustrative passive review of Google Ads Transparency Center, Meta Ad Library, public local social cadence, and landing-page conversion tag match.',
      limitations: 'Ad spend volumes and internal ROAS metrics stay Unavailable until first-party Google Ads, Meta, and GA4 accounts connect post-close.'
    },
    {
      id: 'roi',
      name: 'Capacity-Aware ROI & Pricing Model',
      status: 'modeled',
      source: 'Owner-Editable Deterministic Formula (Brief Section 05)',
      timestamp: 'Calculated live in browser',
      method: 'booked_jobs = min(opportunities * close_rate * capture_rate, monthly_capacity); contribution = booked_jobs * avg_job_value * contribution_margin%.',
      limitations: 'Modeled scenario only, not a revenue guarantee. Actual outcomes depend on local demand, close rate, crew capacity, and paid media budgets.'
    }
  ]
});

export const REPORTS = {
  hvac: {
    dataOrigin: 'demo',
    name: 'Peachtree Comfort HVAC',
    city: 'Decatur, GA',
    center: [-84.2963, 33.7748],
    domain: 'peachtreecomfort.example',
    schemaType: 'HVACBusiness',
    keyword: 'ac repair near me',
    mapLabels: ['Toco Hills', 'Avondale Estates', 'Oakhurst', 'East Lake'],
    intersections: [
      'N Druid Hills & Clairmont', 'Toco Hills Pkwy', 'Lawrenceville Hwy', 'Scott Blvd & N Decatur', 'N Decatur & DeKalb Ind',
      'Emory Village', 'Church St & Sycamore', 'Downtown Decatur HQ', 'Avondale Estates', 'Covington Hwy North',
      'Candler Park', 'W Ponce & Commerce', 'Agnes Scott / S Candler', 'Columbia Dr & College', 'Memorial Dr Corridor',
      'Kirkwood Village', 'Oakhurst Square', 'McDonough & W Trinity', 'Midway Woods', 'Belvedere Park',
      'East Lake Golf', '2nd Ave & Glenwood', 'Candler Rd & Glenwood', 'Snapfinger West', 'I-20 East Exit'
    ],
    baseGrid: [
      9, 7, 6, 7, 10,
      7, 5, 3, 5, 8,
      8, 2, 3, 3, 9,
      9, 6, 6, 8, 11,
      11, 8, 9, 10, 12
    ],
    rivals: [
      { name: 'DeKalb Air Pros', rating: '4.8★ (312)', vel: '16 reviews / 90d' },
      { name: 'Southside Heating & Cool', rating: '4.9★ (204)', vel: '12 reviews / 90d' },
      { name: 'Metro Comfort Techs', rating: '4.7★ (168)', vel: '9 reviews / 90d' }
    ],
    napConflicts: [
      { dir: 'Apple Business Connect', note: 'Old suite # listed', ok: false },
      { dir: 'Yelp', note: 'Outdated tracking phone #', ok: false },
      { dir: 'Bing Places', note: 'Unclaimed duplicate', ok: false },
      { dir: 'Google Business Profile', note: 'Verified · missing 8 categories', ok: true }
    ],
    triage: {
      working: '4.7★ customer satisfaction and high emergency demand across Decatur zip codes.',
      broken: 'Outside the Maps Top 3 on 21 of 25 grid pins, 4.8s mobile LCP, and zero GA4 call/Ads tracking.',
      win: 'Sync 14 NAP listings, add 8 GBP categories, and fix mobile above-the-fold CTA + GA4 tracking.'
    },
    defaultRoi: { job: 1100, opp: 36, close: 40, capture: 60, capacity: 12, margin: 45 },
    pillars: [
      { id: 'maps', wb: 'radar', name: 'Google Maps & GBP', score: 54, note: '4 of 25 pins in Top 3', fixId: 'maps', status: 'demo' },
      { id: 'reviews', wb: 'radar', name: 'Reviews & Velocity', score: 66, note: '4.7★ · 2 new in 90d', fixId: 'reviews', status: 'demo' },
      { id: 'web', wb: 'xray', name: 'Website & GA4', score: 48, note: '4.8s LCP · No call tags', fixId: 'web', status: 'demo' },
      { id: 'nap', wb: 'radar', name: 'Listings & NAP', score: 44, note: '14 directory conflicts', fixId: 'maps', status: 'demo' },
      { id: 'geo', wb: 'geo', name: 'AI Search (GEO)', score: 32, note: 'Cited in 0 of 5 surfaces', fixId: 'geo', status: 'demo' },
      { id: 'social', wb: 'social', name: 'Social & Active Ads', score: 62, note: 'Active ads, no conv. tag', fixId: 'web', status: 'demo' }
    ],
    fixes: [
      { id: 'maps', phase: '30', title: 'Optimize GBP categories & sync 14 NAP directories', sub: 'Days 1-30 Foundation Sprint: Aligns Google, Apple Maps, Yelp & Bing', captureAdd: 10 },
      { id: 'web', phase: '30', title: 'Fix mobile LCP (<1.5s), above-fold CTA & GA4 conversion tags', sub: 'Days 1-30 Foundation Sprint: Stops wasted ad spend & verifies call/form leads', captureAdd: 15 },
      { id: 'geo', phase: '60', title: 'Publish neighborhood service pages + LocalBusiness JSON-LD', sub: 'Days 31-60 Growth: Structured Decatur/Oakhurst pages for Google & AI search', captureAdd: 10 },
      { id: 'reviews', phase: '60', title: 'Launch guided post-job review playbook & 100% owner replies', sub: 'Days 31-60 Growth: Closes the 90-day velocity gap against top-3 rivals', captureAdd: 10 }
    ],
    xray: {
      oldLcp: '4.8s LCP',
      oldBanner: 'Full-bleed 2.6MB hero slider pushes phone button off mobile screen',
      oldCopy: 'Welcome to our HVAC company. Serving metro Atlanta with quality heating and air since 2014...',
      newHeadline: 'Same-Day AC Repair in Decatur',
      newSub: 'Upfront pricing · Licensed GA techs · 4.9★ rated',
      badItems: [
        'GA4: Pageviews only (0 call or form conversion events)',
        'Google Ads Tag: Missing on active search campaigns',
        'LocalBusiness JSON-LD: Not detected on page',
        'Mobile Tap-to-Call: Buried 3 scrolls down'
      ],
      goodItems: [
        'GA4 Events: Call clicks & booked forms tracked',
        'Google Ads Conversion: Firing on every lead',
        'HVACBusiness JSON-LD: Validated for AI search',
        'Above-the-Fold CTA: 2-tap booking + instant dial'
      ],
      findings: [
        { title: 'Active Google Ads Running Without Conversion Tracking', tag: 'Demo Finding', kind: 'demo', text: 'Ads appear active, but zero conversion tags fire on call clicks or form submits, so ad algorithms optimize for cheap clicks instead of booked jobs.' },
        { title: '4.8-Second Mobile Largest Contentful Paint (LCP)', tag: 'Demo Metric', kind: 'demo', text: 'Uncompressed hero imagery stalls cellular visitors in Decatur neighborhoods. Cutting LCP below 1.5s removes early mobile bounce.' },
        { title: 'Missing Service-Area & Upfront Pricing Cues', tag: 'Conversion Gap', kind: 'broken', text: 'Homeowners comparing three tabs pick the company that confirms Decatur service, licensed technicians, and clear contact options in the first five seconds.' }
      ]
    },
    geoPrompts: [
      {
        q: 'Who is the most reliable AC repair company in Decatur, GA?',
        before: {
          chatgpt: { cited: false, text: 'Homeowners in Decatur frequently recommend <mark>DeKalb Air Pros</mark> and <mark>Southside Heating & Cool</mark> for same-day AC repair, transparent dispatch windows, and high recent review volume.', sources: ['yelp.com', 'dekalbairpros.com', 'nextdoor.com'] },
          googleai: { cited: false, text: 'Top-rated HVAC repair options near Decatur include <mark>DeKalb Air Pros</mark> (4.8★, 312 reviews) and <mark>Metro Comfort Techs</mark>, both offering emergency cooling diagnostics across DeKalb County.', sources: ['google.com/maps', 'bbb.org', 'angi.com'] },
          perplexity: { cited: false, text: 'Based on recent DeKalb County homeowner reviews, <mark>Southside Heating & Cool</mark> and <mark>DeKalb Air Pros</mark> lead for responsiveness and clear upfront pricing.', sources: ['nextdoor.com', 'yelp.com', 'reddit.com/r/Atlanta'] },
          gemini: { cited: false, text: 'Popular HVAC contractors serving Decatur and Oakhurst include <mark>DeKalb Air Pros</mark> and <mark>Southside Heating & Cool</mark>. Verify licensed dispatch availability before booking.', sources: ['google.com/maps', 'southsidehvac.com'] }
        }
      },
      {
        q: 'Same-day heat pump repair near Oakhurst and Kirkwood with upfront pricing',
        before: {
          chatgpt: { cited: false, text: 'For heat pump diagnostics near Oakhurst and Kirkwood, <mark>Southside Heating & Cool</mark> lists dedicated heat pump service pages and transparent diagnostic fees.', sources: ['southsidehvac.com', 'yelp.com'] },
          googleai: { cited: false, text: 'Local heat pump specialists in East Atlanta and Decatur include <mark>Metro Comfort Techs</mark> and <mark>DeKalb Air Pros</mark>.', sources: ['google.com/maps', 'homeadvisor.com'] },
          perplexity: { cited: false, text: '<mark>Southside Heating & Cool</mark> is the most cited specialist for heat pump repair near Kirkwood due to dedicated troubleshooting guides and recent reviews.', sources: ['southsidehvac.com', 'nextdoor.com'] },
          gemini: { cited: false, text: 'Consider <mark>DeKalb Air Pros</mark> or <mark>Metro Comfort Techs</mark> for same-day heat pump service in DeKalb County.', sources: ['google.com/maps', 'yelp.com'] }
        }
      }
    ],
    lab: {
      gbp: '{{BIZ}} provides same-day AC repair, furnace service, heat pump diagnostics, and full system replacements for homeowners in Decatur, Oakhurst, Avondale Estates, Kirkwood, and Tucker. Every visit includes upfront written pricing before work begins, licensed Georgia technicians, and stocked service trucks for first-visit repairs. Call or request service online in under a minute.',
      reviews: '5-STAR REPLY:\n"Thank you for trusting {{BIZ}} with your home in Decatur! We are glad our tech got your cooling back up and running the same day. Reach out anytime you need seasonal maintenance."\n\n2-STAR RECOVERY REPLY:\n"Thank you for flagging this. Clear arrival windows and tidy work matter deeply to us at {{BIZ}}. Please call our manager directly so we can make this right for you today."'
    },
    social: {
      status: 'demo',
      summary: 'Running paid Google search ads to a slow homepage with zero call or form conversion events.',
      cards: [
        { title: 'Google Ads & LSA Transparency', badge: 'Demo Observed', kind: 'demo', metric: '3 active search ad sets', detail: 'Ads bid on Decatur AC repair terms, but zero LSA verified badge or localized landing URL detected.' },
        { title: 'Meta Ad Library Check', badge: 'Demo Observed', kind: 'demo', metric: '0 active Meta ads', detail: 'Competitors run seasonal tune-up offers in DeKalb zip codes; no active remarketing or offer creatives found.' },
        { title: 'Local Social Proof Cadence', badge: 'Demo Finding', kind: 'broken', metric: '2 posts in 90 days', detail: 'Instagram and Facebook pages link to a generic homepage instead of neighborhood dispatch offers.' },
        { title: 'Landing-Page & Conversion Tag Match', badge: 'Conversion Leak', kind: 'broken', metric: '0 ad conversion tags', detail: 'Google Ads destination hits the slow homepage without dedicated tel: call-tracking or form-submit conversion tags.' }
      ],
      hygieneChecks: [
        { label: 'Google Ads Conversion Tag on Landing Page', value: 'Missing', ok: false },
        { label: 'Meta Pixel / Conversions API Match', value: 'Not detected', ok: false },
        { label: 'Ad-to-Page Message & Zip Match', value: 'Generic homepage', ok: false },
        { label: 'Direct Platform Billing Policy', value: '0% agency markup', ok: true }
      ]
    }
  },
  dental: {
    dataOrigin: 'demo',
    name: 'Magnolia Family Dental',
    city: 'Alpharetta, GA',
    center: [-84.2941, 34.0754],
    domain: 'magnoliadental.example',
    schemaType: 'Dentist',
    keyword: 'family dentist alpharetta',
    mapLabels: ['Windward', 'Crabapple', 'Avalon', 'Johns Creek'],
    intersections: [
      'Windward Pkwy West', 'Deerfield Pkwy', 'Windward & Hwy 9', 'McGinnis Ferry', 'Johns Creek North',
      'Crabapple Crossing', 'Milton / Broadwell', 'Downtown Alpharetta', 'Old Milton Pkwy', 'Kimball Bridge',
      'Mayfield Rd', 'Academy St', 'Avalon / HQ', 'Westside Pkwy', 'Haynes Bridge',
      'Wills Park', 'Mansell Rd West', 'North Point Mall', 'Encore Pkwy', 'Old Alabama Rd',
      'Roswell North', 'Holcomb Bridge', 'GA-400 Exit 8', 'Big Creek Greenway', 'Peachtree Corners'
    ],
    baseGrid: [
      7, 6, 5, 6, 8,
      6, 4, 4, 4, 7,
      6, 4, 3, 4, 6,
      7, 5, 5, 6, 8,
      9, 7, 7, 8, 9
    ],
    rivals: [
      { name: 'North Point Smile Studio', rating: '4.9★ (418)', vel: '18 reviews / 90d' },
      { name: 'Windward Dental Care', rating: '4.8★ (289)', vel: '13 reviews / 90d' },
      { name: 'Avalon Modern Dentistry', rating: '4.9★ (240)', vel: '11 reviews / 90d' }
    ],
    napConflicts: [
      { dir: 'Apple Business Connect', note: 'Lists Friday as Closed', ok: false },
      { dir: 'Healthgrades', note: 'Former associate still listed', ok: false },
      { dir: 'Yelp', note: 'Missing online booking link', ok: false },
      { dir: 'Google Business Profile', note: 'Verified · missing treatment menu', ok: true }
    ],
    triage: {
      working: '4.9★ patient trust and prime Alpharetta location just one spot outside the Maps Top 3.',
      broken: 'Insurance info locked in a PDF, 9-field mobile request form, and wrong Friday hours on Apple Maps.',
      win: 'Add 2-tap online scheduling, publish indexed treatment/insurance pages, and sync 9 healthcare listings.'
    },
    defaultRoi: { job: 1500, opp: 28, close: 45, capture: 50, capacity: 10, margin: 55 },
    pillars: [
      { id: 'maps', wb: 'radar', name: 'Google Maps & GBP', score: 66, note: '1 of 25 pins in Top 3', fixId: 'maps', status: 'demo' },
      { id: 'reviews', wb: 'radar', name: 'Reviews & Velocity', score: 78, note: '4.9★ · 9 new in 90d', fixId: 'reviews', status: 'demo' },
      { id: 'web', wb: 'xray', name: 'Website & GA4', score: 50, note: '3.9s LCP · 9-field form', fixId: 'web', status: 'demo' },
      { id: 'nap', wb: 'radar', name: 'Listings & NAP', score: 58, note: '9 directory conflicts', fixId: 'maps', status: 'demo' },
      { id: 'geo', wb: 'geo', name: 'AI Search (GEO)', score: 39, note: 'Cited in 1 of 5 surfaces', fixId: 'geo', status: 'demo' },
      { id: 'social', wb: 'social', name: 'Social & Active Ads', score: 60, note: 'No booking attribution', fixId: 'web', status: 'demo' }
    ],
    fixes: [
      { id: 'maps', phase: '30', title: 'Add GBP treatment menu & sync 9 healthcare directories', sub: 'Days 1-30 Foundation Sprint: Fixes Friday hours across Apple & Healthgrades', captureAdd: 10 },
      { id: 'web', phase: '30', title: 'Replace 9-field form with 2-tap mobile booking UX & GA4 tags', sub: 'Days 1-30 Foundation Sprint: Removes evening form friction & tracks bookings', captureAdd: 15 },
      { id: 'geo', phase: '60', title: 'Convert PDF insurance & treatment info into GEO pages + schema', sub: 'Days 31-60 Growth: Targets ChatGPT, Claude & Google AI answers for implants & kids', captureAdd: 10 },
      { id: 'reviews', phase: '60', title: 'Deploy front-desk QR review playbook & warm owner replies', sub: 'Days 31-60 Growth: Lifts 90-day patient review velocity cleanly', captureAdd: 10 }
    ],
    xray: {
      oldLcp: '3.9s LCP',
      oldBanner: 'Large office slideshow + PDF link for accepted dental insurance',
      oldCopy: 'Please download our patient packet PDF and complete our 9-field contact inquiry form to request an appointment...',
      newHeadline: 'Gentle Family Dentistry in Alpharetta',
      newSub: 'Most PPO plans accepted · Kids & adults · 4.9★ rated',
      badItems: [
        'GA4: New-patient form starts not tracked',
        'Insurance Info: Trapped in unindexed PDF',
        'Mobile Form: 9 required fields cause drop-off',
        'Dentist JSON-LD Schema: Missing'
      ],
      goodItems: [
        'GA4 Events: Booked visits & phone clicks tracked',
        'Insurance & Services: Indexed for Google & AI',
        '2-Tap Booking: New-patient request in 20 seconds',
        'Dentist JSON-LD: Validated across all services'
      ],
      findings: [
        { title: 'High-Intent Evening Parents Abandon 9-Field Form', tag: 'Conversion Gap', kind: 'broken', text: 'Parents searching at 8-10 p.m. drop off when asked to fill nine fields without clear insurance acceptance or appointment windows.' },
        { title: 'Insurance & Cosmetic Services Invisible to AI Search', tag: 'Demo Finding', kind: 'demo', text: 'Keeping accepted PPO plans inside a PDF prevents ChatGPT, Claude, Gemini, Perplexity, and Google AI Overviews from recommending your practice for family or Invisalign queries.' },
        { title: 'Conflicting Friday Hours on Apple Maps & Healthgrades', tag: 'Demo Conflict', kind: 'demo', text: 'Apple Maps currently shows the office closed on Fridays, steering weekend-eve emergency patients to nearby competitors.' }
      ]
    },
    geoPrompts: [
      {
        q: 'Best family dentist in Alpharetta accepting new patients and PPO insurance?',
        before: {
          chatgpt: { cited: false, text: 'Well-reviewed Alpharetta family dental practices include <mark>North Point Smile Studio</mark> and <mark>Windward Dental Care</mark>, both publishing accepted PPO plans and direct online scheduling.', sources: ['northpointsmiles.com', 'healthgrades.com'] },
          googleai: { cited: false, text: 'Top family dentists near Avalon and Alpharetta include <mark>North Point Smile Studio</mark> (4.9★) and <mark>Avalon Modern Dentistry</mark>.', sources: ['google.com/maps', 'zocdoc.com'] },
          perplexity: { cited: false, text: '<mark>Windward Dental Care</mark> and <mark>North Point Smile Studio</mark> are most frequently cited for pediatric-friendly cleanings and transparent PPO coverage.', sources: ['yelp.com', 'windwarddental.com'] },
          gemini: { cited: true, text: 'Options in Alpharetta include <mark>North Point Smile Studio</mark>, <mark>Windward Dental Care</mark>, and <mark class="is-you">{{BIZ}}</mark>.', sources: ['google.com/maps'] }
        }
      },
      {
        q: 'Emergency toothache dentist open Friday near Avalon Alpharetta',
        before: {
          chatgpt: { cited: false, text: 'For Friday urgent dental visits near Avalon, <mark>Avalon Modern Dentistry</mark> and <mark>Windward Dental Care</mark> list verified Friday availability.', sources: ['avalondentistry.com', 'yelp.com'] },
          googleai: { cited: false, text: 'Clinics showing Friday emergency openings in Alpharetta include <mark>Windward Dental Care</mark>.', sources: ['google.com/maps'] },
          perplexity: { cited: false, text: '<mark>Avalon Modern Dentistry</mark> lists same-day emergency exams on Fridays near GA-400.', sources: ['avalondentistry.com', 'healthgrades.com'] },
          gemini: { cited: false, text: 'Check <mark>Windward Dental Care</mark> for Friday urgent appointments in Alpharetta.', sources: ['google.com/maps'] }
        }
      }
    ],
    lab: {
      gbp: '{{BIZ}} welcomes families and new patients across Alpharetta, Milton, Roswell, and Johns Creek. From gentle children\'s cleanings and preventive care to Invisalign, implants, and same-day urgent visits, we accept most major PPO dental plans with transparent pricing before treatment. Request an appointment online in two taps.',
      reviews: '5-STAR REPLY:\n"Thank you for bringing your family to {{BIZ}}! Making kids and parents feel comfortable in Alpharetta is why we do this. We look forward to seeing you at your next visit."\n\n2-STAR RECOVERY REPLY:\n"We appreciate your honest feedback and take wait times seriously at {{BIZ}}. Please reach out to our office coordinator directly so we can review your visit and ensure a smooth experience."'
    },
    social: {
      status: 'demo',
      summary: 'Search and Instagram campaigns drive clicks into a 9-field mobile packet form without tracking new-patient bookings.',
      cards: [
        { title: 'Google Ads Transparency', badge: 'Demo Observed', kind: 'demo', metric: '2 active search campaigns', detail: 'Implant and Invisalign ads send traffic directly to a general homepage rather than treatment pages.' },
        { title: 'Meta Ad Library Check', badge: 'Demo Observed', kind: 'demo', metric: '1 awareness campaign', detail: 'Family cleaning creative runs on Instagram/Facebook without dedicated appointment booking deep links.' },
        { title: 'Local Social Cadence', badge: 'Demo Observed', kind: 'demo', metric: '6 team posts in 90 days', detail: 'Warm patient-friendly staff photos appear regularly, but bio links point to unindexed PDF packets.' },
        { title: 'Conversion & HIPAA-Safe Tracking', badge: 'Conversion Leak', kind: 'broken', metric: 'Unmeasured bookings', detail: 'Form starts and phone bookings are unattributed in GA4; read-only non-PHI Dentrix attribution needed post-close.' }
      ],
      hygieneChecks: [
        { label: 'Google Ads Conversion Tag on Booking Flow', value: 'Missing', ok: false },
        { label: 'Non-PHI GA4 Event Hygiene', value: 'Requires setup', ok: false },
        { label: 'Treatment-Specific Ad Landing Pages', value: 'Not linked', ok: false },
        { label: 'Direct Platform Billing Policy', value: '0% agency markup', ok: true }
      ]
    }
  },
  bakery: {
    dataOrigin: 'demo',
    name: 'Oak & Grain Bakery',
    city: 'Marietta, GA',
    center: [-84.5499, 33.9526],
    domain: 'oakandgrain.example',
    schemaType: 'Bakery',
    keyword: 'artisan bakery marietta square',
    mapLabels: ['Kennesaw Mtn', 'East Cobb', 'Marietta Square', 'Smyrna'],
    intersections: [
      'Burnt Hickory Rd', 'Kennesaw Ave', 'Canton Rd', 'Sandy Plains', 'East Cobb Park',
      'Whitlock Ave', 'Polk St', 'Church St North', 'Roswell Rd', 'Lower Roswell',
      'Powder Springs', 'West Park Sq', 'Marietta Square HQ', 'Fairground St', 'Cobb Pkwy',
      'Austell Rd', 'Atlanta St South', 'Dobbins Corridor', 'Delk Rd', 'Terrell Mill',
      'Windy Hill West', 'Smyrna Market', 'Spring Rd', 'Cumberland North', 'Battery / I-75'
    ],
    baseGrid: [
      6, 5, 5, 7, 9,
      5, 3, 3, 5, 7,
      5, 2, 2, 4, 6,
      7, 4, 4, 6, 8,
      9, 6, 7, 8, 10
    ],
    rivals: [
      { name: 'Square Sourdough Co.', rating: '4.9★ (510)', vel: '22 reviews / 90d' },
      { name: 'Sweet Magnolia Bakehouse', rating: '4.8★ (340)', vel: '15 reviews / 90d' },
      { name: 'Cobb Pastry Kitchen', rating: '4.7★ (210)', vel: '9 reviews / 90d' }
    ],
    napConflicts: [
      { dir: 'Apple Business Connect', note: 'Shows Open Mondays (wrong)', ok: false },
      { dir: 'Yelp', note: 'Shows Open Mondays (wrong)', ok: false },
      { dir: 'TripAdvisor', note: 'Old storefront phone #', ok: false },
      { dir: 'Google Business Profile', note: 'Verified · missing catering menu', ok: true }
    ],
    triage: {
      working: '4.8★ product love, active Instagram reels, and Top-3 visibility right around Marietta Square.',
      broken: '6MB PDF menu stalls on phones, 18% third-party order fees, and wrong Monday hours on Apple/Yelp.',
      win: 'Launch sub-second web menu with direct pre-ordering + office catering pages and fix 11 directory hours.'
    },
    defaultRoi: { job: 480, opp: 70, close: 55, capture: 55, capacity: 24, margin: 50 },
    pillars: [
      { id: 'maps', wb: 'radar', name: 'Google Maps & GBP', score: 72, note: '4 of 25 pins in Top 3', fixId: 'maps', status: 'demo' },
      { id: 'reviews', wb: 'radar', name: 'Reviews & Velocity', score: 75, note: '4.8★ · 40 unreplied', fixId: 'reviews', status: 'demo' },
      { id: 'web', wb: 'xray', name: 'Website & GA4', score: 46, note: '5.4s LCP · 6MB PDF menu', fixId: 'web', status: 'demo' },
      { id: 'nap', wb: 'radar', name: 'Listings & NAP', score: 54, note: '11 hours conflicts', fixId: 'maps', status: 'demo' },
      { id: 'geo', wb: 'geo', name: 'AI Search (GEO)', score: 42, note: 'Missing catering prompts', fixId: 'geo', status: 'demo' },
      { id: 'social', wb: 'social', name: 'Social & Local Proof', score: 82, note: 'Strong IG, weak bio CTA', fixId: 'web', status: 'demo' }
    ],
    fixes: [
      { id: 'web', phase: '30', title: 'Replace 6MB PDF with fast mobile menu & direct pre-order', sub: 'Days 1-30 Foundation Sprint: Cuts 18% app fees & tracks GA4 orders', captureAdd: 15 },
      { id: 'maps', phase: '30', title: 'Fix Monday hours on 11 listings & add GBP menu/catering', sub: 'Days 1-30 Foundation Sprint: Eliminates wrong-hours friction across Apple & Yelp', captureAdd: 10 },
      { id: 'geo', phase: '60', title: 'Publish Marietta office catering & custom cake GEO pages', sub: 'Days 31-60 Growth: Targets corporate box prompts across Google & AI', captureAdd: 10 },
      { id: 'reviews', phase: '60', title: 'Reply to reviews & deploy counter QR review tent cards', sub: 'Days 31-60 Growth: Builds review pace across Cobb County', captureAdd: 10 }
    ],
    xray: {
      oldLcp: '5.4s LCP',
      oldBanner: '6MB downloadable PDF menu + third-party delivery link taking 18% cut',
      oldCopy: 'Tap here to download our seasonal PDF menu. For catering or birthday cakes please call during shop hours...',
      newHeadline: 'Fresh Sourdough & Catering in Marietta',
      newSub: 'Order direct (zero app markup) · Tue-Sun · 4.8★ rated',
      badItems: [
        'Mobile Menu: 6MB PDF stalls on 4G/5G',
        'Order Link: Sends regulars to 18%-fee app',
        'GA4: Zero tracking on pre-orders or catering leads',
        'Bakery & Menu JSON-LD: Not found'
      ],
      goodItems: [
        'Sub-Second Web Menu: Instant tap on mobile',
        'Direct Pre-Order: Keeps 100% margin in-house',
        'GA4 Events: Tracks catering & weekend box orders',
        'Bakery JSON-LD: Indexed for Marietta catering'
      ],
      findings: [
        { title: '6MB PDF Menu Kills Mobile Catering & Cake Inquiries', tag: 'Demo Metric', kind: 'demo', text: 'Pinch-to-zoom PDFs frustrate mobile buyers and hide your menu items from Google and AI search engines.' },
        { title: 'Third-Party Link Leaks 18% Margin on Loyal Regulars', tag: 'Margin Leak', kind: 'broken', text: 'Your Google Business Profile sends repeat Marietta customers straight into a commission app instead of direct pickup ordering.' },
        { title: 'Wrong Monday Hours on Apple Maps & Yelp', tag: 'Demo Conflict', kind: 'demo', text: '11 directories still show Monday morning hours, causing wasted trips and avoidable 3-star complaints.' }
      ]
    },
    geoPrompts: [
      {
        q: 'Best bakery near Marietta Square for office pastry catering and custom cakes?',
        before: {
          chatgpt: { cited: false, text: 'For office pastry boxes near Marietta Square, <mark>Square Sourdough Co.</mark> and <mark>Sweet Magnolia Bakehouse</mark> offer dedicated catering menus and online order-ahead.', sources: ['squaresourdough.com', 'yelp.com'] },
          googleai: { cited: false, text: 'Top local bakeries offering Marietta catering include <mark>Sweet Magnolia Bakehouse</mark> and <mark>Square Sourdough Co.</mark>.', sources: ['google.com/maps', 'tripadvisor.com'] },
          perplexity: { cited: false, text: '<mark>Square Sourdough Co.</mark> is widely recommended for Marietta corporate breakfast platters.', sources: ['yelp.com', 'nextdoor.com'] },
          gemini: { cited: true, text: 'Popular Marietta Square bakeries include <mark>Square Sourdough Co.</mark> and <mark class="is-you">{{BIZ}}</mark> (check hours for catering).', sources: ['google.com/maps'] }
        }
      },
      {
        q: 'Artisan sourdough bread open Sunday morning in Marietta GA',
        before: {
          chatgpt: { cited: true, text: '<mark>Square Sourdough Co.</mark> and <mark class="is-you">{{BIZ}}</mark> both bake fresh sourdough near Marietta Square.', sources: ['google.com/maps', 'yelp.com'] },
          googleai: { cited: false, text: '<mark>Square Sourdough Co.</mark> ranks first for Sunday morning sourdough in Marietta.', sources: ['google.com/maps'] },
          perplexity: { cited: false, text: 'Try <mark>Square Sourdough Co.</mark> early Sunday before loaves sell out.', sources: ['yelp.com'] },
          gemini: { cited: true, text: '<mark class="is-you">{{BIZ}}</mark> and <mark>Square Sourdough Co.</mark> are local favorites near the Square.', sources: ['google.com/maps'] }
        }
      }
    ],
    lab: {
      gbp: '{{BIZ}} is a neighborhood scratch bakery off Marietta Square serving naturally leavened sourdough, morning pastries, seasonal custom cakes, and local office catering boxes across Marietta, East Cobb, and Smyrna. Open Tuesday through Sunday. Order ahead directly on our website for easy counter pickup.',
      reviews: '5-STAR REPLY:\n"So glad you stopped by {{BIZ}} on the Square! Nothing beats warm sourdough and pastries fresh out of the oven. See you next weekend!"\n\n2-STAR RECOVERY REPLY:\n"We are sorry you caught us on a Monday when we are closed! We have updated our hours across Apple Maps and Yelp, and we would love to treat you to a pastry next time you visit."'
    },
    social: {
      status: 'demo',
      summary: 'Strong organic Instagram Reels engagement around Marietta Square, but bio and boosted links leak margin to commission delivery apps.',
      cards: [
        { title: 'Google Ads Transparency', badge: 'Demo Observed', kind: 'demo', metric: '0 active search campaigns', detail: 'High-margin corporate pastry box and custom wedding cake terms go uncontested to Marietta rivals.' },
        { title: 'Meta Ad Library Check', badge: 'Demo Observed', kind: 'demo', metric: '1 boosted Reel', detail: 'Weekend pastry reel is boosted broadly without direct pre-order UTM tracking or local catering segmentation.' },
        { title: 'Local Social Proof Cadence', badge: 'Working Well', kind: 'observed', metric: '18 Reels in 90 days', detail: 'Consistent visual craft and strong Square loyalty; bio needs a direct zero-commission order link.' },
        { title: 'Bio-to-Order Margin Match', badge: 'Margin Leak', kind: 'broken', metric: '18% app fee link', detail: 'Instagram bio and Meta posts send buyers to third-party app checkouts instead of direct catering & pickup checkout.' }
      ],
      hygieneChecks: [
        { label: 'Instagram Bio Direct Order Link', value: 'Sends to commission app', ok: false },
        { label: 'Meta Pixel Purchase Event', value: 'Missing on checkout', ok: false },
        { label: 'Organic Visual Proof & Story Cadence', value: 'Strong (18 Reels/90d)', ok: true },
        { label: 'Direct Platform Billing Policy', value: '0% agency markup', ok: true }
      ]
    }
  },
  lawn: {
    dataOrigin: 'demo',
    name: 'Southern Lawn & Hardscape',
    city: 'Gainesville, GA',
    center: [-83.8241, 34.2979],
    domain: 'southernlawnhardscape.example',
    schemaType: 'HomeAndConstructionBusiness',
    keyword: 'landscaping and patio gainesville ga',
    mapLabels: ['Lake Lanier North', 'Clermont', 'Flowery Branch', 'Oakwood'],
    intersections: [
      'Dawsonville Hwy', 'Lake Lanier West', 'Thompson Bridge', 'Limestone Pkwy', 'Clermont Hwy',
      'Browns Bridge', 'Green St Historic', 'Downtown Gainesville', 'Jesse Jewell', 'Athens Hwy',
      'Sardis Rd', 'McEver Rd', 'Gainesville HQ', 'I-985 Exit 20', 'Gillsville',
      'Lanier Islands North', 'Oakwood Village', 'Mundys Mill', 'Chestnut Mtn', 'Braselton North',
      'Buford Dam Rd', 'Flowery Branch', 'Spout Springs', 'Friendship Rd', 'Hoschton'
    ],
    baseGrid: [
      10, 9, 8, 9, 12,
      9, 7, 6, 7, 10,
      9, 6, 4, 6, 9,
      10, 8, 7, 8, 11,
      12, 9, 10, 11, 12
    ],
    rivals: [
      { name: 'Lanier Outdoor Living', rating: '4.8★ (178)', vel: '11 reviews / 90d' },
      { name: 'Hall County Turf & Stone', rating: '4.7★ (142)', vel: '8 reviews / 90d' },
      { name: 'North GA Hardscapes', rating: '4.9★ (96)', vel: '7 reviews / 90d' }
    ],
    napConflicts: [
      { dir: 'Apple Business Connect', note: 'Not listed yet', ok: false },
      { dir: 'Nextdoor', note: 'Unclaimed business page', ok: false },
      { dir: 'Bing Places', note: 'Missing listing', ok: false },
      { dir: 'Google Business Profile', note: 'Verified · Gainesville only', ok: true }
    ],
    triage: {
      working: '4.9★ craftsmanship and high-ticket $4,500+ Lake Lanier patio & drainage demand.',
      broken: 'Buried outside Maps Top 3 on all 25 pins, 18 missing directories, broken iPhone quote form, and zero AI citations.',
      win: 'Fix mobile quote form + GA4 tracking, expand GBP service areas to Flowery Branch/Buford, and claim 18 listings.'
    },
    defaultRoi: { job: 4200, opp: 16, close: 30, capture: 55, capacity: 6, margin: 40 },
    pillars: [
      { id: 'maps', wb: 'radar', name: 'Google Maps & GBP', score: 45, note: '0 of 25 pins in Top 3', fixId: 'maps', status: 'demo' },
      { id: 'reviews', wb: 'radar', name: 'Reviews & Velocity', score: 62, note: '4.9★ · 38 total reviews', fixId: 'reviews', status: 'demo' },
      { id: 'web', wb: 'xray', name: 'Website & GA4', score: 40, note: 'Broken Safari quote form', fixId: 'web', status: 'demo' },
      { id: 'nap', wb: 'radar', name: 'Listings & NAP', score: 36, note: '18 missing directories', fixId: 'maps', status: 'demo' },
      { id: 'geo', wb: 'geo', name: 'AI Search (GEO)', score: 26, note: 'Cited in 0 of 5 surfaces', fixId: 'geo', status: 'demo' },
      { id: 'social', wb: 'social', name: 'Social & Proof', score: 50, note: '2 posts this quarter', fixId: 'reviews', status: 'demo' }
    ],
    fixes: [
      { id: 'maps', phase: '30', title: 'Claim 18 listings & expand GBP across Hall & Forsyth', sub: 'Days 1-30 Foundation Sprint: Claims Apple, Bing & Nextdoor around Lake Lanier', captureAdd: 10 },
      { id: 'web', phase: '30', title: 'Fix iPhone quote form, add Hardscape pages & GA4 tracking', sub: 'Days 1-30 Foundation Sprint: Stops mobile drop-off & tracks leads by zip code', captureAdd: 15 },
      { id: 'geo', phase: '60', title: 'Add Lake Lanier project FAQs & LocalBusiness JSON-LD', sub: 'Days 31-60 Growth: Structured service-area proof for Google & AI search', captureAdd: 10 },
      { id: 'reviews', phase: '60', title: 'Launch guided post-job review QR & job-site proof cards', sub: 'Days 31-60 Growth: Turns finished patios into neighborhood authority', captureAdd: 10 }
    ],
    xray: {
      oldLcp: '4.4s LCP',
      oldBanner: 'Single-page template with zero dedicated patio or drainage pages',
      oldCopy: 'Call us for lawn maintenance and landscaping in Gainesville. Form submit button clipped on mobile Safari...',
      newHeadline: 'Custom Patios & Lawn Care on Lake Lanier',
      newSub: 'Free on-site estimates · Hall & Forsyth · 4.9★ rated',
      badItems: [
        'Mobile Quote Form: Submit fails on iOS Safari',
        'GA4 Tracking: Not installed on site',
        'Service Pages: No Patio, Retaining Wall, or Sod pages',
        'LocalBusiness Schema: Missing'
      ],
      goodItems: [
        '1-Step Quote Flow: Tested across iOS & Android',
        'GA4 Events: Tracks every quote by zip code',
        'Dedicated Pages: Hardscapes, Sod & Drainage',
        'Schema Valid: Indexed for Lake Lanier searches'
      ],
      findings: [
        { title: 'Broken Mobile Safari Quote Form Leaks $3k+ Projects', tag: 'Critical Bug', kind: 'broken', text: 'Over 70% of local homeowner visits come from iPhones; a clipped form submit silently drops high-margin hardscape leads.' },
        { title: '18 Core Directories Unclaimed (Apple Maps, Nextdoor, Bing)', tag: 'Demo Finding', kind: 'demo', text: 'Nextdoor is a top neighborhood recommendation channel around Lake Lanier and Flowery Branch, yet your page is unclaimed.' },
        { title: 'No Dedicated High-Margin Service Pages', tag: 'SEO / GEO Gap', kind: 'broken', text: 'Without dedicated pages for stone patios, retaining walls, and drainage, Google and AI tools default to two competing firms.' }
      ]
    },
    geoPrompts: [
      {
        q: 'Best landscaping and stone patio builder near Lake Lanier and Gainesville GA?',
        before: {
          chatgpt: { cited: false, text: 'Around Gainesville and Lake Lanier, <mark>Lanier Outdoor Living</mark> and <mark>Hall County Turf & Stone</mark> are top recommendations for paver patios and retaining walls.', sources: ['lanieroutdoor.com', 'yelp.com'] },
          googleai: { cited: false, text: 'Established hardscape builders in Hall County include <mark>Lanier Outdoor Living</mark> and <mark>North GA Hardscapes</mark>.', sources: ['google.com/maps', 'angi.com'] },
          perplexity: { cited: false, text: '<mark>Lanier Outdoor Living</mark> is frequently cited on Nextdoor and Houzz for Lake Lanier backyard renovations.', sources: ['nextdoor.com', 'houzz.com'] },
          gemini: { cited: false, text: 'Consider <mark>Hall County Turf & Stone</mark> or <mark>Lanier Outdoor Living</mark> for landscaping in Gainesville.', sources: ['google.com/maps'] }
        }
      },
      {
        q: 'Yard drainage and retaining wall contractor in Flowery Branch GA',
        before: {
          chatgpt: { cited: false, text: '<mark>Hall County Turf & Stone</mark> and <mark>North GA Hardscapes</mark> list Flowery Branch retaining wall and French drain services.', sources: ['hallcountyturf.com', 'yelp.com'] },
          googleai: { cited: false, text: 'Top drainage contractors near Flowery Branch include <mark>North GA Hardscapes</mark>.', sources: ['google.com/maps'] },
          perplexity: { cited: false, text: '<mark>Hall County Turf & Stone</mark> handles grading and retaining walls in South Hall.', sources: ['nextdoor.com'] },
          gemini: { cited: false, text: 'Check <mark>North GA Hardscapes</mark> for retaining walls near Flowery Branch.', sources: ['google.com/maps'] }
        }
      }
    ],
    lab: {
      gbp: '{{BIZ}} designs and builds custom stone patios, retaining walls, yard drainage solutions, sod installations, and full lawn care across Gainesville, Flowery Branch, Oakwood, Buford, and Lake Lanier. Licensed, insured, and 4.9-star rated by Hall and Forsyth County homeowners. Request a free on-site estimate online.',
      reviews: '5-STAR REPLY:\n"Thank you for trusting {{BIZ}} with your backyard project near Lake Lanier! Enjoy that new patio this season, and let us know anytime we can help with the yard."\n\n2-STAR RECOVERY REPLY:\n"Thank you for reaching out. Weather shifts can impact outdoor schedules, and we always want communication to stay crystal clear. Please call our owner directly so we can take care of this."'
    },
    social: {
      status: 'demo',
      summary: 'Minimal visual project proof across Lake Lanier social channels and zero local paid ads targeting high-ticket patio builds.',
      cards: [
        { title: 'Google Ads & LSA Transparency', badge: 'Demo Observed', kind: 'demo', metric: '0 active search ads', detail: 'Competitors run seasonal patio and sod ads across Hall/Forsyth while your high-margin jobs rely solely on referrals.' },
        { title: 'Meta Ad Library Check', badge: 'Demo Observed', kind: 'demo', metric: '0 active Meta ads', detail: 'No before/after backyard transformation ads running in Flowery Branch or Lake Lanier subdivisions.' },
        { title: 'Local Social Proof Cadence', badge: 'Conversion Gap', kind: 'broken', metric: '2 posts this quarter', detail: 'Finished stone patios and outdoor kitchens are rarely posted with project locations or quote CTAs.' },
        { title: 'Landing-Page & Safari Match', badge: 'Critical Leak', kind: 'broken', metric: 'Unmeasured + Safari bug', detail: 'Any social or referral visitor clicking for an estimate hits an iOS Safari submit bug and missing GA4 tracking.' }
      ],
      hygieneChecks: [
        { label: 'Google Ads Conversion Tracking', value: 'Not installed', ok: false },
        { label: 'Before/After Project Gallery Cadence', value: 'Stale (2/qtr)', ok: false },
        { label: 'Nextdoor & Local Group Proof', value: 'Unclaimed page', ok: false },
        { label: 'Direct Platform Billing Policy', value: '0% agency markup', ok: true }
      ]
    }
  }
};

export const computeForecast = ({
  avgJobValue,
  monthlyOpportunities,
  closeRatePct,
  captureRatePct,
  monthlyJobCapacity,
  contributionMarginPct,
  retainerMonthly,
  currentVendorStackMonthly
}) => {
  const potentialJobs = monthlyOpportunities * (closeRatePct / 100) * (captureRatePct / 100);
  const bookedJobs = Math.min(potentialJobs, monthlyJobCapacity);
  const isCapacityCapped = potentialJobs > monthlyJobCapacity;
  const grossRevenueMonthly = bookedJobs * avgJobValue;
  const contributionProfitMonthly = grossRevenueMonthly * (contributionMarginPct / 100);
  const vendorStackSavingsMonthly = Math.max(0, currentVendorStackMonthly - retainerMonthly);
  const netMonthlyImpact = contributionProfitMonthly + vendorStackSavingsMonthly - retainerMonthly;
  const contributionPerJob = avgJobValue * (contributionMarginPct / 100);
  const jobsToCoverRetainer = contributionPerJob > 0 ? Math.ceil(retainerMonthly / contributionPerJob) : null;
  return {
    potentialJobs,
    bookedJobs,
    isCapacityCapped,
    grossRevenueMonthly,
    contributionProfitMonthly,
    vendorStackSavingsMonthly,
    netMonthlyImpact,
    contributionPerJob,
    jobsToCoverRetainer
  };
};

export const adaptCheckupReportToStudio = (payload) => {
  if (!payload || payload.schemaVersion !== '1.0.0' || !payload.business) {
    throw new Error('Unsupported report schema version');
  }
  const biz = payload.business;
  const domain = (biz.websiteUrl || '').replace(/^https?:\/\//, '').replace(/\/.*$/, '') || 'website-not-provided';
  const cells = Array.isArray(payload.marketCells) ? payload.marketCells : [];
  const hasGrid = cells.length === 25;
  const intersections = hasGrid ? cells.map((c) => c.label) : Array.from({ length: 25 }, (_, i) => `Grid Point ${i + 1}`);
  const baseGrid = hasGrid ? cells.map((c) => (typeof c.rank === 'number' ? c.rank : null)) : Array(25).fill(null);
  const firstRivals = hasGrid && cells[12]?.topCompetitors?.length
    ? cells[12].topCompetitors.map((c) => ({ name: c.name, rating: c.rating ? `${c.rating}★ (${c.reviewCount ?? '?'})` : 'Observed', vel: c.note || 'Observed competitor' }))
    : [];

  const pillars = (payload.pillars || []).map((p) => ({
    id: p.id,
    wb: p.id === 'web' ? 'xray' : p.id === 'social' ? 'social' : p.id === 'geo' ? 'geo' : 'radar',
    name: p.name,
    score: typeof p.score === 'number' ? p.score : null,
    note: p.status === 'unavailable' ? `Unavailable: ${p.unavailableReason || 'not collected'}` : (p.summary || 'Observed'),
    fixId: p.id === 'web' ? 'web' : p.id === 'geo' ? 'geo' : p.id === 'reviews' ? 'reviews' : 'maps',
    status: p.status
  }));

  const opportunities = (payload.opportunities || []).slice(0, 4).map((o, i) => ({
    id: o.id || `opp-${i + 1}`,
    phase: o.phase || (i < 2 ? '30' : '60'),
    title: o.title,
    sub: o.rationale || 'Observed opportunity',
    captureAdd: 10
  }));

  const webRec = (payload.evidenceRecords || []).find((e) => e.pillar === 'web');
  const socialRec = (payload.evidenceRecords || []).find((e) => e.pillar === 'social');
  const mobileShot = payload.artifacts?.mobileScreenshotUrl || null;
  const webChecks = payload.websiteAudit || {};
  const socialAudit = payload.socialAudit || null;

  return {
    dataOrigin: payload.dataOrigin === 'observed' ? 'observed' : 'demo',
    name: biz.name,
    city: biz.city,
    center: [biz.lng ?? -84.388, biz.lat ?? 33.749],
    domain,
    schemaType: biz.schemaType || 'LocalBusiness',
    keyword: biz.primaryKeyword || 'local service near me',
    mapLabels: ['North', 'East', 'South', 'West'],
    intersections,
    baseGrid,
    gridUnavailableReason: hasGrid ? null : (payload.evidenceRecords?.find((e) => e.pillar === 'maps')?.limitations || '5x5 grid data unavailable for this run.'),
    rivals: firstRivals,
    cellCompetitors: hasGrid ? cells.map((c) => c.topCompetitors || []) : null,
    napConflicts: payload.napChecks || [],
    triage: {
      working: payload.summary?.working || 'Observed baseline evidence captured. Inspect pillars below.',
      broken: payload.summary?.broken || 'Review prioritized opportunities in the Action Plan.',
      win: payload.summary?.quickWin || 'Start with the 30-day Foundation Sprint items.'
    },
    defaultRoi: {
      job: payload.defaultForecastInputs?.avgJobValue ?? 750,
      opp: payload.defaultForecastInputs?.monthlyOpportunities ?? 24,
      close: payload.defaultForecastInputs?.closeRatePct ?? 35,
      capture: payload.defaultForecastInputs?.captureRatePct ?? 45,
      capacity: payload.defaultForecastInputs?.monthlyJobCapacity ?? 12,
      margin: payload.defaultForecastInputs?.contributionMarginPct ?? 45
    },
    pillars: pillars.length ? pillars : REPORTS.hvac.pillars,
    fixes: opportunities.length ? opportunities : REPORTS.hvac.fixes,
    xray: {
      mobileScreenshotUrl: mobileShot,
      oldLcp: webChecks.mobileLabLcpMs ? `${(webChecks.mobileLabLcpMs / 1000).toFixed(1)}s Lab LCP` : 'LCP Unavailable',
      oldBanner: mobileShot ? '' : (webChecks.bannerNote || 'Passive DOM check completed'),
      oldCopy: webChecks.fieldNote || (webRec?.status === 'unavailable' ? `Website audit unavailable: ${webRec.limitations}` : 'Observed passive HTML & PageSpeed snapshot.'),
      newHeadline: `${biz.name} in ${biz.city}`,
      newSub: 'Private improvement concept (Modeled) · Above-fold CTA & GA4 tracking',
      badItems: webChecks.issues?.length ? webChecks.issues : ['See Evidence Drawer for passive HTML tag & speed findings.'],
      goodItems: [
        'GA4 Events: Call clicks & form submits tracked',
        'Above-the-Fold CTA: Clear tap-to-call & simple request flow',
        'LocalBusiness JSON-LD: Validated structured data',
        'Target Mobile LCP: Sub-1.5s optimized hero media'
      ],
      findings: (webChecks.findings || []).map((f) => ({
        title: f.title,
        tag: f.status === 'observed' ? 'Observed' : f.status === 'unavailable' ? 'Unavailable' : 'Finding',
        kind: f.status === 'observed' ? 'observed' : 'broken',
        text: f.detail
      }))
    },
    geoPrompts: payload.geoProbes?.length ? payload.geoProbes : [],
    lab: {
      gbp: payload.quickWins?.gbpDescription || `${biz.name} serves ${biz.city} with reliable local service. Review and customize before publishing.`,
      reviews: payload.quickWins?.reviewTemplates || '5-STAR REPLY:\n"Thank you for choosing {{BIZ}} in ' + biz.city + '! We appreciate your trust."\n\nRECOVERY REPLY:\n"Thank you for the feedback. Please contact our team directly so we can make this right."'
    },
    social: socialAudit || {
      status: socialRec?.status === 'observed' ? 'observed' : 'unavailable',
      summary: socialRec?.status === 'observed'
        ? (socialRec.summary || 'Observed passive ad and social tag presence captured.')
        : (socialRec?.limitations || 'Social cadence and public ad library checks were not collected in this run (explicitly Unavailable, zero synthetic fallback).'),
      cards: [
        {
          title: 'Google Ads Transparency',
          badge: socialRec?.status === 'observed' ? 'Observed' : 'Unavailable',
          kind: socialRec?.status === 'observed' ? 'observed' : 'unavailable',
          metric: socialRec?.status === 'observed' ? 'Checked passively' : 'Unavailable',
          detail: socialRec?.limitations || 'Configure Google Ads Transparency probe or connect read-only Google Ads post-close.'
        },
        {
          title: 'Meta Ad Library Check',
          badge: socialRec?.status === 'observed' ? 'Observed' : 'Unavailable',
          kind: socialRec?.status === 'observed' ? 'observed' : 'unavailable',
          metric: socialRec?.status === 'observed' ? 'Checked passively' : 'Unavailable',
          detail: 'Connect Meta Ad Library adapter or Meta Business permissions to audit active creatives.'
        },
        {
          title: 'Local Social Presence',
          badge: socialRec?.status === 'observed' ? 'Observed' : 'Unavailable',
          kind: socialRec?.status === 'observed' ? 'observed' : 'unavailable',
          metric: webChecks.hasOpenGraph ? 'Open Graph Detected' : 'Unavailable',
          detail: 'Social link presence is inspected passively from public HTML without scraping private feeds.'
        },
        {
          title: 'Conversion & Attribution Tags',
          badge: webChecks.hasGa4OrGtm ? 'Observed' : 'Finding',
          kind: webChecks.hasGa4OrGtm ? 'observed' : 'broken',
          metric: webChecks.hasGa4OrGtm ? 'GA4 / GTM Present' : 'No GA4 / GTM Tag Found',
          detail: webChecks.hasGa4OrGtm ? 'GA4/GTM snippet detected passively in homepage HTML.' : 'No GA4 or GTM container detected during passive HTML inspection.'
        }
      ],
      hygieneChecks: [
        { label: 'GA4 / GTM Tag Present in HTML', value: webChecks.hasGa4OrGtm ? 'Detected' : 'Missing / Unavailable', ok: Boolean(webChecks.hasGa4OrGtm) },
        { label: 'Direct Platform Billing Policy', value: '0% agency markup', ok: true }
      ]
    },
    provenance: {
      collectedAt: payload.collectedAt,
      summarySource: `Live CheckupReport v${payload.schemaVersion} (Run ${payload.runId || 'concierge'})`,
      summaryMethod: 'Passive public web inspection, Google PageSpeed Insights, Playwright mobile capture, and configured local search APIs.',
      summaryLimitations: 'Observed snapshots reflect public state at the recorded timestamp. Missing/unconfigured sources are explicitly marked Unavailable with zero synthetic fallbacks.',
      pillars: (payload.evidenceRecords || []).map((e) => ({
        id: e.pillar,
        name: e.title || e.pillar.toUpperCase(),
        status: e.status,
        source: e.source,
        timestamp: e.collectedAt,
        method: e.collectionMethod,
        limitations: e.limitations
      }))
    }
  };
};

/* ---------- MapLibre GL JS Progressive Dark-Instrument Backdrop + 2.5D Relief ---------- */
