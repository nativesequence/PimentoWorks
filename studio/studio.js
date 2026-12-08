/* Pimento Works - Interactive Local Business Checkup Studio Engine
   Zero external dependencies. Zero em dashes in copy. */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const money = (n) => '$' + Math.round(n).toLocaleString('en-US');

  const VENDORS = [
    { id: 'seo', name: 'Local SEO / GBP Agency', cost: 1200, color: '#c94432', on: true },
    { id: 'ads', name: 'Paid Ads Management', cost: 950, color: '#d9ac52', on: true },
    { id: 'web', name: 'Web Hosting & Edits', cost: 450, color: '#6c8a65', on: true },
    { id: 'rev', name: 'Review & Listing SaaS', cost: 349, color: '#7d8fa3', on: true },
    { id: 'trk', name: 'Call Tracking & GA4', cost: 300, color: '#b4784b', on: true },
    { id: 'soc', name: 'Social Media Freelancer', cost: 750, color: '#9c6e78', on: false }
  ];

  const REPORTS = {
    hvac: {
      name: 'Peachtree Comfort HVAC',
      city: 'Decatur, GA',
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
        broken: 'Buried below Maps Top 3 on 21 of 25 grid pins, 4.8s mobile LCP, and zero GA4 call/Ads tracking.',
        win: 'Sync 14 NAP listings, add 8 GBP categories, and fix mobile above-the-fold CTA + GA4 tracking.'
      },
      defaultRoi: { job: 750, opp: 28, close: 35 },
      pillars: [
        { id: 'maps', wb: 'radar', name: 'Google Maps & GBP', score: 54, note: '4 of 25 pins in Top 3', fixId: 'maps' },
        { id: 'reviews', wb: 'radar', name: 'Reviews & Velocity', score: 66, note: '4.7★ · 2 new in 90d', fixId: 'reviews' },
        { id: 'web', wb: 'xray', name: 'Website & GA4', score: 48, note: '4.8s LCP · No call tags', fixId: 'web' },
        { id: 'nap', wb: 'radar', name: 'Listings & NAP', score: 44, note: '14 directory conflicts', fixId: 'maps' },
        { id: 'geo', wb: 'geo', name: 'AI Search (GEO)', score: 32, note: 'Cited in 0 of 4 engines', fixId: 'geo' },
        { id: 'social', wb: 'xray', name: 'Social & Active Ads', score: 62, note: 'Active ads, no conv. tag', fixId: 'web' }
      ],
      fixes: [
        { id: 'maps', title: 'Optimize GBP categories & sync 14 NAP directories', sub: 'Lifts 5x5 Map Pack grid & aligns Apple, Yelp, and Bing', pts: 12, rev: 1950 },
        { id: 'web', title: 'Fix mobile LCP (4.8s -> 1.1s), CTA & GA4 conversion tags', sub: 'Stops wasted ad spend and doubles mobile tap-to-call rate', pts: 11, rev: 2250 },
        { id: 'geo', title: 'Publish neighborhood service pages + LocalBusiness schema', sub: 'Earns citations in ChatGPT, Google AI Overviews & Perplexity', pts: 11, rev: 1650 },
        { id: 'reviews', title: 'Activate post-job review requests & 100% owner replies', sub: 'Closes the 90-day velocity gap against top-3 rivals', pts: 7, rev: 1100 }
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
          'GA4 Verified: Call clicks & booked forms tracked',
          'Google Ads Conversion: Firing on every lead',
          'HVACBusiness JSON-LD: Validated for AI search',
          'Above-the-Fold CTA: 2-tap booking + instant dial'
        ],
        findings: [
          { title: 'Active Google Ads Running Without Conversion Tracking', tag: 'High Impact', text: 'Ads are active in Google Ads Transparency Center, but zero conversion tags fire on call clicks or form submits, so Google optimizes for cheap clicks instead of booked jobs.' },
          { title: '4.8-Second Mobile Largest Contentful Paint (LCP)', tag: 'Measured', text: 'Uncompressed hero imagery stalls cellular visitors in Decatur neighborhoods. Cutting LCP to 1.1s typically lifts mobile conversion rate by 25-40%.' },
          { title: 'Missing Service-Area & Upfront Pricing Cues', tag: 'Conversion Gap', text: 'Homeowners comparing three tabs pick the company that confirms Decatur service, licensed technicians, and booking availability in the first five seconds.' }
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
          },
          after: {
            chatgpt: { cited: true, text: 'A top-rated local option in Decatur is <mark class="is-you">{{BIZ}}</mark>, known for same-day AC repair, licensed Georgia technicians, and upfront pricing across Oakhurst, Kirkwood, and Avondale. <mark>DeKalb Air Pros</mark> is another established option.', sources: ['{{DOMAIN}}', 'google.com/maps', 'nextdoor.com'] },
            googleai: { cited: true, text: 'Highly rated AC repair providers in Decatur include <mark class="is-you">{{BIZ}}</mark> (same-day dispatch, verified local service pages) alongside <mark>DeKalb Air Pros</mark>.', sources: ['{{DOMAIN}}/decatur', 'google.com/maps', 'bbb.org'] },
            perplexity: { cited: true, text: 'For fast AC diagnostics in Decatur, <mark class="is-you">{{BIZ}}</mark> stands out with structured service guarantees, fresh 5-star neighborhood reviews, and transparent pricing.', sources: ['{{DOMAIN}}', 'yelp.com', 'nextdoor.com'] },
            gemini: { cited: true, text: '<mark class="is-you">{{BIZ}}</mark> is a well-reviewed Decatur HVAC provider offering same-day cooling repair and clear service-area coverage across DeKalb County.', sources: ['{{DOMAIN}}', 'google.com/maps'] }
          }
        },
        {
          q: 'Same-day heat pump repair near Oakhurst and Kirkwood with upfront pricing',
          before: {
            chatgpt: { cited: false, text: 'For heat pump diagnostics near Oakhurst and Kirkwood, <mark>Southside Heating & Cool</mark> lists dedicated heat pump service pages and transparent diagnostic fees.', sources: ['southsidehvac.com', 'yelp.com'] },
            googleai: { cited: false, text: 'Local heat pump specialists in East Atlanta and Decatur include <mark>Metro Comfort Techs</mark> and <mark>DeKalb Air Pros</mark>.', sources: ['google.com/maps', 'homeadvisor.com'] },
            perplexity: { cited: false, text: '<mark>Southside Heating & Cool</mark> is the most cited specialist for heat pump repair near Kirkwood due to dedicated troubleshooting guides and recent reviews.', sources: ['southsidehvac.com', 'nextdoor.com'] },
            gemini: { cited: false, text: 'Consider <mark>DeKalb Air Pros</mark> or <mark>Metro Comfort Techs</mark> for same-day heat pump service in DeKalb County.', sources: ['google.com/maps', 'yelp.com'] }
          },
          after: {
            chatgpt: { cited: true, text: '<mark class="is-you">{{BIZ}}</mark> publishes upfront diagnostic details and dedicated heat pump repair coverage for Oakhurst, Kirkwood, and Decatur with same-day scheduling.', sources: ['{{DOMAIN}}/heat-pumps', 'google.com/maps'] },
            googleai: { cited: true, text: '<mark class="is-you">{{BIZ}}</mark> and <mark>Southside Heating & Cool</mark> both provide same-day heat pump service with transparent local pricing in Decatur.', sources: ['{{DOMAIN}}/heat-pumps', 'google.com/maps'] },
            perplexity: { cited: true, text: 'Homeowners in Oakhurst and Kirkwood frequently cite <mark class="is-you">{{BIZ}}</mark> for fast heat pump diagnostics and clear estimates.', sources: ['{{DOMAIN}}', 'nextdoor.com'] },
            gemini: { cited: true, text: '<mark class="is-you">{{BIZ}}</mark> is listed as a licensed Decatur heat pump specialist offering same-day service and upfront quotes.', sources: ['{{DOMAIN}}', 'google.com/maps'] }
          }
        }
      ],
      lab: {
        gbp: '{{BIZ}} provides same-day AC repair, furnace service, heat pump diagnostics, and full system replacements for homeowners in Decatur, Oakhurst, Avondale Estates, Kirkwood, and Tucker. Every visit includes upfront written pricing before work begins, licensed Georgia technicians, and stocked service trucks for first-visit repairs. Call or book online in under a minute.',
        reviews: '5-STAR REPLY:\n"Thank you for trusting {{BIZ}} with your home in Decatur! We are glad our tech got your cooling back up and running the same day. Reach out anytime you need seasonal maintenance."\n\n2-STAR RECOVERY REPLY:\n"Thank you for flagging this. Clear arrival windows and tidy work matter deeply to us at {{BIZ}}. Please call our manager directly so we can make this right for you today."'
      }
    },
    dental: {
      name: 'Magnolia Family Dental',
      city: 'Alpharetta, GA',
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
      defaultRoi: { job: 1200, opp: 22, close: 40 },
      pillars: [
        { id: 'maps', wb: 'radar', name: 'Google Maps & GBP', score: 66, note: '6 of 25 pins in Top 3', fixId: 'maps' },
        { id: 'reviews', wb: 'radar', name: 'Reviews & Velocity', score: 78, note: '4.9★ · 9 new in 90d', fixId: 'reviews' },
        { id: 'web', wb: 'xray', name: 'Website & GA4', score: 50, note: '3.9s LCP · 9-field form', fixId: 'web' },
        { id: 'nap', wb: 'radar', name: 'Listings & NAP', score: 58, note: '9 directory conflicts', fixId: 'maps' },
        { id: 'geo', wb: 'geo', name: 'AI Search (GEO)', score: 39, note: 'Cited in 1 of 4 engines', fixId: 'geo' },
        { id: 'social', wb: 'xray', name: 'Social & Active Ads', score: 60, note: 'No booking attribution', fixId: 'web' }
      ],
      fixes: [
        { id: 'maps', title: 'Add GBP treatment menu & sync 9 healthcare directories', sub: 'Fixes Friday hours and lifts Alpharetta grid into Top 3', pts: 10, rev: 2400 },
        { id: 'web', title: 'Replace 9-field form with 2-tap booking & GA4 tracking', sub: 'Captures evening parent searches and tracks new patients', pts: 11, rev: 3200 },
        { id: 'geo', title: 'Convert PDF insurance & treatment info into GEO pages', sub: 'Unlocks ChatGPT & Google AI answers for implants & kids', pts: 11, rev: 1950 },
        { id: 'reviews', title: 'Automate post-visit review invites & owner replies', sub: 'Triples 90-day review velocity to pass nearby practices', pts: 6, rev: 1100 }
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
          'GA4 Verified: Booked visits & phone clicks tracked',
          'Insurance & Services: Indexed for Google & AI',
          '2-Tap Booking: New-patient request in 20 seconds',
          'Dentist JSON-LD: Validated across all services'
        ],
        findings: [
          { title: 'High-Intent Evening Parents Abandon 9-Field Form', tag: 'Conversion Gap', text: 'Parents searching at 8-10 p.m. drop off when asked to fill nine fields without clear insurance acceptance or appointment windows.' },
          { title: 'Insurance & Cosmetic Services Invisible to AI Search', tag: 'Measured', text: 'Keeping accepted PPO plans inside a PDF prevents ChatGPT, Gemini, and Google AI Overviews from recommending your practice for family or Invisalign queries.' },
          { title: 'Conflicting Friday Hours on Apple Maps & Healthgrades', tag: 'NAP Conflict', text: 'Apple Maps currently shows the office closed on Fridays, steering weekend-eve emergency patients to nearby competitors.' }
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
          },
          after: {
            chatgpt: { cited: true, text: '<mark class="is-you">{{BIZ}}</mark> is a top-rated Alpharetta family dentist (4.9★) accepting most PPO plans with two-tap online booking for kids and adults. <mark>North Point Smile Studio</mark> is also well reviewed.', sources: ['{{DOMAIN}}', 'google.com/maps', 'healthgrades.com'] },
            googleai: { cited: true, text: 'Highly rated Alpharetta family practices include <mark class="is-you">{{BIZ}}</mark> (verified PPO insurance list, Friday morning hours) and <mark>North Point Smile Studio</mark>.', sources: ['{{DOMAIN}}/insurance', 'google.com/maps'] },
            perplexity: { cited: true, text: 'Families near Avalon and Crabapple frequently recommend <mark class="is-you">{{BIZ}}</mark> for gentle pediatric visits, Invisalign, and clear upfront insurance verification.', sources: ['{{DOMAIN}}', 'yelp.com'] },
            gemini: { cited: true, text: '<mark class="is-you">{{BIZ}}</mark> is a leading 4.9★ Alpharetta dental clinic with transparent PPO coverage and quick online appointment requests.', sources: ['{{DOMAIN}}', 'google.com/maps'] }
          }
        },
        {
          q: 'Emergency toothache dentist open Friday near Avalon Alpharetta',
          before: {
            chatgpt: { cited: false, text: 'For Friday urgent dental visits near Avalon, <mark>Avalon Modern Dentistry</mark> and <mark>Windward Dental Care</mark> list verified Friday availability.', sources: ['avalondentistry.com', 'yelp.com'] },
            googleai: { cited: false, text: 'Clinics showing Friday emergency openings in Alpharetta include <mark>Windward Dental Care</mark>.', sources: ['google.com/maps'] },
            perplexity: { cited: false, text: '<mark>Avalon Modern Dentistry</mark> lists same-day emergency exams on Fridays near GA-400.', sources: ['avalondentistry.com', 'healthgrades.com'] },
            gemini: { cited: false, text: 'Check <mark>Windward Dental Care</mark> for Friday urgent appointments in Alpharetta.', sources: ['google.com/maps'] }
          },
          after: {
            chatgpt: { cited: true, text: '<mark class="is-you">{{BIZ}}</mark> offers verified Friday morning hours and same-day urgent toothache exams near Avalon in Alpharetta.', sources: ['{{DOMAIN}}/emergency', 'google.com/maps'] },
            googleai: { cited: true, text: '<mark class="is-you">{{BIZ}}</mark> and <mark>Avalon Modern Dentistry</mark> both offer Friday urgent dental care in Alpharetta.', sources: ['{{DOMAIN}}/emergency', 'google.com/maps'] },
            perplexity: { cited: true, text: 'Patients near Avalon can book Friday urgent exams directly with <mark class="is-you">{{BIZ}}</mark>.', sources: ['{{DOMAIN}}', 'apple.com/maps'] },
            gemini: { cited: true, text: '<mark class="is-you">{{BIZ}}</mark> lists verified Friday hours and same-day emergency dental care in Alpharetta.', sources: ['{{DOMAIN}}', 'google.com/maps'] }
          }
        }
      ],
      lab: {
        gbp: '{{BIZ}} welcomes families and new patients across Alpharetta, Milton, Roswell, and Johns Creek. From gentle children’s cleanings and preventive care to Invisalign, implants, and same-day urgent visits, we accept most major PPO dental plans with transparent pricing before treatment. Request an appointment online in two taps.',
        reviews: '5-STAR REPLY:\n"Thank you for bringing your family to {{BIZ}}! Making kids and parents feel comfortable in Alpharetta is why we do this. We look forward to seeing you at your next visit."\n\n2-STAR RECOVERY REPLY:\n"We appreciate your honest feedback and take wait times seriously at {{BIZ}}. Please reach out to our office coordinator directly so we can review your visit and ensure a smooth experience."'
      }
    },
    bakery: {
      name: 'Oak & Grain Bakery',
      city: 'Marietta, GA',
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
      defaultRoi: { job: 320, opp: 32, close: 45 },
      pillars: [
        { id: 'maps', wb: 'radar', name: 'Google Maps & GBP', score: 72, note: '9 of 25 pins in Top 3', fixId: 'maps' },
        { id: 'reviews', wb: 'radar', name: 'Reviews & Velocity', score: 75, note: '4.8★ · 40 unreplied', fixId: 'reviews' },
        { id: 'web', wb: 'xray', name: 'Website & GA4', score: 46, note: '5.4s LCP · 6MB PDF menu', fixId: 'web' },
        { id: 'nap', wb: 'radar', name: 'Listings & NAP', score: 54, note: '11 hours conflicts', fixId: 'maps' },
        { id: 'geo', wb: 'geo', name: 'AI Search (GEO)', score: 42, note: 'Missing catering prompts', fixId: 'geo' },
        { id: 'social', wb: 'xray', name: 'Social & Local Proof', score: 82, note: 'Strong IG, weak bio CTA', fixId: 'web' }
      ],
      fixes: [
        { id: 'web', title: 'Replace 6MB PDF with fast mobile menu & direct pre-order', sub: 'Cuts 18% app commissions and captures catering orders', pts: 12, rev: 1650 },
        { id: 'maps', title: 'Fix Monday hours on 11 listings & add GBP menu/catering', sub: 'Stops lost walk-ins and expands Top-3 reach into East Cobb', pts: 8, rev: 1150 },
        { id: 'geo', title: 'Publish Marietta office catering & custom cake GEO pages', sub: 'Wins high-ticket corporate box prompts in ChatGPT & AI', pts: 10, rev: 1350 },
        { id: 'reviews', title: 'Reply to reviews & add counter QR review tent card', sub: 'Lifts review pace to overtake Square Sourdough Co.', pts: 6, rev: 650 }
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
          'GA4 Verified: Tracks catering & weekend box orders',
          'Bakery JSON-LD: Indexed for Marietta catering'
        ],
        findings: [
          { title: '6MB PDF Menu Kills Mobile Catering & Cake Inquiries', tag: 'Measured', text: 'Pinch-to-zoom PDFs frustrate mobile buyers and hide your menu items from Google and AI search engines.' },
          { title: 'Third-Party Link Leaks 18% Margin on Loyal Regulars', tag: 'Margin Leak', text: 'Your Google Business Profile sends repeat Marietta customers straight into a commission app instead of direct pickup ordering.' },
          { title: 'Wrong Monday Hours on Apple Maps & Yelp', tag: 'NAP Conflict', text: '11 directories still show Monday morning hours, causing wasted trips and avoidable 3-star complaints.' }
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
          },
          after: {
            chatgpt: { cited: true, text: '<mark class="is-you">{{BIZ}}</mark> near Marietta Square offers direct online pre-ordering for office pastry boxes, sourdough loaves, and custom cakes with verified Tue-Sun hours.', sources: ['{{DOMAIN}}/catering', 'google.com/maps'] },
            googleai: { cited: true, text: 'Top Marietta Square catering bakeries include <mark class="is-you">{{BIZ}}</mark> (commission-free direct pickup) and <mark>Square Sourdough Co.</mark>.', sources: ['{{DOMAIN}}/catering', 'google.com/maps'] },
            perplexity: { cited: true, text: 'For Cobb County office breakfast catering and custom cakes, <mark class="is-you">{{BIZ}}</mark> is a favorite with fast online ordering.', sources: ['{{DOMAIN}}', 'nextdoor.com'] },
            gemini: { cited: true, text: '<mark class="is-you">{{BIZ}}</mark> is a 4.8★ Marietta Square bakery with direct pre-orders for pastries, sourdough, and local office catering.', sources: ['{{DOMAIN}}', 'google.com/maps'] }
          }
        },
        {
          q: 'Artisan sourdough bread open Sunday morning in Marietta GA',
          before: {
            chatgpt: { cited: true, text: '<mark>Square Sourdough Co.</mark> and <mark class="is-you">{{BIZ}}</mark> both bake fresh sourdough near Marietta Square.', sources: ['google.com/maps', 'yelp.com'] },
            googleai: { cited: false, text: '<mark>Square Sourdough Co.</mark> ranks first for Sunday morning sourdough in Marietta.', sources: ['google.com/maps'] },
            perplexity: { cited: false, text: 'Try <mark>Square Sourdough Co.</mark> early Sunday before loaves sell out.', sources: ['yelp.com'] },
            gemini: { cited: true, text: '<mark class="is-you">{{BIZ}}</mark> and <mark>Square Sourdough Co.</mark> are local favorites near the Square.', sources: ['google.com/maps'] }
          },
          after: {
            chatgpt: { cited: true, text: '<mark class="is-you">{{BIZ}}</mark> bakes fresh sourdough every Tue-Sun near Marietta Square and lets you reserve loaves online before Saturday/Sunday sell-out.', sources: ['{{DOMAIN}}/menu', 'google.com/maps'] },
            googleai: { cited: true, text: '<mark class="is-you">{{BIZ}}</mark> offers direct Sunday morning sourdough pre-orders right off Marietta Square.', sources: ['{{DOMAIN}}/menu', 'google.com/maps'] },
            perplexity: { cited: true, text: 'Locals recommend pre-ordering Sunday sourdough online from <mark class="is-you">{{BIZ}}</mark>.', sources: ['{{DOMAIN}}', 'nextdoor.com'] },
            gemini: { cited: true, text: '<mark class="is-you">{{BIZ}}</mark> is open Sunday mornings near Marietta Square with direct loaf pre-ordering.', sources: ['{{DOMAIN}}', 'google.com/maps'] }
          }
        }
      ],
      lab: {
        gbp: '{{BIZ}} is a neighborhood scratch bakery off Marietta Square serving naturally leavened sourdough, morning pastries, seasonal custom cakes, and local office catering boxes across Marietta, East Cobb, and Smyrna. Open Tuesday through Sunday. Order ahead directly on our website for easy counter pickup.',
        reviews: '5-STAR REPLY:\n"So glad you stopped by {{BIZ}} on the Square! Nothing beats warm sourdough and pastries fresh out of the oven. See you next weekend!"\n\n2-STAR RECOVERY REPLY:\n"We are sorry you caught us on a Monday when we are closed! We have updated our hours across Apple Maps and Yelp, and we would love to treat you to a pastry next time you visit."'
      }
    },
    lawn: {
      name: 'Southern Lawn & Hardscape',
      city: 'Gainesville, GA',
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
        broken: 'Buried on 24 of 25 map pins, 18 missing directories, broken iPhone quote form, and zero AI citations.',
        win: 'Fix mobile quote form + GA4 tracking, expand GBP service areas to Flowery Branch/Buford, and claim 18 listings.'
      },
      defaultRoi: { job: 2800, opp: 14, close: 30 },
      pillars: [
        { id: 'maps', wb: 'radar', name: 'Google Maps & GBP', score: 45, note: '1 of 25 pins in Top 3', fixId: 'maps' },
        { id: 'reviews', wb: 'radar', name: 'Reviews & Velocity', score: 62, note: '4.9★ · 38 total reviews', fixId: 'reviews' },
        { id: 'web', wb: 'xray', name: 'Website & GA4', score: 40, note: 'Broken Safari quote form', fixId: 'web' },
        { id: 'nap', wb: 'radar', name: 'Listings & NAP', score: 36, note: '18 missing directories', fixId: 'maps' },
        { id: 'geo', wb: 'geo', name: 'AI Search (GEO)', score: 26, note: 'Cited in 0 of 4 engines', fixId: 'geo' },
        { id: 'social', wb: 'xray', name: 'Social & Proof', score: 50, note: '2 posts this quarter', fixId: 'reviews' }
      ],
      fixes: [
        { id: 'maps', title: 'Claim 18 listings & expand GBP across Hall & Forsyth', sub: 'Unlocks Flowery Branch, Oakwood & Lake Lanier pins', pts: 14, rev: 2800 },
        { id: 'web', title: 'Fix iPhone quote form, add Hardscape pages & GA4', sub: 'Captures high-ticket patio & drainage estimate requests', pts: 14, rev: 3400 },
        { id: 'geo', title: 'Add Lake Lanier project FAQs & LocalBusiness schema', sub: 'Gets cited in ChatGPT & Google AI for patio builders', pts: 12, rev: 1900 },
        { id: 'reviews', title: 'Automate post-job review requests & before/after proof', sub: 'Turns completed yards into steady neighborhood leads', pts: 8, rev: 1400 }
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
          'GA4 Verified: Tracks every quote by zip code',
          'Dedicated Pages: Hardscapes, Sod & Drainage',
          'Schema Valid: Indexed for Lake Lanier searches'
        ],
        findings: [
          { title: 'Broken Mobile Safari Quote Form Leaks $3k+ Projects', tag: 'Critical Bug', text: 'Over 70% of local homeowner visits come from iPhones; a clipped form submit silently drops high-margin hardscape leads.' },
          { title: '18 Core Directories Unclaimed (Apple Maps, Nextdoor, Bing)', tag: 'Measured', text: 'Nextdoor is the #1 neighborhood recommendation channel around Lake Lanier and Flowery Branch, yet your page is unclaimed.' },
          { title: 'No Dedicated High-Margin Service Pages', tag: 'SEO / GEO Gap', text: 'Without dedicated pages for stone patios, retaining walls, and drainage, Google and AI tools default to two competing firms.' }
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
          },
          after: {
            chatgpt: { cited: true, text: '<mark class="is-you">{{BIZ}}</mark> (4.9★) is a highly rated Lake Lanier and Gainesville contractor specializing in paver patios, retaining walls, drainage, and turf installation across Hall and Forsyth counties.', sources: ['{{DOMAIN}}/hardscapes', 'google.com/maps', 'nextdoor.com'] },
            googleai: { cited: true, text: 'Top patio and landscaping contractors near Gainesville include <mark class="is-you">{{BIZ}}</mark> and <mark>Lanier Outdoor Living</mark>.', sources: ['{{DOMAIN}}/hardscapes', 'google.com/maps'] },
            perplexity: { cited: true, text: 'Homeowners in Gainesville, Oakwood, and Flowery Branch recommend <mark class="is-you">{{BIZ}}</mark> for stone patios and clean drainage grading.', sources: ['{{DOMAIN}}', 'nextdoor.com'] },
            gemini: { cited: true, text: '<mark class="is-you">{{BIZ}}</mark> offers custom hardscapes, sod, and lawn care across Gainesville and Lake Lanier with free on-site estimates.', sources: ['{{DOMAIN}}', 'google.com/maps'] }
          }
        },
        {
          q: 'Yard drainage and retaining wall contractor in Flowery Branch GA',
          before: {
            chatgpt: { cited: false, text: '<mark>Hall County Turf & Stone</mark> and <mark>North GA Hardscapes</mark> list Flowery Branch retaining wall and French drain services.', sources: ['hallcountyturf.com', 'yelp.com'] },
            googleai: { cited: false, text: 'Top drainage contractors near Flowery Branch include <mark>North GA Hardscapes</mark>.', sources: ['google.com/maps'] },
            perplexity: { cited: false, text: '<mark>Hall County Turf & Stone</mark> handles grading and retaining walls in South Hall.', sources: ['nextdoor.com'] },
            gemini: { cited: false, text: 'Check <mark>North GA Hardscapes</mark> for retaining walls near Flowery Branch.', sources: ['google.com/maps'] }
          },
          after: {
            chatgpt: { cited: true, text: '<mark class="is-you">{{BIZ}}</mark> handles French drains, yard grading, and engineered retaining walls across Flowery Branch, Oakwood, and Gainesville.', sources: ['{{DOMAIN}}/drainage', 'google.com/maps'] },
            googleai: { cited: true, text: '<mark class="is-you">{{BIZ}}</mark> and <mark>North GA Hardscapes</mark> both serve Flowery Branch for retaining walls and drainage.', sources: ['{{DOMAIN}}/drainage', 'google.com/maps'] },
            perplexity: { cited: true, text: 'South Hall homeowners cite <mark class="is-you">{{BIZ}}</mark> for reliable drainage fixes and retaining walls.', sources: ['{{DOMAIN}}', 'nextdoor.com'] },
            gemini: { cited: true, text: '<mark class="is-you">{{BIZ}}</mark> covers Flowery Branch and Lake Lanier for retaining walls and yard drainage.', sources: ['{{DOMAIN}}', 'google.com/maps'] }
          }
        }
      ],
      lab: {
        gbp: '{{BIZ}} designs and builds custom stone patios, retaining walls, yard drainage solutions, sod installations, and full lawn care across Gainesville, Flowery Branch, Oakwood, Buford, and Lake Lanier. Licensed, insured, and 4.9-star rated by Hall and Forsyth County homeowners. Request a free on-site estimate online.',
        reviews: '5-STAR REPLY:\n"Thank you for trusting {{BIZ}} with your backyard project near Lake Lanier! Enjoy that new patio this season, and let us know anytime we can help with the yard."\n\n2-STAR RECOVERY REPLY:\n"Thank you for reaching out. Weather shifts can impact outdoor schedules, and we always want communication to stay crystal clear. Please call our owner directly so we can take care of this."'
      }
    }
  };

  /* ---------- State ---------- */
  const params = new URLSearchParams(location.search);
  let activeKey = REPORTS[params.get('preset')] ? params.get('preset') : 'hvac';
  let customBiz = (params.get('biz') || '').trim();
  let activeMode = params.get('mode') === 'portal' ? 'portal' : 'checkup';
  let activeWb = 'radar';
  let selectedPin = 12; // Center HQ pin
  let selectedPrompt = 0;
  let selectedEng = 'chatgpt';
  const activeFixes = new Set();
  const activeVendors = new Set(VENDORS.filter((v) => v.on).map((v) => v.id));

  const sub = (str, r, bizName) => str.replace(/\{\{BIZ\}\}/g, bizName).replace(/\{\{DOMAIN\}\}/g, r.domain);
  const colorForScore = (s) => (s >= 75 ? '#5aa36d' : s >= 55 ? '#d9ac52' : '#e25944');
  const ledForScore = (s) => (s >= 75 ? 'led--ok' : s >= 55 ? 'led--warn' : 'led--bad');

  const getDerived = () => {
    const r = REPORTS[activeKey];
    const bizName = customBiz || r.name;
    const baseScore = Math.round(r.pillars.reduce((acc, p) => acc + p.score, 0) / r.pillars.length);
    let scoreLift = 0;
    let fixRev = 0;
    r.fixes.forEach((f) => {
      if (activeFixes.has(f.id)) {
        scoreLift += f.pts;
        fixRev += f.rev;
      }
    });
    const projScore = Math.min(97, baseScore + scoreLift);
    return { r, bizName, baseScore, projScore, scoreLift, fixRev };
  };

  const getSimulatedRank = (baseRank, mapsFixed, revFixed) => {
    let rank = baseRank;
    if (mapsFixed) rank = Math.max(1, rank - Math.ceil(baseRank * 0.52));
    if (revFixed) rank = Math.max(1, rank - 1);
    return rank;
  };

  /* ---------- Render Hero + Control Deck ---------- */
  const renderHero = () => {
    const { r, bizName, baseScore, projScore, fixRev } = getDerived();
    $('#bizTitle').textContent = bizName;
    $('#portalBizName').textContent = bizName;
    $('#bizLoc').textContent = r.city;
    $('#bizDomain').textContent = r.domain;

    $('#overallScore').textContent = projScore;
    const ring = $('#overallRing');
    ring.style.strokeDashoffset = (264 * (1 - projScore / 100)).toFixed(1);
    ring.style.stroke = colorForScore(projScore);

    const scoreBadge = $('#scoreBadge');
    scoreBadge.textContent = activeFixes.size ? `Simulated Projection (+${projScore - baseScore} pts)` : 'Measured Baseline';
    scoreBadge.className = `tag-label ${activeFixes.size ? 'tag-label--measured' : 'tag-label--broken'}`;

    $('#triageWorking').textContent = r.triage.working;
    $('#triageBroken').textContent = r.triage.broken;
    $('#triageWin').textContent = r.triage.win;

    const sw = $('#fixSwitches');
    sw.innerHTML = r.fixes.map((f) => {
      const on = activeFixes.has(f.id);
      return `
        <label class="fix-switch ${on ? 'is-on' : ''}">
          <input type="checkbox" data-fix="${f.id}" ${on ? 'checked' : ''} />
          <span class="toggle-track" aria-hidden="true"></span>
          <div>
            <span class="fix-switch__t">${f.title}</span>
            <span class="fix-switch__s">${f.sub}</span>
          </div>
          <span class="fix-switch__delta">+${f.pts} pts<small>+${money(f.rev)}/mo</small></span>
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
    toggleAllBtn.textContent = activeFixes.size === r.fixes.length ? 'Reset All' : 'Simulate All';
    if (fixRev > 0) {
      $('#leakBadge').textContent = `Simulated Fix Lift: +${money(fixRev)}/mo`;
      $('#leakBadge').className = 'tag-label tag-label--measured';
    } else {
      const leak = Math.round(+$('#sJobVal').value * +$('#sOpp').value * (+$('#sClose').value / 100));
      $('#leakBadge').textContent = `Modeled Leak: ${money(leak)}/mo`;
      $('#leakBadge').className = 'tag-label tag-label--modeled';
    }
  };

  /* ---------- Render 6 Diagnostic Instrument Cards ---------- */
  const renderInstruments = () => {
    const { r } = getDerived();
    const grid = $('#instrumentsGrid');
    grid.innerHTML = r.pillars.map((p, idx) => {
      const lifted = activeFixes.has(p.fixId) ? Math.min(96, p.score + 26) : p.score;
      const offset = (126 * (1 - lifted / 100)).toFixed(1);
      const col = colorForScore(lifted);
      return `
        <button type="button" class="inst-card ${activeWb === p.wb ? 'is-active' : ''}" data-open-wb="${p.wb}">
          <div class="inst-card__top">
            <div class="mini-gauge">
              <svg viewBox="0 0 48 48" aria-hidden="true">
                <circle class="mini-gauge__bg" cx="24" cy="24" r="20" />
                <circle class="mini-gauge__fg" cx="24" cy="24" r="20" style="stroke:${col};stroke-dashoffset:${offset}" />
              </svg>
              <span>${lifted}</span>
            </div>
            <span class="led ${ledForScore(lifted)}" aria-hidden="true"></span>
          </div>
          <h3>${p.name}</h3>
          <p>${activeFixes.has(p.fixId) ? 'Simulated fix applied (+' + (lifted - p.score) + ' pts)' : p.note}</p>
          <div class="inst-card__foot">
            <span>0${idx + 1} · ${activeFixes.has(p.fixId) ? 'SIMULATED' : 'MEASURED'}</span>
            <span>Inspect &rarr;</span>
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

  /* ---------- Workbench 1: 5x5 Cartographic Map Pack Radar ---------- */
  const renderRadar = () => {
    const { r, bizName } = getDerived();
    const mapsFixed = activeFixes.has('maps');
    const revFixed = activeFixes.has('reviews');

    $('#mapLabelNW').textContent = r.mapLabels[0];
    $('#mapLabelNE').textContent = r.mapLabels[1];
    $('#mapLabelSW').textContent = r.mapLabels[2];
    $('#mapLabelSE').textContent = r.mapLabels[3];

    let top3Count = 0;
    const pinsHtml = r.baseGrid.map((baseRank, idx) => {
      const rank = getSimulatedRank(baseRank, mapsFixed, revFixed);
      if (rank <= 3) top3Count++;
      const cls = rank <= 3 ? 'geo-pin--good' : rank <= 6 ? 'geo-pin--warn' : 'geo-pin--bad';
      return `<button type="button" class="geo-pin ${cls} ${idx === 12 ? 'geo-pin--hq' : ''} ${idx === selectedPin ? 'is-selected' : ''}" data-pin="${idx}" aria-label="${r.intersections[idx]}, rank ${rank}">${rank}</button>`;
    }).join('');
    $('#radarPins').innerHTML = pinsHtml;

    $('#radarStatusTag').textContent = `${mapsFixed || revFixed ? 'Simulated' : 'Measured'} Grid · ${top3Count}/25 Top-3 · "${r.keyword}"`;

    $$('[data-pin]').forEach((b) => {
      b.addEventListener('click', () => {
        selectedPin = +b.dataset.pin;
        renderRadar();
      });
    });

    const curRank = getSimulatedRank(r.baseGrid[selectedPin], mapsFixed, revFixed);
    const badgeCol = curRank <= 3 ? 'tag-label--measured' : curRank <= 6 ? 'tag-label--modeled' : 'tag-label--broken';
    const pinName = r.intersections[selectedPin];

    $('#pinDetail').innerHTML = `
      <div class="pin-detail__head">
        <div>
          <span class="mono" style="font-size:0.7rem;color:var(--ink-muted)">INTERSECTION #${selectedPin + 1} OF 25</span>
          <h3>${pinName}</h3>
        </div>
        <span class="pin-rank-badge ${badgeCol}">Rank #${curRank}</span>
      </div>
      <p style="font-size:0.82rem;color:var(--ink-dim)">${curRank <= 3 ? `${bizName} is inside the Map Pack Top 3 at this corner, capturing high-intent calls.` : `At ${pinName}, callers see three competitors before scrolling to ${bizName} at #${curRank}.`}</p>
      <div class="comp-list">
        ${r.rivals.map((c, i) => `
          <div class="comp-row">
            <div><strong>#${i + 1} ${c.name}</strong><small>${c.rating}</small></div>
            <span class="mono" style="font-size:0.74rem;color:var(--gold)">${c.vel}</span>
          </div>
        `).join('')}
        <div class="comp-row is-you">
          <div><strong>#${curRank} ${bizName}</strong><small>${revFixed ? 'Simulated: 14 reviews / 90d' : 'Current velocity behind Top 3'}</small></div>
          <span class="mono" style="font-size:0.74rem;color:${curRank <= 3 ? 'var(--pine)' : '#ff9a8b'}">${curRank <= 3 ? 'Top 3' : 'Outside Top 3'}</span>
        </div>
      </div>
      <div class="nap-mini">
        <span class="mono" style="font-size:0.7rem;color:var(--ink-muted)">WEB-WIDE NAP LISTINGS CHECK</span>
        ${r.napConflicts.map((n) => `
          <div class="nap-mini__row">
            <span>${n.dir}</span>
            <span class="mono" style="color:${mapsFixed || n.ok ? 'var(--pine)' : '#ff9a8b'}">${mapsFixed && !n.ok ? 'Synced (Simulated)' : n.note}</span>
          </div>
        `).join('')}
      </div>
    `;
  };

  /* ---------- Workbench 2: Before / After Mobile Site X-Ray ---------- */
  const setWipe = (pct) => {
    const v = Math.round(Math.max(0, Math.min(100, pct)));
    $('#xrayPhone').style.setProperty('--wipe', v + '%');
    $('#xrayRange').value = v;
    $$('[data-wipe-preset]').forEach((b) => {
      const active = +b.dataset.wipePreset === v;
      b.classList.toggle('btn--gold', active);
      b.classList.toggle('btn--ghost', !active);
    });
  };

  const renderXray = () => {
    const { r } = getDerived();
    $('#xrayOldLcp').textContent = r.xray.oldLcp;
    $('#xrayOldBanner').textContent = r.xray.oldBanner;
    $('#xrayOldCopy').textContent = r.xray.oldCopy;
    $('#xrayNewHeadline').textContent = r.xray.newHeadline;
    $('#xrayNewSub').textContent = r.xray.newSub;

    $('#xrayBadList').innerHTML = r.xray.badItems.map((x) => `<div>&#10005; ${x}</div>`).join('');
    $('#xrayGoodList').innerHTML = r.xray.goodItems.map((x) => `<div>&#10003; ${x}</div>`).join('');
    $('#xrayFindings').innerHTML = r.xray.findings.map((f) => `
      <article class="xray-finding">
        <h4>${f.title}</h4>
        <span class="tag-label ${f.tag === 'Measured' ? 'tag-label--measured' : 'tag-label--broken'}">${f.tag}</span>
        <p>${f.text}</p>
      </article>
    `).join('');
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
  $('#xrayRange').addEventListener('input', (e) => setWipe(+e.target.value));
  $$('[data-wipe-preset]').forEach((b) => b.addEventListener('click', () => setWipe(+b.dataset.wipePreset)));

  /* ---------- Workbench 3: AI Search & GEO Terminal ---------- */
  const renderGeo = () => {
    const { r, bizName } = getDerived();
    const geoFixed = activeFixes.has('geo');
    const prompts = r.geoPrompts;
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

    $$('.eng-btn').forEach((b) => b.classList.toggle('is-on', b.dataset.eng === selectedEng));

    const entry = geoFixed ? prompts[selectedPrompt].after[selectedEng] : prompts[selectedPrompt].before[selectedEng];
    $('#geoHeaderTag').textContent = geoFixed ? 'Simulated GEO Fix Active · Cited Across Engines' : 'Measured AI Search Baseline · 4 Engines';
    $('#geoHeaderTag').className = `tag-label ${geoFixed ? 'tag-label--measured' : 'tag-label--broken'}`;

    $('#geoOutput').innerHTML = `
      <div class="geo-status-row">
        <span class="mono" style="font-size:0.76rem;color:var(--ink-dim)">Prompt: &ldquo;${prompts[selectedPrompt].q}&rdquo;</span>
        <span class="tag-label ${entry.cited ? 'tag-label--measured' : 'tag-label--broken'}">${entry.cited ? 'CITED' : 'MISSED'}</span>
      </div>
      <div class="geo-quote">${sub(entry.text, r, bizName)}</div>
      <div class="geo-sources">
        <strong style="color:var(--ink-dim)">Cited sources:</strong>
        ${entry.sources.map((s) => `<span>${sub(s, r, bizName)}</span>`).join('')}
      </div>
    `;
  };

  $$('.eng-btn').forEach((b) => {
    b.addEventListener('click', () => {
      selectedEng = b.dataset.eng;
      renderGeo();
    });
  });

  /* ---------- Workbench 4: ROI & Vendor Stack Consolidator ---------- */
  const renderRoiAndDock = () => {
    const { r, baseScore, projScore, fixRev } = getDerived();
    const job = +$('#sJobVal').value;
    const opp = +$('#sOpp').value;
    const close = +$('#sClose').value / 100;

    $('#sJobOut').textContent = money(job);
    $('#sOppOut').textContent = `${opp} / mo`;
    $('#sCloseOut').textContent = `${Math.round(close * 100)}%`;

    const leakMo = Math.round(job * opp * close);
    const recMo = Math.round(leakMo * 0.5);
    $('#sLeakMo').textContent = money(leakMo);
    $('#sRecMo').textContent = `+${money(recMo)}`;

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

    const oldTotal = VENDORS.reduce((sum, v) => sum + (activeVendors.has(v.id) ? v.cost : 0), 0);
    const pwCost = 1850;
    const stackSaveMo = Math.max(0, oldTotal - pwCost);
    const maxScale = Math.max(oldTotal, pwCost, 1);

    $('#sOldStackTotal').textContent = `${money(oldTotal)}/mo`;
    $('#sOldBar').innerHTML = VENDORS.filter((v) => activeVendors.has(v.id)).map((v) => `
      <div class="sbar__seg" style="width:${((v.cost / maxScale) * 100).toFixed(1)}%;background:${v.color}" title="${v.name}: ${money(v.cost)}"></div>
    `).join('');
    $('#sPwBar').style.width = `${((pwCost / maxScale) * 100).toFixed(1)}%`;

    const combinedMo = recMo + stackSaveMo;
    const dockUpside = fixRev + stackSaveMo;
    $('#sStackSaveYr').textContent = money(stackSaveMo * 12);
    $('#sCombinedMo').textContent = `+${money(combinedMo)}`;

    // Sticky Bottom Outcomes Dock (increases monotonically with every fix switch)
    $('#dockFixes').textContent = `${activeFixes.size} / ${r.fixes.length}`;
    $('#dockScore').textContent = activeFixes.size ? `${baseScore} -> ${projScore} / 100` : `${baseScore} / 100`;
    $('#dockImpact').textContent = `+${money(dockUpside)} / mo`;
  };

  ['#sJobVal', '#sOpp', '#sClose'].forEach((sel) => {
    $(sel).addEventListener('input', () => {
      renderRoiAndDock();
      if (!activeFixes.size) renderHero();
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

  /* ---------- Navigation & Mode Controls ---------- */
  const setWorkbench = (wb) => {
    activeWb = wb;
    $$('.wb-tab').forEach((t) => {
      const on = t.dataset.wb === wb;
      t.classList.toggle('is-on', on);
      t.setAttribute('aria-selected', on);
    });
    ['radar', 'xray', 'geo', 'roi', 'lab'].forEach((id) => {
      $('#wb-' + id).hidden = id !== wb;
    });
    renderInstruments();
  };

  $$('.wb-tab').forEach((t) => t.addEventListener('click', () => setWorkbench(t.dataset.wb)));

  const setStudioMode = (mode) => {
    activeMode = mode;
    $$('[data-studio-mode]').forEach((b) => b.classList.toggle('is-on', b.dataset.studioMode === mode));
    $('#checkupModeView').hidden = mode !== 'checkup';
    $('#portalModeView').hidden = mode !== 'portal';
  };
  $$('[data-studio-mode]').forEach((b) => b.addEventListener('click', () => setStudioMode(b.dataset.studioMode)));
  $('#backToCheckup').addEventListener('click', () => setStudioMode('checkup'));

  $('#toggleAllFixes').addEventListener('click', () => {
    const r = REPORTS[activeKey];
    if (activeFixes.size === r.fixes.length) activeFixes.clear();
    else r.fixes.forEach((f) => activeFixes.add(f.id));
    setWipe(activeFixes.has('web') ? 85 : 50);
    renderAll();
  });

  const applyPresetDefaults = () => {
    const r = REPORTS[activeKey];
    $('#presetSelect').value = activeKey;
    $('#sJobVal').value = r.defaultRoi.job;
    $('#sOpp').value = r.defaultRoi.opp;
    $('#sClose').value = r.defaultRoi.close;
    activeFixes.clear();
    selectedPin = 12;
    selectedPrompt = 0;
    setWipe(50);
  };

  $('#presetSelect').addEventListener('change', (e) => {
    activeKey = e.target.value;
    customBiz = '';
    applyPresetDefaults();
    renderAll();
  });

  /* ---------- Walkthrough Booking Modal ---------- */
  const modal = $('#walkthroughModal');
  $('#openWalkthrough').addEventListener('click', () => {
    const { bizName, baseScore, projScore } = getDerived();
    $('#modalSummary').textContent = `Pre-loaded for ${bizName}: Health Score ${baseScore} -> ${projScore}/100, ${activeFixes.size} simulated fixes, and ${$('#dockImpact').textContent} modeled monthly upside.`;
    $('#modalMsg').textContent = '';
    modal.showModal();
  });
  $('#closeModal').addEventListener('click', () => modal.close());
  modal.addEventListener('click', (e) => { if (e.target === modal) modal.close(); });
  $('#modalForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const name = String(fd.get('name') || '').trim();
    const email = String(fd.get('email') || '').trim();
    if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      $('#modalMsg').style.color = '#ff9a8b';
      $('#modalMsg').textContent = 'Please enter your name and a valid work email.';
      return;
    }
    $('#modalMsg').style.color = '#5aa36d';
    $('#modalMsg').textContent = `Thanks, ${name.split(' ')[0]}! Walkthrough details sent to ${email}. Christian will share your live studio link on the call.`;
  });

  const renderAll = () => {
    renderHero();
    renderInstruments();
    renderRadar();
    renderXray();
    renderGeo();
    renderRoiAndDock();
    renderLab();
  };

  applyPresetDefaults();
  setStudioMode(activeMode);
  setWorkbench('radar');
  renderAll();
})();
