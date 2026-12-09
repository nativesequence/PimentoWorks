// Classifies a room hit as a person, a link expander / security scanner, or a probable scanner.
// Privacy: works from the request at hand only. No IP address or raw user agent is ever stored.

export interface VisitContext {
  country?: string;
  city?: string;
  asOrg?: string;
  verifiedBot?: boolean;
  gpc?: boolean;
}

export type HitClass = 'bot' | 'suspect' | 'person';

const BOT_UA =
  /(bot\b|bot\/|crawler|spider|slurp|preview|facebookexternalhit|embedly|quora link|outbrain|pinterest|vkshare|w3c_validator|whatsapp|telegrambot|discordbot|skypeuripreview|microsoft office|ms-office|outlook-ios|bingpreview|googleimageproxy|google-safety|feedfetcher|proofpoint|mimecast|barracuda|forcepoint|symantec|trendmicro|sophos|safelinks|urldefense|zscaler|checkpoint|fortiguard|cisco|ironport|headlesschrome|phantomjs|python-requests|python-urllib|aiohttp|httpx|go-http-client|okhttp|java\/|libwww|curl\/|wget|node-fetch|undici|axios|postmanruntime|scrapy|lighthouse|pagespeed|gptbot|chatgpt|oai-searchbot|claudebot|claude-user|perplexity|applebot|yandex|baiduspider|duckduckbot|petalbot|semrush|ahrefs|mj12bot|dotbot|dataforseo)/i;

const CLOUD_ASN =
  /(amazon|aws|google cloud|google llc|microsoft|azure|digitalocean|ovh|hetzner|linode|akamai|vultr|oracle cloud|alibaba|tencent|leaseweb|choopa|contabo|scaleway|proofpoint|mimecast|barracuda|zscaler|forcepoint|cloudflare)/i;

export function classifyHit(userAgent: string | null, headers: Headers, ctx: VisitContext): HitClass {
  const ua = userAgent ?? '';
  if (!ua || ua.length < 20) return 'bot';
  if (ctx.verifiedBot) return 'bot';
  if (BOT_UA.test(ua)) return 'bot';
  if (headers.get('purpose') === 'prefetch' || headers.get('sec-purpose')?.includes('prefetch') || headers.get('x-moz') === 'prefetch') return 'bot';
  if (!headers.get('accept-language')) return 'suspect';
  if (ctx.asOrg && CLOUD_ASN.test(ctx.asOrg)) return 'suspect';
  return 'person';
}

export function deviceClass(userAgent: string | null): 'mobile' | 'tablet' | 'desktop' | 'unknown' {
  const ua = userAgent ?? '';
  if (!ua) return 'unknown';
  if (/ipad|tablet|kindle|silk/i.test(ua)) return 'tablet';
  if (/mobi|iphone|android/i.test(ua)) return 'mobile';
  return 'desktop';
}

export function visitFromHeaders(headers: Headers): VisitContext {
  try {
    const raw = headers.get('x-os-visit');
    const v = raw ? (JSON.parse(raw) as VisitContext) : {};
    if (headers.get('sec-gpc') === '1') return { gpc: true, verifiedBot: v.verifiedBot, asOrg: v.asOrg };
    return v;
  } catch {
    return {};
  }
}
