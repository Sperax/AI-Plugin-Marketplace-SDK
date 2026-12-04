/**
 * Outbound request guard for the gateway.
 *
 * The gateway fetches URLs that the caller controls (market index url, plugin manifest url,
 * plugin api url, OpenAPI spec url). Without a guard it can be pointed at loopback services,
 * private networks, or cloud metadata endpoints (SSRF). Every URL goes through
 * `assertPublicHttpUrl`, and redirects are followed manually so each hop is checked again.
 *
 * The check is syntactic (IP literals and well known internal host names) so that it also runs
 * on edge runtimes that have no DNS API. Operators that need to reach a private network on
 * purpose (for example a self hosted plugin on localhost) can set `allowPrivateNetworks`.
 */

export class UnsafeUrlError extends Error {
  constructor(
    public readonly url: string,
    public readonly reason: string,
  ) {
    super(`[gateway] refusing to request ${url}: ${reason}`);
    this.name = 'UnsafeUrlError';
  }
}

const BLOCKED_HOST_SUFFIXES = ['.localhost', '.local', '.internal', '.localdomain', '.lan', '.home'];

const isPrivateIPv4 = (a: number, b: number, c: number): boolean =>
  a === 0 ||
  a === 10 ||
  a === 127 ||
  a >= 224 ||
  (a === 100 && b >= 64 && b <= 127) ||
  (a === 169 && b === 254) ||
  (a === 172 && b >= 16 && b <= 31) ||
  (a === 192 && b === 0 && c === 0) ||
  (a === 192 && b === 168) ||
  (a === 198 && (b === 18 || b === 19));

const parseIPv4 = (host: string): [number, number, number, number] | undefined => {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!match) return undefined;
  const parts = match.slice(1).map(Number) as [number, number, number, number];
  return parts.every((p) => p <= 255) ? parts : undefined;
};

/** Expands an IPv6 literal (without brackets) into eight 16 bit groups. */
const parseIPv6 = (host: string): number[] | undefined => {
  let text = host.split('%')[0];
  const v4Tail = /(\d{1,3}(?:\.\d{1,3}){3})$/.exec(text);
  if (v4Tail) {
    const v4 = parseIPv4(v4Tail[1]);
    if (!v4) return undefined;
    const hi = ((v4[0] << 8) | v4[1]).toString(16);
    const lo = ((v4[2] << 8) | v4[3]).toString(16);
    text = text.slice(0, -v4Tail[1].length) + `${hi}:${lo}`;
  }

  const halves = text.split('::');
  if (halves.length > 2) return undefined;
  const head = halves[0] ? halves[0].split(':') : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const missing = 8 - head.length - tail.length;
  if (halves.length === 1 ? missing !== 0 : missing < 1) return undefined;

  const groups = [...head, ...Array(halves.length === 2 ? missing : 0).fill('0'), ...tail];
  const parsed = groups.map((g) => (/^[0-9a-f]{1,4}$/i.test(g) ? parseInt(g, 16) : NaN));
  return parsed.length === 8 && parsed.every((g) => !Number.isNaN(g)) ? parsed : undefined;
};

const isPrivateIPv6 = (groups: number[]): boolean => {
  const [g0, g1, g2, g3, g4, g5, g6, g7] = groups;
  const embedded = (hi: number, lo: number) =>
    isPrivateIPv4(hi >> 8, hi & 255, lo >> 8);

  if (groups.every((g) => g === 0)) return true; // ::
  if (groups.slice(0, 7).every((g) => g === 0) && g7 === 1) return true; // ::1
  if ((g0 & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
  if ((g0 & 0xffc0) === 0xfe80) return true; // fe80::/10 link local
  if ((g0 & 0xff00) === 0xff00) return true; // ff00::/8 multicast
  // ::a.b.c.d (deprecated IPv4 compatible) and ::ffff:a.b.c.d (IPv4 mapped)
  if (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0 && (g5 === 0 || g5 === 0xffff)) {
    return embedded(g6, g7);
  }
  // 64:ff9b::/96 NAT64 carries an IPv4 address in the last 32 bits
  if (g0 === 0x64 && g1 === 0xff9b && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0) {
    return embedded(g6, g7);
  }
  // 2002::/16 6to4 embeds the IPv4 address in bits 16 to 48
  if (g0 === 0x2002) return embedded(g1, g2);
  return false;
};

export interface UrlGuardOptions {
  /** Skip the private network check. Only for operators that need to reach internal hosts. */
  allowPrivateNetworks?: boolean;
}

/**
 * Parses `raw` and throws `UnsafeUrlError` unless it is an http(s) url that does not point at
 * a loopback, private, link local, or otherwise internal host.
 */
export const assertPublicHttpUrl = (raw: string, options: UrlGuardOptions = {}): URL => {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new UnsafeUrlError(String(raw), 'not a valid absolute url');
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new UnsafeUrlError(raw, `unsupported protocol ${url.protocol}`);
  }
  if (url.username || url.password) {
    throw new UnsafeUrlError(raw, 'credentials in the url are not allowed');
  }
  if (options.allowPrivateNetworks) return url;

  const host = url.hostname.toLowerCase().replace(/\.+$/, '');
  if (!host) throw new UnsafeUrlError(raw, 'missing host');

  if (host === 'localhost' || BLOCKED_HOST_SUFFIXES.some((s) => host.endsWith(s))) {
    throw new UnsafeUrlError(raw, 'internal host name');
  }

  if (host.startsWith('[')) {
    const groups = parseIPv6(host.slice(1, -1));
    if (!groups || isPrivateIPv6(groups)) {
      throw new UnsafeUrlError(raw, 'private or invalid IPv6 address');
    }
    return url;
  }

  const v4 = parseIPv4(host);
  if (v4 && isPrivateIPv4(v4[0], v4[1], v4[2])) {
    throw new UnsafeUrlError(raw, 'private IPv4 address');
  }
  return url;
};

const MAX_REDIRECTS = 5;
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

/**
 * `fetch` that validates the url and every redirect hop with `assertPublicHttpUrl`.
 */
export const guardedFetch = async (
  input: string | URL | Request,
  init: RequestInit = {},
  options: UrlGuardOptions = {},
): Promise<Response> => {
  let url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  let current: RequestInit =
    typeof input === 'object' && !(input instanceof URL)
      ? {
          body: (input as Request).body as any,
          headers: (input as Request).headers,
          method: (input as Request).method,
          ...init,
        }
      : init;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    assertPublicHttpUrl(url, options);
    const response = await fetch(url, { ...current, redirect: 'manual' });

    const location = REDIRECT_STATUSES.has(response.status)
      ? response.headers?.get('location')
      : undefined;
    if (!location) return response;

    url = new URL(location, url).href;
    const keepMethod = response.status === 307 || response.status === 308;
    if (!keepMethod && current.method && current.method.toUpperCase() !== 'GET') {
      const { body: _body, ...rest } = current;
      current = { ...rest, method: 'GET' };
    }
  }

  throw new UnsafeUrlError(url, `too many redirects (more than ${MAX_REDIRECTS})`);
};
