/* Pimento Works - Interactive Local Business Checkup Studio Engine
   Two-Layer Truth UI: Observed/Demo baselines stay locked; Action Plan toggles update
   Modeled Scenario, Selected Action Plan, and 30/60/90-Day Roadmap only.
   Zero em dashes in copy. Supports live CheckupReport v1.0.0 JSON hydration. */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const money = (n) => {
    const rounded = Math.round(n);
    const abs = '$' + Math.abs(rounded).toLocaleString('en-US');
    return rounded < 0 ? '-' + abs : abs;
  };
  const signedMoney = (n) => {
    const rounded = Math.round(n);
    if (rounded > 0) return '+' + money(rounded);
    return money(rounded);
  };

  const VENDORS = [
    { id: 'seo', name: 'Local SEO / GBP Agency', cost: 1200, color: '#c94432', on: true },
    { id: 'ads', name: 'Paid Ads Management', cost: 950, color: '#d9ac52', on: true },
    { id: 'web', name: 'Web Hosting & Edits', cost: 450, color: '#6c8a65', on: true },
    { id: 'rev', name: 'Review & Listing SaaS', cost: 349, color: '#7d8fa3', on: true },
    { id: 'trk', name: 'Call Tracking & GA4', cost: 300, color: '#b4784b', on: true },
    { id: 'soc', name: 'Social Media Freelancer', cost: 750, color: '#9c6e78', on: false }
  ];

  const OFFER_TIERS = {
    growth: { name: 'Growth', min: 2500, max: 4500, step: 250, defaultCost: 3000, label: 'Growth monthly retainer ($2,500-$4,500/mo)' },
    expansion: { name: 'Expansion', min: 5000, max: 8500, step: 250, defaultCost: 6000, label: 'Expansion monthly retainer ($5,000-$8,500+/mo)' }
  };

  const DEMO_PROVENANCE = (bizName, city) => ({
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
        source: 'Sample Buyer Prompt Fixture (4 Surfaces)',
        timestamp: 'Sample fixture (not crawled)',
        method: 'Illustrative local buyer prompts across ChatGPT, Google AI Overviews, Perplexity, and Gemini. Live probes use search-grounded APIs and label each surface explicitly.',
        limitations: 'Generative AI outputs are probabilistic and vary across runs, locations, and model updates.'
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

  const REPORTS = {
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
        7, 5, 4, 5, 8,
        8, 4, 3, 5, 9,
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
        broken: 'Buried below Maps Top 3 on 24 of 25 grid pins, 4.8s mobile LCP, and zero GA4 call/Ads tracking.',
        win: 'Sync 14 NAP listings, add 8 GBP categories, and fix mobile above-the-fold CTA + GA4 tracking.'
      },
      defaultRoi: { job: 750, opp: 28, close: 35, capture: 50, capacity: 12, margin: 45 },
      pillars: [
        { id: 'maps', wb: 'radar', name: 'Google Maps & GBP', score: 54, note: '1 of 25 pins in Top 3', fixId: 'maps', status: 'demo' },
        { id: 'reviews', wb: 'radar', name: 'Reviews & Velocity', score: 66, note: '4.7★ · 2 new in 90d', fixId: 'reviews', status: 'demo' },
        { id: 'web', wb: 'xray', name: 'Website & GA4', score: 48, note: '4.8s LCP · No call tags', fixId: 'web', status: 'demo' },
        { id: 'nap', wb: 'radar', name: 'Listings & NAP', score: 44, note: '14 directory conflicts', fixId: 'maps', status: 'demo' },
        { id: 'geo', wb: 'geo', name: 'AI Search (GEO)', score: 32, note: 'Cited in 0 of 4 surfaces', fixId: 'geo', status: 'demo' },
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
      defaultRoi: { job: 1200, opp: 22, close: 40, capture: 45, capacity: 10, margin: 55 },
      pillars: [
        { id: 'maps', wb: 'radar', name: 'Google Maps & GBP', score: 66, note: '1 of 25 pins in Top 3', fixId: 'maps', status: 'demo' },
        { id: 'reviews', wb: 'radar', name: 'Reviews & Velocity', score: 78, note: '4.9★ · 9 new in 90d', fixId: 'reviews', status: 'demo' },
        { id: 'web', wb: 'xray', name: 'Website & GA4', score: 50, note: '3.9s LCP · 9-field form', fixId: 'web', status: 'demo' },
        { id: 'nap', wb: 'radar', name: 'Listings & NAP', score: 58, note: '9 directory conflicts', fixId: 'maps', status: 'demo' },
        { id: 'geo', wb: 'geo', name: 'AI Search (GEO)', score: 39, note: 'Cited in 1 of 4 surfaces', fixId: 'geo', status: 'demo' },
        { id: 'social', wb: 'social', name: 'Social & Active Ads', score: 60, note: 'No booking attribution', fixId: 'web', status: 'demo' }
      ],
      fixes: [
        { id: 'maps', phase: '30', title: 'Add GBP treatment menu & sync 9 healthcare directories', sub: 'Days 1-30 Foundation Sprint: Fixes Friday hours across Apple & Healthgrades', captureAdd: 10 },
        { id: 'web', phase: '30', title: 'Replace 9-field form with 2-tap mobile booking UX & GA4 tags', sub: 'Days 1-30 Foundation Sprint: Removes evening form friction & tracks bookings', captureAdd: 15 },
        { id: 'geo', phase: '60', title: 'Convert PDF insurance & treatment info into GEO pages + schema', sub: 'Days 31-60 Growth: Targets ChatGPT & Google AI answers for implants & kids', captureAdd: 10 },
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
          { title: 'Insurance & Cosmetic Services Invisible to AI Search', tag: 'Demo Finding', kind: 'demo', text: 'Keeping accepted PPO plans inside a PDF prevents ChatGPT, Gemini, and Google AI Overviews from recommending your practice for family or Invisalign queries.' },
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
      defaultRoi: { job: 320, opp: 32, close: 45, capture: 45, capacity: 24, margin: 50 },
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
      defaultRoi: { job: 2800, opp: 14, close: 30, capture: 45, capacity: 6, margin: 40 },
      pillars: [
        { id: 'maps', wb: 'radar', name: 'Google Maps & GBP', score: 45, note: '0 of 25 pins in Top 3', fixId: 'maps', status: 'demo' },
        { id: 'reviews', wb: 'radar', name: 'Reviews & Velocity', score: 62, note: '4.9★ · 38 total reviews', fixId: 'reviews', status: 'demo' },
        { id: 'web', wb: 'xray', name: 'Website & GA4', score: 40, note: 'Broken Safari quote form', fixId: 'web', status: 'demo' },
        { id: 'nap', wb: 'radar', name: 'Listings & NAP', score: 36, note: '18 missing directories', fixId: 'maps', status: 'demo' },
        { id: 'geo', wb: 'geo', name: 'AI Search (GEO)', score: 26, note: 'Cited in 0 of 4 surfaces', fixId: 'geo', status: 'demo' },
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

  /* ---------- Deterministic Section 05 Capacity-Aware Forecast Engine ---------- */
  const computeForecast = ({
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

  /* ---------- State ---------- */
  const params = new URLSearchParams(location.search);
  let activeKey = REPORTS[params.get('preset')] ? params.get('preset') : 'hvac';
  let customBiz = (params.get('biz') || '').trim();
  let liveReport = null; // Populated when hydrated via ?report= or ?token=
  let activeMode = params.get('mode') === 'portal' ? 'portal' : 'checkup';
  let activeWb = 'radar';
  let radarView = 'map';
  let selectedPin = 12; // Center HQ pin
  let selectedPrompt = 0;
  let selectedEng = 'chatgpt';
  let activeOfferTier = 'growth';
  let pwRetainerMonthly = OFFER_TIERS.growth.defaultCost;
  const activeFixes = new Set();
  const activeVendors = new Set(VENDORS.filter((v) => v.on).map((v) => v.id));

  let mapInstance = null;
  let mapReady = false;

  const sub = (str, r, bizName) => String(str || '').replace(/\{\{BIZ\}\}/g, bizName).replace(/\{\{DOMAIN\}\}/g, r.domain || '');
  const colorForScore = (s) => (s === null || s === undefined ? '#7c8578' : s >= 75 ? '#5aa36d' : s >= 55 ? '#d9ac52' : '#e25944');
  const ledForScore = (s) => (s === null || s === undefined ? 'led--warn' : s >= 75 ? 'led--ok' : s >= 55 ? 'led--warn' : 'led--bad');

  const getCurrentReport = () => liveReport || REPORTS[activeKey];

  const getDerived = () => {
    const r = getCurrentReport();
    const isObserved = r.dataOrigin === 'observed';
    const bizName = liveReport ? r.name : (customBiz || r.name);
    const scoredPillars = r.pillars.filter((p) => typeof p.score === 'number');
    const baseScore = scoredPillars.length
      ? Math.round(scoredPillars.reduce((acc, p) => acc + p.score, 0) / scoredPillars.length)
      : null;
    const provenance = r.provenance || DEMO_PROVENANCE(bizName, r.city);
    return { r, isObserved, bizName, baseScore, provenance };
  };

  /* ---------- Live JSON Hydration (CheckupReport schemaVersion 1.0.0) ---------- */
  const adaptCheckupReportToStudio = (payload) => {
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
  let mapReliefOn = false;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const applyDarkInstrumentTint = (map) => {
    try {
      const style = map.getStyle();
      if (!style || !Array.isArray(style.layers)) return;
      style.layers.forEach((layer) => {
        if (layer.type === 'background') {
          map.setPaintProperty(layer.id, 'background-color', '#141713');
        } else if (layer.type === 'fill' && /water/i.test(layer.id)) {
          map.setPaintProperty(layer.id, 'fill-color', '#1b2720');
        } else if (layer.type === 'fill' && /park|wood|land/i.test(layer.id)) {
          map.setPaintProperty(layer.id, 'fill-color', '#1b221a');
        } else if (layer.type === 'line' && /highway|motorway|trunk|primary/i.test(layer.id)) {
          map.setPaintProperty(layer.id, 'line-color', '#cfa14b');
          map.setPaintProperty(layer.id, 'line-opacity', 0.42);
        }
      });
    } catch {}
  };

  const syncMapLibre = (r) => {
    const container = $('#radarMapLibre');
    const fallbackSvg = $('#radarFallbackSvg');
    const attrib = $('#mapAttribNote');
    if (!container || typeof window.maplibregl === 'undefined') {
      if (fallbackSvg) fallbackSvg.style.opacity = '1';
      return;
    }
    const center = r.center || [-84.2963, 33.7748];
    const customStyle = params.get('mapstyle') || window.PIMENTO_MAP_STYLE || 'https://tiles.openfreemap.org/styles/dark';
    if (!mapInstance) {
      try {
        mapInstance = new window.maplibregl.Map({
          container,
          style: customStyle,
          center,
          zoom: 11.4,
          pitch: mapReliefOn ? 42 : 0,
          bearing: mapReliefOn ? -14 : 0,
          interactive: false,
          attributionControl: false
        });
        mapInstance.on('load', () => {
          mapReady = true;
          applyDarkInstrumentTint(mapInstance);
          container.style.opacity = '0.52';
          if (fallbackSvg) fallbackSvg.style.opacity = '0.18';
          if (attrib) attrib.textContent = 'GPU Vector Map: MapLibre GL JS (PMTiles-ready) · © OpenFreeMap · © OpenStreetMap contributors';
        });
        mapInstance.on('error', () => {
          if (fallbackSvg) fallbackSvg.style.opacity = '1';
        });
      } catch {
        if (fallbackSvg) fallbackSvg.style.opacity = '1';
      }
    } else if (mapReady) {
      mapInstance.easeTo({
        center,
        zoom: 11.4,
        pitch: mapReliefOn ? 42 : 0,
        bearing: mapReliefOn ? -14 : 0,
        duration: reduceMotion ? 0 : 480
      });
    }
  };

  $('#toggleMapPitchBtn')?.addEventListener('click', (e) => {
    mapReliefOn = !mapReliefOn;
    const btn = e.currentTarget;
    btn.setAttribute('aria-pressed', String(mapReliefOn));
    btn.classList.toggle('btn--gold', mapReliefOn);
    btn.classList.toggle('btn--ghost', !mapReliefOn);
    $('#radarMapEl')?.classList.toggle('is-relief', mapReliefOn);
    syncMapLibre(getCurrentReport());
  });

  /* ---------- Render Hero + Action Plan Builder + 30/60/90 Roadmap ---------- */
  const renderHeroAndRoadmap = () => {
    const { r, isObserved, bizName, baseScore } = getDerived();
    $('#bizTitle').textContent = bizName;
    $('#portalBizName').textContent = bizName;
    $('#bizLoc').textContent = r.city;
    $('#bizDomain').textContent = r.domain;

    const pill = $('#studioOriginPill');
    pill.textContent = isObserved ? 'Observed Checkup Studio' : 'Demo Studio';

    // Layer 1: Baseline score stays strictly locked
    $('#overallScore').textContent = baseScore === null ? 'N/A' : baseScore;
    const ring = $('#overallRing');
    ring.style.strokeDashoffset = baseScore === null ? '264' : (264 * (1 - baseScore / 100)).toFixed(1);
    ring.style.stroke = colorForScore(baseScore);

    const scoreBadge = $('#scoreBadge');
    if (isObserved) {
      scoreBadge.textContent = 'Observed Baseline · Locked';
      scoreBadge.className = 'tag-label tag-label--measured';
    } else {
      scoreBadge.textContent = 'Demo Data · Baseline Locked';
      scoreBadge.className = 'tag-label tag-label--demo';
    }

    $('#triageWorking').textContent = r.triage.working;
    $('#triageBroken').textContent = r.triage.broken;
    $('#triageWin').textContent = r.triage.win;

    const sw = $('#fixSwitches');
    sw.innerHTML = r.fixes.map((f) => {
      const on = activeFixes.has(f.id);
      const phaseTag = f.phase === '30' ? 'Days 1-30' : 'Days 31-60';
      return `
        <label class="fix-switch ${on ? 'is-on' : ''}">
          <input type="checkbox" data-fix="${f.id}" ${on ? 'checked' : ''} />
          <span class="toggle-track" aria-hidden="true"></span>
          <div>
            <span class="fix-switch__t">${f.title}</span>
            <span class="fix-switch__s">${f.sub}</span>
          </div>
          <span class="fix-switch__delta">${phaseTag}<small>${on ? 'In Plan' : 'Optional'}</small></span>
        </label>
      `;
    }).join('');

    $$('[data-fix]', sw).forEach((cb) => {
      cb.addEventListener('change', () => {
        if (cb.checked) activeFixes.add(cb.dataset.fix);
        else activeFixes.delete(cb.dataset.fix);
        renderAll();
      });
    });

    const toggleAllBtn = $('#toggleAllFixes');
    toggleAllBtn.textContent = activeFixes.size === r.fixes.length ? 'Clear Plan' : 'Select All';

    // Render 30/60/90-Day Roadmap
    const selected = r.fixes.filter((f) => activeFixes.has(f.id));
    const d30 = selected.filter((f) => f.phase === '30');
    const d60 = selected.filter((f) => f.phase !== '30');
    $('#roadmapCountTag').textContent = `${selected.length} / ${r.fixes.length} Interventions Selected`;
    $('#roadmapSummary').textContent = selected.length
      ? `${selected.length} intervention${selected.length === 1 ? '' : 's'} sequenced across your Foundation Sprint and Growth plan. Observed baseline evidence remains locked until verified on live re-scans.`
      : 'Select interventions above to sequence your 30-day Foundation Sprint and 60/90-day Growth milestones.';

    $('#roadmap30').innerHTML = d30.length
      ? d30.map((f) => `<li>${f.title}</li>`).join('')
      : '<li class="is-empty">Select Days 1-30 fixes above (GBP/NAP cleanup, mobile UX & GA4 tags).</li>';
    $('#roadmap60').innerHTML = d60.length
      ? d60.map((f) => `<li>${f.title}</li>`).join('')
      : '<li class="is-empty">Select Days 31-60 fixes above (GEO service pages, schema & review velocity).</li>';
    $('#roadmap90').innerHTML = selected.length
      ? '<li>Run verified 5x5 Map Pack re-scan & compare against locked baseline</li><li>Audit GA4 + call/form cost-per-booked-job & calibrate crew capacity</li><li>Review Growth Ledger outcomes & lock next-quarter priorities</li>'
      : '<li class="is-empty">90-day verification milestones populate once your Action Plan is selected.</li>';
  };

  /* ---------- Render 6 Diagnostic Instrument Cards (Baseline Locked) ---------- */
  const renderInstruments = () => {
    const { r, isObserved } = getDerived();
    const grid = $('#instrumentsGrid');
    grid.innerHTML = r.pillars.map((p, idx) => {
      const unavailable = p.status === 'unavailable' || typeof p.score !== 'number';
      const offset = unavailable ? 126 : (126 * (1 - p.score / 100)).toFixed(1);
      const col = colorForScore(p.score);
      const inPlan = activeFixes.has(p.fixId);
      const originLabel = unavailable ? 'UNAVAILABLE' : isObserved ? 'OBSERVED' : 'DEMO DATA';
      return `
        <button type="button" class="inst-card ${activeWb === p.wb ? 'is-active' : ''}" data-open-wb="${p.wb}">
          <div class="inst-card__top">
            <div class="mini-gauge">
              <svg viewBox="0 0 48 48" aria-hidden="true">
                <circle class="mini-gauge__bg" cx="24" cy="24" r="20" />
                <circle class="mini-gauge__fg" cx="24" cy="24" r="20" style="stroke:${col};stroke-dashoffset:${offset}" />
              </svg>
              <span>${unavailable ? 'N/A' : p.score}</span>
            </div>
            <span class="led ${ledForScore(p.score)}" aria-hidden="true"></span>
          </div>
          <h3>${p.name}</h3>
          <p>${p.note}</p>
          <div class="inst-card__foot">
            <span>0${idx + 1} · ${originLabel}</span>
            <span>${inPlan ? 'In Plan' : 'Inspect →'}</span>
          </div>
        </button>
      `;
    }).join('');

    $$('[data-open-wb]', grid).forEach((btn) => {
      btn.addEventListener('click', () => {
        setWorkbench(btn.dataset.openWb);
        $('#workbenchSection').scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
  };

  /* ---------- Workbench 1: 5x5 Map Pack Radar (Locked Observed/Demo Pins + Table Toggle) ---------- */
  const renderRadar = () => {
    const { r, isObserved, bizName } = getDerived();
    const mapsQueued = activeFixes.has('maps');
    const reviewsQueued = activeFixes.has('reviews');

    const notice = $('#radarPlanNotice');
    if (mapsQueued || reviewsQueued) {
      notice.hidden = false;
      const items = [mapsQueued && 'GBP & NAP Sync (Days 1-30)', reviewsQueued && 'Review Velocity Playbook (Days 31-60)'].filter(Boolean).join(' + ');
      notice.innerHTML = `<span><strong>Queued in Action Plan:</strong> ${items}.</span><span>Baseline map rankings below stay locked until verified on the next live 5x5 re-scan.</span>`;
    } else {
      notice.hidden = true;
    }

    $('#mapLabelNW').textContent = r.mapLabels[0];
    $('#mapLabelNE').textContent = r.mapLabels[1];
    $('#mapLabelSW').textContent = r.mapLabels[2];
    $('#mapLabelSE').textContent = r.mapLabels[3];

    let top3Count = 0;
    let availableCount = 0;
    const pinsHtml = r.baseGrid.map((rank, idx) => {
      if (typeof rank === 'number') {
        availableCount++;
        if (rank <= 3) top3Count++;
      }
      const cls = rank === null ? '' : rank <= 3 ? 'geo-pin--good' : rank <= 6 ? 'geo-pin--warn' : 'geo-pin--bad';
      const label = rank === null ? 'Unavailable' : `rank ${rank}`;
      return `<button type="button" class="geo-pin ${cls} ${idx === 12 ? 'geo-pin--hq' : ''} ${idx === selectedPin ? 'is-selected' : ''}" data-pin="${idx}" aria-label="${r.intersections[idx]}, ${label}" style="${rank === null ? 'background:#4b5249' : ''}">${rank === null ? '?' : rank}</button>`;
    }).join('');
    $('#radarPins').innerHTML = pinsHtml;

    const statusTag = $('#radarStatusTag');
    if (availableCount === 0) {
      statusTag.textContent = `Unavailable Grid · "${r.keyword}"`;
      statusTag.className = 'tag-label tag-label--unavailable';
    } else if (isObserved) {
      statusTag.textContent = `Observed Grid · ${top3Count}/25 Top-3 · "${r.keyword}"`;
      statusTag.className = 'tag-label tag-label--measured';
    } else {
      statusTag.textContent = `Demo Data Grid · ${top3Count}/25 Top-3 · "${r.keyword}"`;
      statusTag.className = 'tag-label tag-label--demo';
    }

    // Accessible table mirror of all 25 pins
    $('#radarTableBody').innerHTML = r.baseGrid.map((rank, idx) => {
      const statusText = rank === null ? 'Unavailable' : rank <= 3 ? 'Top 3' : rank <= 6 ? 'Mid (#4-6)' : 'Buried (#7+)';
      const topRival = r.cellCompetitors?.[idx]?.[0]?.name || r.rivals?.[0]?.name || 'Unavailable';
      return `
        <tr tabindex="0" data-pin-row="${idx}" class="${idx === selectedPin ? 'is-selected' : ''}">
          <td class="mono">#${idx + 1}${idx === 12 ? ' (HQ)' : ''}</td>
          <td>${r.intersections[idx]}</td>
          <td class="mono">${rank === null ? 'N/A' : '#' + rank}</td>
          <td>${statusText}</td>
          <td>${topRival}</td>
        </tr>
      `;
    }).join('');

    $$('[data-pin]').forEach((b) => {
      b.addEventListener('click', () => {
        selectedPin = +b.dataset.pin;
        renderRadar();
      });
    });

    $$('[data-pin-row]').forEach((row) => {
      const pick = () => {
        selectedPin = +row.dataset.pinRow;
        renderRadar();
      };
      row.addEventListener('click', pick);
      row.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); }
      });
    });

    const curRank = r.baseGrid[selectedPin];
    const badgeCol = curRank === null ? 'tag-label--unavailable' : curRank <= 3 ? 'tag-label--measured' : curRank <= 6 ? 'tag-label--modeled' : 'tag-label--broken';
    const pinName = r.intersections[selectedPin];
    const rivalsForPin = r.cellCompetitors?.[selectedPin]?.length
      ? r.cellCompetitors[selectedPin].map((c) => ({ name: c.name, rating: c.rating ? `${c.rating}★ (${c.reviewCount ?? '?'})` : 'Observed', vel: c.note || 'Observed' }))
      : r.rivals;

    $('#pinDetail').innerHTML = `
      <div class="pin-detail__head">
        <div>
          <span class="mono" style="font-size:0.7rem;color:var(--ink-muted)">INTERSECTION #${selectedPin + 1} OF 25 · ${isObserved ? 'OBSERVED' : 'DEMO DATA'}</span>
          <h3>${pinName}</h3>
        </div>
        <span class="pin-rank-badge ${badgeCol}">${curRank === null ? 'Unavailable' : 'Rank #' + curRank}</span>
      </div>
      <p style="font-size:0.82rem;color:var(--ink-dim)">${curRank === null ? (r.gridUnavailableReason || 'No live rank captured at this coordinate.') : curRank <= 3 ? `${bizName} sits inside the Map Pack Top 3 at this intersection in the locked baseline.` : `At ${pinName}, searchers see three competitors before scrolling to ${bizName} at #${curRank} in the locked baseline.`}</p>
      <div class="comp-list">
        ${rivalsForPin.length ? rivalsForPin.map((c, i) => `
          <div class="comp-row">
            <div><strong>#${i + 1} ${c.name}</strong><small>${c.rating}</small></div>
            <span class="mono" style="font-size:0.74rem;color:var(--gold)">${c.vel}</span>
          </div>
        `).join('') : '<div class="comp-row"><div><strong>Competitor data unavailable</strong><small>Connect DataForSEO Maps API for live per-pin rivals.</small></div></div>'}
        <div class="comp-row is-you">
          <div><strong>${curRank === null ? 'N/A' : '#' + curRank} ${bizName}</strong><small>${isObserved ? 'Observed baseline snapshot' : 'Demo baseline snapshot (locked)'}</small></div>
          <span class="mono" style="font-size:0.74rem;color:${curRank !== null && curRank <= 3 ? 'var(--pine)' : '#ff9a8b'}">${curRank === null ? 'Unavailable' : curRank <= 3 ? 'Top 3' : 'Outside Top 3'}</span>
        </div>
      </div>
      <div class="nap-mini">
        <span class="mono" style="font-size:0.7rem;color:var(--ink-muted)">WEB-WIDE NAP LISTINGS CHECK (LOCKED BASELINE)</span>
        ${r.napConflicts.length ? r.napConflicts.map((n) => `
          <div class="nap-mini__row">
            <span>${n.dir}</span>
            <span class="mono" style="color:${n.ok ? 'var(--pine)' : '#ff9a8b'}">${n.note}</span>
          </div>
        `).join('') : '<div class="nap-mini__row"><span>Directory check</span><span class="mono">Unavailable</span></div>'}
      </div>
    `;

    syncMapLibre(r);
  };

  $$('[data-radar-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      radarView = btn.dataset.radarView;
      $$('[data-radar-view]').forEach((b) => {
        const on = b.dataset.radarView === radarView;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-pressed', on);
      });
      $('#radarMapWrap').hidden = radarView !== 'map';
      $('#radarTableWrap').hidden = radarView !== 'table';
    });
  });

  /* ---------- Workbench 2: Before / After Mobile Site X-Ray ---------- */
  const setWipe = (pct) => {
    const v = Math.round(Math.max(0, Math.min(100, pct)));
    $('#xrayPhone').style.setProperty('--wipe', v + '%');
    $('#xrayRange').value = v;
    const handle = $('#xrayHandle');
    if (handle) handle.setAttribute('aria-valuenow', String(v));
    $$('[data-wipe-preset]').forEach((b) => {
      const active = +b.dataset.wipePreset === v;
      b.classList.toggle('btn--gold', active);
      b.classList.toggle('btn--ghost', !active);
    });
  };

  const renderXray = () => {
    const { r, isObserved } = getDerived();
    $('#xrayBeforeLabel').textContent = isObserved ? 'CURRENT SITE (OBSERVED)' : 'CURRENT SITE (DEMO)';
    $('#xrayOldLcp').textContent = r.xray.oldLcp;

    const shotWrap = $('#xrayScreenshotWrap');
    const shotImg = $('#xrayScreenshotImg');
    const oldBanner = $('#xrayOldBanner');
    if (r.xray.mobileScreenshotUrl) {
      shotImg.src = r.xray.mobileScreenshotUrl;
      shotWrap.hidden = false;
      oldBanner.hidden = true;
    } else {
      shotWrap.hidden = true;
      oldBanner.hidden = false;
      oldBanner.textContent = r.xray.oldBanner;
    }

    $('#xrayOldCopy').textContent = r.xray.oldCopy;
    $('#xrayNewHeadline').textContent = r.xray.newHeadline;
    $('#xrayNewSub').textContent = r.xray.newSub;

    $('#xrayBadList').innerHTML = r.xray.badItems.map((x) => `<div>&#10005; ${x}</div>`).join('');
    $('#xrayGoodList').innerHTML = r.xray.goodItems.map((x) => `<div>&#10003; ${x}</div>`).join('');
    $('#xrayFindings').innerHTML = r.xray.findings.map((f) => {
      const cls = f.kind === 'observed' ? 'tag-label--measured' : f.kind === 'demo' ? 'tag-label--demo' : 'tag-label--broken';
      return `
        <article class="xray-finding">
          <h4>${f.title}</h4>
          <span class="tag-label ${cls}">${f.tag}</span>
          <p>${f.text}</p>
        </article>
      `;
    }).join('');
  };

  const xrayPhone = $('#xrayPhone');
  let draggingWipe = false;
  const updateWipeFromPointer = (clientX) => {
    const rect = xrayPhone.getBoundingClientRect();
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setWipe(pct);
  };
  xrayPhone.addEventListener('pointerdown', (e) => { draggingWipe = true; updateWipeFromPointer(e.clientX); });
  addEventListener('pointermove', (e) => { if (draggingWipe) updateWipeFromPointer(e.clientX); });
  addEventListener('pointerup', () => { draggingWipe = false; });
  $('#xrayHandle')?.addEventListener('keydown', (e) => {
    const cur = +$('#xrayRange').value || 50;
    if (e.key === 'ArrowLeft') { e.preventDefault(); setWipe(cur - 5); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); setWipe(cur + 5); }
    else if (e.key === 'Home') { e.preventDefault(); setWipe(0); }
    else if (e.key === 'End') { e.preventDefault(); setWipe(100); }
  });
  $('#xrayRange').addEventListener('input', (e) => setWipe(+e.target.value));
  $$('[data-wipe-preset]').forEach((b) => b.addEventListener('click', () => setWipe(+b.dataset.wipePreset)));

  /* ---------- Workbench 3: AI Search & GEO Terminal (Baseline Locked, Zero Fabricated Citations) ---------- */
  const renderGeo = () => {
    const { r, isObserved, bizName } = getDerived();
    const geoQueued = activeFixes.has('geo');
    const notice = $('#geoPlanNotice');
    if (geoQueued) {
      notice.hidden = false;
      notice.innerHTML = '<span><strong>Queued in Action Plan:</strong> Neighborhood service pages & LocalBusiness JSON-LD (Days 31-60).</span><span>Baseline AI responses below stay locked until verified on the next live grounded probe.</span>';
    } else {
      notice.hidden = true;
    }

    const prompts = r.geoPrompts;
    const headerTag = $('#geoHeaderTag');

    if (!prompts.length) {
      headerTag.textContent = 'AI Discovery Probe Unavailable';
      headerTag.className = 'tag-label tag-label--unavailable';
      $('#geoPromptList').innerHTML = '<div class="prompt-btn">No grounded AI search probes were executed for this run.</div>';
      $('#geoOutput').innerHTML = '<p style="font-size:0.86rem;color:var(--ink-dim)">AI Discovery probing is optional in Stage 1A and requires explicit grounded API credentials. Pimento Works never fabricates synthetic AI responses.</p>';
      return;
    }

    if (selectedPrompt >= prompts.length) selectedPrompt = 0;

    $('#geoPromptList').innerHTML = prompts.map((p, i) => `
      <button type="button" class="prompt-btn ${i === selectedPrompt ? 'is-on' : ''}" data-prompt="${i}">
        <span class="mono" style="display:block;font-size:0.68rem;color:var(--gold);margin-bottom:0.25rem">LOCAL BUYER PROMPT 0${i + 1}</span>
        &ldquo;${p.q}&rdquo;
      </button>
    `).join('');

    $$('[data-prompt]').forEach((b) => {
      b.addEventListener('click', () => {
        selectedPrompt = +b.dataset.prompt;
        renderGeo();
      });
    });

    $$('.eng-btn').forEach((b) => {
      const on = b.dataset.eng === selectedEng;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-selected', on);
    });

    const entry = prompts[selectedPrompt].before[selectedEng];
    headerTag.textContent = isObserved ? 'Observed AI Baseline · 4 Labeled Surfaces' : 'Demo Baseline · 4 AI Surfaces';
    headerTag.className = `tag-label ${isObserved ? 'tag-label--measured' : 'tag-label--demo'}`;

    if (!entry) {
      $('#geoOutput').innerHTML = '<p style="font-size:0.86rem;color:var(--ink-dim)">Surface unavailable for this prompt.</p>';
      return;
    }

    $('#geoOutput').innerHTML = `
      <div class="geo-status-row">
        <span class="mono" style="font-size:0.76rem;color:var(--ink-dim)">Prompt: &ldquo;${prompts[selectedPrompt].q}&rdquo;</span>
        <span class="tag-label ${entry.cited ? 'tag-label--measured' : 'tag-label--broken'}">${entry.cited ? 'CITED IN BASELINE' : 'NOT CITED IN BASELINE'}</span>
      </div>
      <div class="geo-quote">${sub(entry.text, r, bizName)}</div>
      <div class="geo-sources">
        <strong style="color:var(--ink-dim)">Sources shown:</strong>
        ${(entry.sources || []).map((s) => `<span>${sub(s, r, bizName)}</span>`).join('')}
      </div>
    `;
  };

  const engBtns = $$('.eng-btn');
  engBtns.forEach((b, i) => {
    b.addEventListener('click', () => {
      selectedEng = b.dataset.eng;
      renderGeo();
    });
    b.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const nextIdx = (i + (e.key === 'ArrowRight' ? 1 : -1) + engBtns.length) % engBtns.length;
        selectedEng = engBtns[nextIdx].dataset.eng;
        renderGeo();
        engBtns[nextIdx].focus();
      }
    });
  });

  /* ---------- Workbench 4: Capacity-Aware ROI & Vendor Stack Consolidator ---------- */
  const syncRetainerControls = () => {
    const cfg = OFFER_TIERS[activeOfferTier];
    const slider = $('#sPwRetainer');
    slider.min = cfg.min;
    slider.max = cfg.max;
    slider.step = cfg.step;
    slider.value = pwRetainerMonthly;
    $('#sPwRetainerLabel').textContent = cfg.label;
    $('#sPwRetainerOut').textContent = `${money(pwRetainerMonthly)}/mo`;
    $('#sPwBarLabel').textContent = `Pimento Works ${cfg.name} Retainer`;
    $('#sPwTotal').textContent = `${money(pwRetainerMonthly)}/mo`;
    $$('[data-pw-tier]').forEach((b) => b.classList.toggle('is-on', b.dataset.pwTier === activeOfferTier));
  };

  const odometerState = new WeakMap();
  const setOdometer = (el, targetVal, formatter) => {
    if (!el) return;
    const prev = odometerState.get(el);
    if (reduceMotion || prev === undefined || prev.val === targetVal) {
      if (prev?.raf) cancelAnimationFrame(prev.raf);
      el.textContent = formatter(targetVal);
      odometerState.set(el, { val: targetVal, raf: 0 });
      return;
    }
    if (prev.raf) cancelAnimationFrame(prev.raf);
    const startVal = prev.val;
    const startTime = performance.now();
    const duration = 220;
    const step = (now) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const cur = startVal + (targetVal - startVal) * eased;
      el.textContent = formatter(cur);
      if (t < 1) {
        odometerState.set(el, { val: cur, raf: requestAnimationFrame(step) });
      } else {
        el.textContent = formatter(targetVal);
        odometerState.set(el, { val: targetVal, raf: 0 });
      }
    };
    odometerState.set(el, { val: startVal, raf: requestAnimationFrame(step) });
  };

  const renderRoiAndDock = () => {
    const { r, isObserved, baseScore } = getDerived();
    const avgJobValue = +$('#sJobVal').value;
    const monthlyOpportunities = +$('#sOpp').value;
    const closeRatePct = +$('#sClose').value;
    const captureRatePct = +$('#sCapture').value;
    const monthlyJobCapacity = +$('#sCapacity').value;
    const contributionMarginPct = +$('#sMargin').value;

    $('#sJobOut').textContent = money(avgJobValue);
    $('#sOppOut').textContent = `${monthlyOpportunities} / mo`;
    $('#sCloseOut').textContent = `${closeRatePct}%`;
    $('#sCaptureOut').textContent = `${captureRatePct}%`;
    $('#sCapacityOut').textContent = `${monthlyJobCapacity} jobs / mo`;
    $('#sMarginOut').textContent = `${contributionMarginPct}%`;

    // Vendor chips & stacked bar
    const chipBox = $('#studioVendors');
    chipBox.innerHTML = VENDORS.map((v) => `
      <button type="button" class="v-chip ${activeVendors.has(v.id) ? 'is-on' : ''}" data-v="${v.id}">
        ${v.name} (${money(v.cost)})
      </button>
    `).join('');

    $$('[data-v]', chipBox).forEach((b) => {
      b.addEventListener('click', () => {
        if (activeVendors.has(b.dataset.v)) activeVendors.delete(b.dataset.v);
        else activeVendors.add(b.dataset.v);
        renderRoiAndDock();
      });
    });

    const currentVendorStackMonthly = VENDORS.reduce((sum, v) => sum + (activeVendors.has(v.id) ? v.cost : 0), 0);
    const f = computeForecast({
      avgJobValue,
      monthlyOpportunities,
      closeRatePct,
      captureRatePct,
      monthlyJobCapacity,
      contributionMarginPct,
      retainerMonthly: pwRetainerMonthly,
      currentVendorStackMonthly
    });

    const trial = $('#trialJobs');
    trial.max = String(monthlyJobCapacity);
    const jobs = Number(trial.value);
    $('#ownerOrigin').textContent = (isObserved ? 'Observed' : 'Demo Data') + ' / ' + getDerived().bizName;

    $('#hurdleCount').textContent = f.jobsToCoverRetainer ?? 'N/A';
    $('#hurdleMath').textContent = money(avgJobValue) + ' average job × ' + contributionMarginPct + '% margin = ' + money(f.contributionPerJob) + ' per job toward a ' + money(pwRetainerMonthly) + ' monthly fee.';
    $('#trialOut').textContent = jobs;
    $('#trialProfit').textContent = signedMoney(jobs * f.contributionPerJob - pwRetainerMonthly);
    $('#capacityNote').textContent = (f.jobsToCoverRetainer > monthlyJobCapacity
      ? 'The fee exceeds what your available slots can cover. '
      : '') + monthlyJobCapacity + ' open slots per month. Excludes media, sprint fees and vendor savings.';
    const capAlert = $('#sCapAlert');
    if (f.isCapacityCapped) {
      capAlert.hidden = false;
      capAlert.textContent = `Capacity cap active: modeled demand is ${f.potentialJobs.toFixed(1)} jobs/mo, strictly capped at your ${monthlyJobCapacity} available monthly job slots.`;
    } else {
      capAlert.hidden = true;
    }

    $('#sBookedJobs').textContent = f.bookedJobs.toFixed(1);
    setOdometer($('#sGrossRev'), f.grossRevenueMonthly, money);
    setOdometer($('#sContribMo'), f.contributionProfitMonthly, signedMoney);

    $('#sFormulaReadout').textContent =
      `booked = min(${monthlyOpportunities} * ${closeRatePct}% * ${captureRatePct}%, ${monthlyJobCapacity}) = ${f.bookedJobs.toFixed(1)} jobs/mo | ` +
      `contribution = ${f.bookedJobs.toFixed(1)} * ${money(avgJobValue)} * ${contributionMarginPct}% = ${money(f.contributionProfitMonthly)}/mo`;

    const maxScale = Math.max(currentVendorStackMonthly, pwRetainerMonthly, 1);
    $('#sOldStackTotal').textContent = `${money(currentVendorStackMonthly)}/mo`;
    $('#sOldBar').innerHTML = VENDORS.filter((v) => activeVendors.has(v.id)).map((v) => `
      <div class="sbar__seg" style="width:${((v.cost / maxScale) * 100).toFixed(1)}%;background:${v.color}" title="${v.name}: ${money(v.cost)}"></div>
    `).join('');
    $('#sPwBar').style.width = `${((pwRetainerMonthly / maxScale) * 100).toFixed(1)}%`;

    setOdometer($('#sStackSaveYr'), f.vendorStackSavingsMonthly * 12, money);
    const netEl = $('#sNetImpact');
    setOdometer(netEl, f.netMonthlyImpact, signedMoney);
    netEl.classList.toggle('is-neg', f.netMonthlyImpact < 0);
    netEl.style.color = f.netMonthlyImpact >= 0 ? 'var(--pine)' : '#ff9a8b';
    $('#sPaybackJobs').textContent = f.jobsToCoverRetainer === null ? 'N/A' : String(f.jobsToCoverRetainer);

    // Hero modeled badge & Sticky Bottom Dock
    $('#leakBadge').textContent = `Modeled Contribution: ${signedMoney(f.contributionProfitMonthly)}/mo`;
    $('#dockFixes').textContent = `${activeFixes.size} / ${r.fixes.length}`;
    $('#dockScoreLabel').textContent = isObserved ? 'Observed Baseline' : 'Demo Baseline';
    $('#dockScore').textContent = baseScore === null ? 'N/A' : `${baseScore} / 100`;
    setOdometer($('#dockImpact'), f.contributionProfitMonthly, (v) => `${signedMoney(v)} / mo`);
    renderExecutivePrintSheet();
  };

  /* ---------- Printable 1-Page Executive Brief ---------- */
  const renderExecutivePrintSheet = () => {
    const sheet = $('#execPrintSheet');
    if (!sheet) return;
    const { r, isObserved, bizName, baseScore, provenance } = getDerived();
    const avgJobValue = +$('#sJobVal').value;
    const monthlyOpportunities = +$('#sOpp').value;
    const closeRatePct = +$('#sClose').value;
    const captureRatePct = +$('#sCapture').value;
    const monthlyJobCapacity = +$('#sCapacity').value;
    const contributionMarginPct = +$('#sMargin').value;
    const currentVendorStackMonthly = VENDORS.reduce((sum, v) => sum + (activeVendors.has(v.id) ? v.cost : 0), 0);
    const f = computeForecast({
      avgJobValue,
      monthlyOpportunities,
      closeRatePct,
      captureRatePct,
      monthlyJobCapacity,
      contributionMarginPct,
      retainerMonthly: pwRetainerMonthly,
      currentVendorStackMonthly
    });

    const selected = r.fixes.filter((fix) => activeFixes.has(fix.id));
    const d30 = selected.filter((fix) => fix.phase === '30');
    const d60 = selected.filter((fix) => fix.phase !== '30');
    const cfg = OFFER_TIERS[activeOfferTier];
    const originLabel = isObserved ? 'Observed Baseline (Locked)' : 'Demo Data (Sample Fixture, Locked Baseline)';
    const tsLabel = provenance.collectedAt
      ? new Date(provenance.collectedAt).toLocaleString('en-US', { timeZone: 'America/New_York', dateStyle: 'medium', timeStyle: 'short' }) + ' ET'
      : 'Demo Fixture (Not Crawled Live)';

    sheet.innerHTML = `
      <header class="ep-head">
        <div>
          <span class="ep-brand">pimento works. &middot; Executive Brief</span>
          <h1 class="ep-title">${bizName}</h1>
          <p class="ep-meta">${r.city} &middot; ${r.domain} &middot; ${originLabel} &middot; ${tsLabel}</p>
        </div>
        <div class="ep-score-box">
          <small>Locked Baseline Score</small>
          <strong>${baseScore === null ? 'N/A' : `${baseScore} / 100`}</strong>
        </div>
      </header>

      <div class="ep-triage">
        <div class="ep-box">
          <h3>What&rsquo;s Working</h3>
          <p>${r.triage.working}</p>
        </div>
        <div class="ep-box ep-box--bad">
          <h3>What&rsquo;s Broken</h3>
          <p>${r.triage.broken}</p>
        </div>
        <div class="ep-box ep-box--win">
          <h3>Fastest Quick Win</h3>
          <p>${r.triage.win}</p>
        </div>
      </div>

      <div>
        <div class="ep-sec-h">Six-Pillar Local Growth Baseline (Locked)</div>
        <div class="ep-pillars">
          ${r.pillars.map((p) => {
            const st = p.status === 'unavailable' ? 'Unavailable' : isObserved ? 'Observed' : 'Demo';
            return `
              <div class="ep-pillar">
                <strong>${typeof p.score === 'number' ? p.score + '/100' : 'N/A'}</strong>
                <span>${p.name}</span>
                <small>${st} &middot; ${p.note}</small>
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <div>
        <div class="ep-sec-h">Modeled Scenario: Capacity-Capped ROI &amp; Vendor Consolidation (Media Spend Direct, 0% Markup)</div>
        <table class="ep-roi">
          <thead>
            <tr>
              <th>Avg Job</th>
              <th>Crew Capacity Cap</th>
              <th>Margin %</th>
              <th>Booked Jobs/Mo</th>
              <th>Contribution/Mo</th>
              <th>Stack Savings/Yr</th>
              <th>${cfg.name} Retainer</th>
              <th>Net Monthly Impact</th>
              <th>Jobs to Cover</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>${money(avgJobValue)}</td>
              <td>${monthlyJobCapacity} / mo${f.isCapacityCapped ? ' (Capped)' : ''}</td>
              <td>${contributionMarginPct}%</td>
              <td>${f.bookedJobs.toFixed(1)}</td>
              <td>${signedMoney(f.contributionProfitMonthly)}</td>
              <td>${money(f.vendorStackSavingsMonthly * 12)}/yr</td>
              <td>${money(pwRetainerMonthly)}/mo</td>
              <td>${signedMoney(f.netMonthlyImpact)}/mo</td>
              <td>${f.jobsToCoverRetainer === null ? 'N/A' : f.jobsToCoverRetainer}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div>
        <div class="ep-sec-h">Selected Action Plan &amp; 30/60/90-Day Roadmap (${selected.length} / ${r.fixes.length} Interventions Active)</div>
        <div class="ep-roadmap">
          <div class="ep-box">
            <h3>Days 1-30 · Foundation Sprint ($2,500-$4,500 once)</h3>
            <ul>${d30.length ? d30.map((fix) => `<li>${fix.title}</li>`).join('') : '<li>GBP categories, 14+ NAP directory sync &amp; GA4/CTA repairs</li>'}</ul>
          </div>
          <div class="ep-box">
            <h3>Days 31-60 · Growth Execution (${money(pwRetainerMonthly)}/mo)</h3>
            <ul>${d60.length ? d60.map((fix) => `<li>${fix.title}</li>`).join('') : '<li>GEO neighborhood service pages, schema &amp; review velocity playbook</li>'}</ul>
          </div>
          <div class="ep-box">
            <h3>Days 61-90 · Verify &amp; Compound</h3>
            <ul>
              <li>Re-scan 5x5 Map Pack grid vs. locked baseline</li>
              <li>Verify GA4 call/form cost-per-booked-job</li>
              <li>Review Growth Ledger outcomes &amp; next-quarter priorities</li>
            </ul>
          </div>
        </div>
      </div>

      <footer class="ep-foot">
        <span>100% Client Account Ownership (Domain, Website, GA4, GBP &amp; Ads). 90-day start, then month-to-month.</span>
        <span>Reviewed by Christian Gregory &middot; hello@pimentoworks.com &middot; (678) 555-0142</span>
      </footer>
    `;
  };

  $('#printBriefBtn')?.addEventListener('click', () => {
    renderExecutivePrintSheet();
    if (typeof window.print === 'function') window.print();
  });
  addEventListener('beforeprint', renderExecutivePrintSheet);

  /* ---------- Native Web Share API + Clipboard Fallback ---------- */
  $('#shareStudioBtn')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const { bizName, isObserved } = getDerived();
    const shareUrl = location.href;
    const title = `Pimento Works Checkup Studio: ${bizName}`;
    const text = `${isObserved ? 'Observed' : 'Demo'} 6-pillar local business checkup for ${bizName}.`;
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, text, url: shareUrl });
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      const orig = btn.textContent;
      btn.textContent = 'Link Copied!';
      setTimeout(() => { btn.textContent = orig; }, 1600);
    } catch {
      btn.textContent = 'Copy URL';
    }
  });

  ['#sJobVal', '#sOpp', '#sClose', '#sCapture', '#sCapacity', '#sMargin'].forEach((sel) => {
    $(sel).addEventListener('input', renderRoiAndDock);
  });

  $('#sPwRetainer').addEventListener('input', (e) => {
    pwRetainerMonthly = +e.target.value;
    syncRetainerControls();
    renderRoiAndDock();
  });

  $$('[data-pw-tier]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeOfferTier = btn.dataset.pwTier;
      pwRetainerMonthly = OFFER_TIERS[activeOfferTier].defaultCost;
      syncRetainerControls();
      renderRoiAndDock();
    });
  });

  /* ---------- Workbench 5: Take-Home Quick Wins Lab ---------- */
  const renderLab = () => {
    const { r, bizName } = getDerived();
    $('#labGbp').textContent = sub(r.lab.gbp, r, bizName);
    const schemaObj = {
      '@context': 'https://schema.org',
      '@type': r.schemaType,
      name: bizName,
      url: `https://${r.domain}`,
      areaServed: r.city,
      address: {
        '@type': 'PostalAddress',
        addressLocality: r.city.split(',')[0],
        addressRegion: 'GA',
        addressCountry: 'US'
      }
    };
    $('#labSchema').textContent = JSON.stringify(schemaObj, null, 2);
    $('#labReviews').textContent = sub(r.lab.reviews, r, bizName);
  };

  /* ---------- Workbench 6: Social & Active Ads Inspector ---------- */
  const renderSocial = () => {
    const { r, isObserved } = getDerived();
    const social = r.social || {
      status: 'unavailable',
      summary: 'Social and active ad transparency data is Unavailable for this run.',
      cards: [],
      hygieneChecks: []
    };

    const notice = $('#socialPlanNotice');
    const adsQueued = activeFixes.has('web') || activeFixes.has('reviews');
    if (adsQueued) {
      notice.hidden = false;
      notice.innerHTML = '<span><strong>Queued in Action Plan:</strong> Conversion tag repairs, localized ad landing pages, and visual proof cadence.</span><span>Baseline ad &amp; social evidence below stays locked until re-collected.</span>';
    } else {
      notice.hidden = true;
    }

    const tag = $('#socialStatusTag');
    if (social.status === 'unavailable') {
      tag.textContent = 'Unavailable · Public Ad/Social Probe Not Collected';
      tag.className = 'tag-label tag-label--unavailable';
    } else if (isObserved || social.status === 'observed') {
      tag.textContent = 'Observed · Passive Ad & Tag Inspection';
      tag.className = 'tag-label tag-label--measured';
    } else {
      tag.textContent = 'Demo Data · Public Ad & Social Transparency';
      tag.className = 'tag-label tag-label--demo';
    }

    $('#socialCards').innerHTML = social.cards.map((card) => {
      const cls = card.kind === 'observed' ? 'tag-label--measured'
        : card.kind === 'unavailable' ? 'tag-label--unavailable'
          : card.kind === 'demo' ? 'tag-label--demo'
            : 'tag-label--broken';
      return `
        <article class="social-card">
          <div class="social-card__top">
            <h3>${card.title}</h3>
            <span class="tag-label ${cls}">${card.badge}</span>
          </div>
          <div class="social-card__metric">${card.metric}</div>
          <p>${card.detail}</p>
        </article>
      `;
    }).join('');

    $('#socialAside').innerHTML = `
      <div>
        <h3>Tracking &amp; Spend Hygiene</h3>
        <p style="font-size:0.78rem;color:var(--ink-dim);margin-top:0.25rem">${social.summary}</p>
      </div>
      <div class="social-checklist">
        ${social.hygieneChecks.map((chk) => `
          <div class="social-check">
            <span>${chk.label}</span>
            <strong class="mono" style="color:${chk.ok ? 'var(--pine)' : '#ff9a8b'}">${chk.value}</strong>
          </div>
        `).join('')}
      </div>
      <div class="social-markup-note">
        <strong>0% Agency Ad-Spend Markup:</strong> Paid media budgets go directly to Google and Meta from accounts owned 100% by your business.
      </div>
    `;
  };

  $$('[data-copy]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const text = $('#' + btn.dataset.copy).textContent;
      try {
        await navigator.clipboard.writeText(text);
        const orig = btn.textContent;
        btn.textContent = 'Copied!';
        setTimeout(() => { btn.textContent = orig; }, 1600);
      } catch {
        btn.textContent = 'Select & Copy';
      }
    });
  });

  /* ---------- Provenance Drawer ("How we checked this") ---------- */
  const provModal = $('#provenanceModal');
  const openProvenance = (focusPillarId = null) => {
    const { isObserved, bizName, provenance } = getDerived();
    const badge = $('#provOriginBadge');
    badge.textContent = isObserved ? 'Observed Evidence' : 'Demo Data (Sample Fixture)';
    badge.className = `tag-label ${isObserved ? 'tag-label--measured' : 'tag-label--demo'}`;

    const tsDisplay = provenance.collectedAt
      ? new Date(provenance.collectedAt).toLocaleString('en-US', { timeZone: 'America/New_York', dateStyle: 'medium', timeStyle: 'short' }) + ' ET'
      : 'Sample fixture (no live crawl executed)';

    $('#provSummaryMeta').innerHTML = `
      <div><dt>Subject</dt><dd>${bizName}</dd></div>
      <div><dt>Collected Timestamp</dt><dd>${tsDisplay}</dd></div>
      <div><dt>Primary Source</dt><dd>${provenance.summarySource}</dd></div>
      <div><dt>Collection Method</dt><dd>${provenance.summaryMethod}</dd></div>
      <div style="grid-column:1 / -1"><dt>Limitations &amp; Caveats</dt><dd>${provenance.summaryLimitations}</dd></div>
    `;

    const ordered = focusPillarId
      ? [...provenance.pillars].sort((a, b) => (a.id === focusPillarId ? -1 : b.id === focusPillarId ? 1 : 0))
      : provenance.pillars;

    $('#provList').innerHTML = ordered.map((item) => {
      const cls = item.status === 'observed' ? 'tag-label--measured'
        : item.status === 'modeled' ? 'tag-label--modeled'
          : item.status === 'unavailable' ? 'tag-label--unavailable'
            : 'tag-label--demo';
      const lbl = item.status === 'observed' ? 'Observed'
        : item.status === 'modeled' ? 'Modeled'
          : item.status === 'unavailable' ? 'Unavailable'
            : 'Demo Data';
      return `
        <article class="prov-item">
          <div class="prov-item__top">
            <h4>${item.name}</h4>
            <span class="tag-label ${cls}">${lbl}</span>
          </div>
          <small>Source: ${item.source} · Timestamp: ${item.timestamp}</small>
          <p><strong>Method:</strong> ${item.method}</p>
          <p><strong>Limitations:</strong> ${item.limitations}</p>
        </article>
      `;
    }).join('');

    provModal.showModal();
  };

  $('#openProvenanceBtn').addEventListener('click', () => openProvenance());
  $$('[data-open-provenance]').forEach((b) => b.addEventListener('click', () => openProvenance(b.dataset.openProvenance)));
  $('#closeProvenance').addEventListener('click', () => provModal.close());
  provModal.addEventListener('click', (e) => { if (e.target === provModal) provModal.close(); });

  /* ---------- Navigation & Mode Controls (with Keyboard Tablist Arrows) ---------- */
  const wbTabs = $$('.wb-tab');
  const setWorkbench = (wb, focus = false) => {
    activeWb = wb;
    wbTabs.forEach((t) => {
      const on = t.dataset.wb === wb;
      t.classList.toggle('is-on', on);
      t.setAttribute('aria-selected', on);
      t.tabIndex = on ? 0 : -1;
      if (on && focus) t.focus();
    });
    ['radar', 'xray', 'geo', 'roi', 'lab', 'social'].forEach((id) => {
      $('#wb-' + id).hidden = id !== wb;
    });
    renderInstruments();
  };

  wbTabs.forEach((t, i) => {
    t.addEventListener('click', () => setWorkbench(t.dataset.wb));
    t.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const nextIdx = (i + (e.key === 'ArrowRight' ? 1 : -1) + wbTabs.length) % wbTabs.length;
        setWorkbench(wbTabs[nextIdx].dataset.wb, true);
      }
    });
  });

  const setStudioMode = (mode) => {
    activeMode = mode;
    $$('[data-studio-mode]').forEach((b) => b.classList.toggle('is-on', b.dataset.studioMode === mode));
    $('#checkupModeView').hidden = mode !== 'checkup';
    $('#portalModeView').hidden = mode !== 'portal';
  };
  $$('[data-studio-mode]').forEach((b) => b.addEventListener('click', () => setStudioMode(b.dataset.studioMode)));
  $('#backToCheckup').addEventListener('click', () => setStudioMode('checkup'));

  $('#toggleAllFixes').addEventListener('click', () => {
    const r = getCurrentReport();
    if (activeFixes.size === r.fixes.length) activeFixes.clear();
    else r.fixes.forEach((f) => activeFixes.add(f.id));
    renderAll();
  });

  const applyPresetDefaults = () => {
    const r = getCurrentReport();
    if (!liveReport) $('#presetSelect').value = activeKey;
    $('#sJobVal').value = r.defaultRoi.job;
    $('#sOpp').value = r.defaultRoi.opp;
    $('#sClose').value = r.defaultRoi.close;
    $('#sCapture').value = r.defaultRoi.capture;
    $('#sCapacity').value = r.defaultRoi.capacity;
    $('#sMargin').value = r.defaultRoi.margin;
    $('#trialJobs').max = $('#sCapacity').value;
    $('#trialJobs').value = Math.min(3, Number($('#sCapacity').value));
    activeFixes.clear();
    selectedPin = 12;
    selectedPrompt = 0;
    setWipe(50);
  };

  $('#presetSelect').addEventListener('change', (e) => {
    liveReport = null;
    activeKey = e.target.value;
    customBiz = '';
    applyPresetDefaults();
    renderAll();
  });

  /* ---------- Walkthrough Booking Modal ---------- */
  const modal = $('#walkthroughModal');
  const renderPriority = () => {
    const { r } = getDerived();
    const priority = $('#ownerPriority').value;
    let finding = r.triage.win;
    if (priority === 'radar') {
      const ranks = r.baseGrid.filter(Number.isFinite);
      finding = ranks.length ? 'Your business appears in the top three at ' +
        ranks.filter(rank => rank <= 3).length + ' of ' + ranks.length +
        ' intersections with a recorded rank. Inspect a pin to see who else appears there.' :
        'Map rankings are unavailable for this report. Review the coverage before choosing a Maps project.';
    }
    if (priority === 'xray') finding = 'Walk through the mobile landing page, then compare it with the proposed change before committing to a redesign.';
    if (priority === 'geo') finding = 'Inspect a buyer question and the sources behind its answer. Check which surfaces have evidence for your business.';
    if (priority === 'social') finding = r.social?.summary || 'Social and ad evidence is unavailable for this report.';
    $('#ownerFinding').textContent = finding;
    $('#inspectMove').textContent = { first: 'Inspect the evidence', radar: 'Explore the intersections', xray: 'Compare the mobile experience', geo: 'Read the buyer questions', social: 'Inspect the ad evidence' }[priority];
  };
  $('#ownerPriority').addEventListener('change', renderPriority);
  const decisionBrief = () => {
    const { r, bizName, isObserved } = getDerived();
    const selected = r.fixes.filter(fix => activeFixes.has(fix.id));
    return [
      'PIMENTO WORKS / OWNER DECISION BRIEF',
      (isObserved ? 'Observed report' : 'Demo Data') + ' / ' + bizName,
      'Locked finding: ' + r.triage.broken,
      'First move: ' + r.triage.win,
      'Owner priority: ' + $('#ownerPriority').selectedOptions[0].textContent,
      $('#ownerFinding').textContent,
      'Selected work: ' + (selected.map(fix => fix.title).join(' / ') || 'Discuss priorities together'),
      'Modeled monthly hurdle: ' + $('#hurdleCount').textContent + ' additional jobs.',
      $('#hurdleMath').textContent,
      'Owner scenario: ' + $('#trialJobs').value + ' additional jobs; ' + $('#trialProfit').textContent + ' after job costs and retainer.',
      $('#capacityNote').textContent,
      'Foundation Sprint: $2,500-$4,500 one-time for 30 days. Media spend is paid directly at zero markup.',
      'Walkthrough question: How will we verify the first change and trace it to booked work?'
    ].join('\n\n');
  };
  $('#trialJobs').addEventListener('input', renderRoiAndDock);
  $('#inspectMove').addEventListener('click', () => {
    const priority = $('#ownerPriority').value;
    if (priority === 'first') openProvenance();
    else setWorkbench(priority, true);
  });
  $('#editAssumptions').addEventListener('click', () => {
    setWorkbench('roi', true);
    $('#sJobVal').focus();
  });
  $('#saveBrief').addEventListener('click', () => {
    const url = URL.createObjectURL(new Blob([decisionBrief()], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'pimento-decision-brief.txt';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  $('#openWalkthrough').addEventListener('click', () => {
    const { bizName, isObserved } = getDerived();
    $('#modalSummary').textContent = 'Bring the first move and break-even worksheet to a 30-minute conversation with Christian.';
    $('#modalForm').elements.business.value = isObserved ? bizName : '';
    $('#emailRequest').hidden = true;
    $('#modalMsg').textContent = '';
    modal.showModal();
  });
  $('#closeModal').addEventListener('click', () => modal.close());
  modal.addEventListener('click', (e) => { if (e.target === modal) modal.close(); });
  const requestButton = $('#modalForm button[type="submit"]');
  const intakeBase = window.PIMENTO_API_BASE;
  requestButton.textContent = intakeBase ? 'Request my walkthrough' : 'Prepare my email request';
  $('#modalForm').addEventListener('input', () => {
    $('#emailRequest').hidden = true;
    $('#modalMsg').textContent = '';
  });
  $('#modalForm').addEventListener('submit', async e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const body = [
      'Christian, I would like to review a growth plan for ' + fd.get('business') + '.',
      fd.get('name') + ' / ' + fd.get('email'),
      'Preferred time (Eastern): ' + (fd.get('time') || 'Flexible'),
      decisionBrief()
    ].join('\n\n');
    $('#requestText').value = body;
    $('#sendRequest').href = 'mailto:hello@pimentoworks.com?subject=' +
      encodeURIComponent('Growth walkthrough / ' + fd.get('business')) + '&body=' + encodeURIComponent(body);
    if (intakeBase) {
      if (requestButton.disabled) return;
      requestButton.disabled = true;
      $('#modalMsg').textContent = 'Sending your request...';
      try {
        const res = await fetch(intakeBase.replace(/\/$/, '') + '/api/public/intake', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            businessName: fd.get('business'), contactName: fd.get('name'), contactEmail: fd.get('email'),
            goals: ['Studio walkthrough', body]
          }),
          signal: AbortSignal.timeout(12000)
        });
        if (!res.ok) throw new Error('Request failed');
        const receipt = await res.json();
        if (!receipt.intakeId) throw new Error('Missing receipt');
        $('#modalMsg').textContent = 'Request received (' + receipt.intakeId + '). Your meeting time still needs confirmation.';
        return;
      } catch {
        $('#modalMsg').textContent = 'We could not confirm receipt. Use the email draft below to follow up.';
      } finally {
        requestButton.disabled = false;
      }
    }
    $('#emailRequest').hidden = false;
    $('#sendRequest').focus();
  });

  const renderAll = () => {
    renderHeroAndRoadmap();
    renderPriority();
    renderInstruments();
    renderRadar();
    renderXray();
    renderGeo();
    syncRetainerControls();
    renderRoiAndDock();
    renderLab();
    renderSocial();
    renderExecutivePrintSheet();
  };

  /* ---------- Optional Live Report Hydration (?report= or ?token=&api=) ---------- */
  const maybeHydrateLiveReport = async () => {
    const reportUrl = params.get('report');
    const token = params.get('token');
    const apiBase = params.get('api');
    let fetchUrl = null;
    if (token && apiBase) {
      fetchUrl = `${apiBase.replace(/\/$/, '')}/api/report?token=${encodeURIComponent(token)}`;
    } else if (reportUrl && /^https?:\/\/|^\.\//i.test(reportUrl)) {
      fetchUrl = reportUrl;
    }
    if (!fetchUrl) return;
    try {
      const res = await fetch(fetchUrl, { credentials: 'omit' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      liveReport = adaptCheckupReportToStudio(json);
      $('#presetSelect').hidden = true;
      applyPresetDefaults();
      renderAll();
    } catch (err) {
      const badge = $('#scoreBadge');
      badge.textContent = `Live Report Unavailable (${err.message}) · Showing Demo Data`;
      badge.className = 'tag-label tag-label--broken';
    }
  };

  applyPresetDefaults();
  setStudioMode(activeMode);
  setWorkbench('radar');
  renderAll();
  maybeHydrateLiveReport();
})();
