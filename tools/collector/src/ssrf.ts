import dns from 'node:dns/promises';
import net from 'node:net';

export class SsrfValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SsrfValidationError';
  }
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const normalized = ip.trim().toLowerCase();

  // IPv4-mapped IPv6 e.g. ::ffff:127.0.0.1
  if (normalized.startsWith('::ffff:')) {
    const v4Part = normalized.slice(7);
    if (net.isIPv4(v4Part)) return isPrivateOrReservedIp(v4Part);
  }

  if (net.isIPv4(normalized)) {
    const parts = normalized.split('.').map(Number);
    const [a, b] = parts;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8 RFC1918
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 RFC1918
    if (a === 192 && b === 168) return true; // 192.168.0.0/16 RFC1918
    if (a === 192 && b === 0 && parts[2] === 2) return true; // TEST-NET-1
    if (a >= 224) return true; // Multicast & reserved
    return false;
  }

  if (net.isIPv6(normalized)) {
    if (normalized === '::' || normalized === '::1') return true;
    if (normalized.startsWith('fe80:') || normalized.startsWith('fe9') || normalized.startsWith('fea') || normalized.startsWith('feb')) return true; // Link-local fe80::/10
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // Unique local fc00::/7
    if (normalized.startsWith('ff')) return true; // Multicast
    return false;
  }

  return true;
}

export function validateUrlSyntax(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new SsrfValidationError(`Invalid URL syntax: ${rawUrl}`);
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new SsrfValidationError(`Blocked non-HTTP(S) scheme: ${parsed.protocol}`);
  }
  if (parsed.username || parsed.password) {
    throw new SsrfValidationError('Blocked URL containing embedded credentials');
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    throw new SsrfValidationError(`Blocked local/internal hostname: ${host}`);
  }

  if (net.isIP(host) && isPrivateOrReservedIp(host)) {
    throw new SsrfValidationError(`Blocked private/reserved IP address: ${host}`);
  }

  return parsed;
}

export type DnsResolver = (hostname: string) => Promise<Array<{ address: string }>>;

export async function assertSafePublicUrl(
  rawUrl: string,
  resolver: DnsResolver = (h) => dns.lookup(h, { all: true })
): Promise<URL> {
  const parsed = validateUrlSyntax(rawUrl);
  const host = parsed.hostname.replace(/^\[|\]$/g, '');

  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new SsrfValidationError(`Blocked private/reserved IP address: ${host}`);
    }
    return parsed;
  }

  let records: Array<{ address: string }>;
  try {
    records = await resolver(host);
  } catch (err) {
    throw new SsrfValidationError(
      `DNS lookup failed for ${host}: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  if (!records.length) {
    throw new SsrfValidationError(`DNS returned no addresses for ${host}`);
  }

  for (const rec of records) {
    if (isPrivateOrReservedIp(rec.address)) {
      throw new SsrfValidationError(
        `Blocked hostname ${host} resolving to private/reserved IP ${rec.address}`
      );
    }
  }

  return parsed;
}
