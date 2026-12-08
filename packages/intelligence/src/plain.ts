/* Plain-English rewording for owner-facing text. No imports, so any screen can use it cheaply. */

/** Trade shorthand an owner should never have to decode. Order matters. */
const PLAIN_WORDS: Array<[RegExp, string]> = [
  [/\bCompressed mobile hero to WebP\b/g, 'Shrank the big photo at the top of your phone site'],
  [/\bsticky tap-to-call CTA\b/g, 'a tap-to-call button that stays on screen'],
  [/\bwired GA4 call & form conversion events\b/g, 'started counting calls and form requests in Google Analytics'],
  [/\bsecondary HVAC GBP categories\b/g, 'extra service categories to your Google Business Profile'],
  [/\(LCP ([\d.]+)s -> ([\d.]+)s\)/g, '(load time down from $1 to $2 seconds)'],
  [/\bUpdated canonical NAP\b/g, 'Corrected your business name, address and phone'],
  [/\bPassive DOM Audit\b/g, 'Page Check'],
  [/\bMap Pack Geo-Grid\b/g, 'Map Scan'],
  [/\bat baseline run\b/gi, 'for your first checkup'],
  [/\bverified at\b/g, 'measured at'],
  [/\blogged in first\b/g, 'in the first'],
  [/\bon (\w+) re-scan\b/g, 'on the $1 re-scan'],
  [/\bmobile LCP\b/gi, 'phone load time'],
  [/\bLab LCP\b/gi, 'load time'],
  [/\bLCP\b/g, 'load time'],
  [/\bcanonical NAP\b/gi, 'business name, address and phone'],
  [/\bNAP\b/g, 'name, address and phone'],
  [/\bGBP\b/g, 'Google Business Profile'],
  [/\bGA4\b/g, 'Google Analytics'],
  [/\bCTA\b/g, 'button'],
  [/\btCPA\b/g, 'automated bidding'],
  [/\bDecatur 5x5 Top-3 coverage\b/gi, 'Your top-three map coverage around Decatur'],
  [/\b5x5\b/g, '25-point'],
  [/\bTop-3\b/g, 'top three'],
  [/\bpins\b/g, 'spots'],
  [/\bto WebP\b/g, 'to a lighter image format'],
  [/\s*->\s*/g, ' to '],
  [/\s*&\s*/g, ' and '],
  [/\btel_click event\b/gi, 'phone-tap tracking'],
  [/\b(\d+)d\b/g, '$1 days'],
  [/\b(\d+(?:\.\d+)?)s\b/g, '$1 seconds'],
  [/\b(\d+)\/(\d+)\b/g, '$1 of $2']
];

export function plainEnglish(text: string): string {
  let out = text.trim();
  for (const [re, to] of PLAIN_WORDS) out = out.replace(re, to);
  return out.replace(/\s{2,}/g, ' ');
}

