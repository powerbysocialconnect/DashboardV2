/**
 * Best-effort "is this name free?" for domains we register by hand. Queries each registry's own RDAP server
 * directly (no rdap.org redirector), resolving base URLs from IANA's bootstrap file (cached 24h) with a
 * hard-coded fallback map for our 5 stall endings.
 *   200 = taken, 404 = available, anything else or timeout (~4s; 8s + 1 retry for .shop) = unconfirmed.
 * For .shop only, when RDAP fails (GMO rate-limits aggressively with 429), we fall back to a Cloudflare
 * DNS-over-HTTPS NS query: if NS records exist, the name is "taken"; anything else stays "unconfirmed"
 * (DNS alone never returns "available").
 * Never a promise: the screen says "we confirm after you pay, and refund in full if we cannot register it".
 */
export type Availability = "available" | "taken" | "unconfirmed";
export type AvailabilityProbe = (domain: string) => Promise<Availability>;

const IANA_BOOTSTRAP_URL = "https://data.iana.org/rdap/dns.json";
const CLOUDFLARE_DOH_URL = "https://cloudflare-dns.com/dns-query";
const BOOTSTRAP_TTL_MS = 24 * 60 * 60_000;
const REGISTRY_TIMEOUT_MS = 4000;
const SHOP_REGISTRY_TIMEOUT_MS = 8000;
const SHOP_RETRY_DELAY_MS = 200;
const DOH_TIMEOUT_MS = 4000;
const BOOTSTRAP_TIMEOUT_MS = 3000;

/** Verified from https://data.iana.org/rdap/dns.json on 21 Dec 2026. */
export const FALLBACK_RDAP_SERVERS: Record<string, string> = {
  com: "https://rdap.verisign.com/com/v1/",
  "co.uk": "https://rdap.nominet.uk/uk/",
  uk: "https://rdap.nominet.uk/uk/",
  shop: "https://rdap.gmoregistry.net/rdap/",
  store: "https://rdap.radix.host/rdap/",
};

interface BootstrapCache {
  map: Record<string, string>;
  fetchedAt: number;
}

let cachedBootstrap: BootstrapCache | null = null;

function normalizeBase(url: string): string {
  return url.endsWith("/") ? url : `${url}/`;
}

export function parseIanaBootstrap(json: unknown): Record<string, string> {
  const map: Record<string, string> = {};
  const services = (json as { services?: unknown })?.services;
  if (!Array.isArray(services)) return map;
  for (const entry of services) {
    if (!Array.isArray(entry) || entry.length < 2) continue;
    const [tlds, urls] = entry;
    if (!Array.isArray(tlds) || !Array.isArray(urls)) continue;
    const httpsUrl = urls.find((u): u is string => typeof u === "string" && u.startsWith("https://"));
    if (!httpsUrl) continue;
    const base = normalizeBase(httpsUrl);
    for (const tld of tlds) {
      if (typeof tld === "string" && tld.trim()) {
        map[tld.trim().toLowerCase()] = base;
      }
    }
  }
  return map;
}

export function resolveRdapBase(domain: string, servers: Record<string, string>): string | null {
  const parts = domain.toLowerCase().trim().split(".").filter(Boolean);
  if (parts.length < 2) return null;
  // Longest suffix first (e.g., co.uk before uk).
  for (let i = 1; i < parts.length; i++) {
    const suffix = parts.slice(i).join(".");
    if (servers[suffix]) return normalizeBase(servers[suffix]);
    if (FALLBACK_RDAP_SERVERS[suffix]) return normalizeBase(FALLBACK_RDAP_SERVERS[suffix]);
  }
  return null;
}

export async function getRdapServers(
  fetchImpl: typeof fetch = fetch,
  now = Date.now(),
  cacheRef?: { current: BootstrapCache | null }
): Promise<Record<string, string>> {
  const current = cacheRef ? cacheRef.current : cachedBootstrap;
  if (current && now - current.fetchedAt < BOOTSTRAP_TTL_MS) {
    return current.map;
  }
  try {
    const res = await fetchImpl(IANA_BOOTSTRAP_URL, {
      method: "GET",
      signal: AbortSignal.timeout(BOOTSTRAP_TIMEOUT_MS),
      headers: { Accept: "application/json" },
    });
    if (res.ok) {
      const parsed = parseIanaBootstrap(await res.json());
      if (Object.keys(parsed).length > 0) {
        const merged = { ...FALLBACK_RDAP_SERVERS, ...parsed };
        const next: BootstrapCache = { map: merged, fetchedAt: now };
        if (cacheRef) cacheRef.current = next;
        else cachedBootstrap = next;
        return merged;
      }
    }
  } catch {
    // Fall back to the hard-coded map for our supported endings.
  }
  return current?.map ?? FALLBACK_RDAP_SERVERS;
}

async function queryRdapOnce(
  fetchImpl: typeof fetch,
  url: string,
  timeoutMs: number
): Promise<Availability> {
  try {
    const res = await fetchImpl(url, {
      method: "GET",
      redirect: "follow",
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        Accept: "application/rdap+json, application/json",
        "User-Agent": "PixeoCommerce-DomainCheck/1.0 (+https://www.pixeocommerce.com)",
      },
    });
    if (res.status === 200) return "taken";
    if (res.status === 404) return "available";
    return "unconfirmed";
  } catch {
    return "unconfirmed";
  }
}

/**
 * DNS-over-HTTPS NS fallback for .shop only.
 * Returns "taken" when Status === 0 and at least one NS record (type 2) is returned.
 * Never returns "available" from DNS alone.
 */
async function probeShopViaDoh(fetchImpl: typeof fetch, domain: string): Promise<Availability> {
  try {
    const url = `${CLOUDFLARE_DOH_URL}?name=${encodeURIComponent(domain)}&type=NS`;
    const res = await fetchImpl(url, {
      method: "GET",
      signal: AbortSignal.timeout(DOH_TIMEOUT_MS),
      headers: { Accept: "application/dns-json" },
    });
    if (!res.ok) return "unconfirmed";
    const json = (await res.json()) as {
      Status?: unknown;
      Answer?: Array<{ type?: unknown }>;
    };
    if (json.Status === 0 && Array.isArray(json.Answer) && json.Answer.some((a) => a?.type === 2)) {
      return "taken";
    }
    return "unconfirmed";
  } catch {
    return "unconfirmed";
  }
}

export function createRdapProbe(opts?: {
  fetchImpl?: typeof fetch;
  now?: () => number;
  timeoutMs?: number;
  shopTimeoutMs?: number;
  shopRetryDelayMs?: number;
  cacheRef?: { current: BootstrapCache | null };
}): AvailabilityProbe {
  const fetchImpl = opts?.fetchImpl ?? fetch;
  const now = opts?.now ?? Date.now;
  const timeoutMs = opts?.timeoutMs ?? REGISTRY_TIMEOUT_MS;
  const shopTimeoutMs = opts?.shopTimeoutMs ?? SHOP_REGISTRY_TIMEOUT_MS;
  const shopRetryDelayMs = opts?.shopRetryDelayMs ?? SHOP_RETRY_DELAY_MS;
  return async (domain: string): Promise<Availability> => {
    const clean = domain.trim().toLowerCase();
    const isShop = clean.endsWith(".shop");
    const servers = await getRdapServers(fetchImpl, now(), opts?.cacheRef);
    const base = resolveRdapBase(clean, servers);
    if (!base) return "unconfirmed";
    const url = `${base}domain/${encodeURIComponent(clean)}`;
    const perAttemptTimeout = isShop ? shopTimeoutMs : timeoutMs;
    let result = await queryRdapOnce(fetchImpl, url, perAttemptTimeout);
    if (isShop && result === "unconfirmed") {
      if (shopRetryDelayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, shopRetryDelayMs));
      }
      result = await queryRdapOnce(fetchImpl, url, perAttemptTimeout);
    }
    if (isShop && result === "unconfirmed") {
      return probeShopViaDoh(fetchImpl, clean);
    }
    return result;
  };
}

export const rdapProbe: AvailabilityProbe = createRdapProbe();
