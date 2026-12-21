import { rdapProbe, type Availability, type AvailabilityProbe } from "./domainAvailability";
import {
  isStallDomainTld,
  parseDomainQuery,
  STALL_DOMAIN_DEFAULT_TLDS,
  stallDomainTablePriceMinor,
} from "./domainPricing";

export const PUBLIC_DOMAIN_ALLOWED_ORIGIN = "https://www.pixeocommerce.com";
export const PUBLIC_DOMAIN_MAX_QUERY_LEN = 80;
export const PUBLIC_DOMAIN_RATE_LIMIT = 20;
export const PUBLIC_DOMAIN_RATE_WINDOW_MS = 10 * 60_000;

export interface PublicDomainCheckItem {
  domain: string;
  tld: string;
  priceMinor: number;
  priceGbp: number;
  currency: "GBP";
  status: Availability;
}

export interface PublicDomainCheckResponse {
  query: string;
  results: PublicDomainCheckItem[];
}

export class PublicDomainCheckError extends Error {
  status: number;
  code: string;
  constructor(message: string, status: number, code: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const ipHits = new Map<string, number[]>();

export function publicDomainRateOk(
  ip: string,
  now = Date.now(),
  store: Map<string, number[]> = ipHits,
  limit = PUBLIC_DOMAIN_RATE_LIMIT,
  windowMs = PUBLIC_DOMAIN_RATE_WINDOW_MS
): boolean {
  const key = ip.trim() || "unknown";
  if (store.size > 200) {
    for (const [k, hits] of store) {
      const alive = hits.filter((t) => now - t < windowMs);
      if (alive.length === 0) store.delete(k);
      else store.set(k, alive);
    }
  }
  const recent = (store.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= limit) {
    store.set(key, recent);
    return false;
  }
  recent.push(now);
  store.set(key, recent);
  return true;
}

export function publicDomainCorsHeaders(origin?: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    Vary: "Origin",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Cache-Control": "no-store",
  };
  if (origin === PUBLIC_DOMAIN_ALLOWED_ORIGIN) {
    headers["Access-Control-Allow-Origin"] = PUBLIC_DOMAIN_ALLOWED_ORIGIN;
  }
  return headers;
}

export function extractClientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = headers.get("x-real-ip")?.trim();
  return realIp || "unknown";
}

export async function runPublicDomainCheck(
  rawQuery: string,
  probe: AvailabilityProbe = rdapProbe
): Promise<PublicDomainCheckResponse> {
  const trimmed = (rawQuery ?? "").trim();
  if (!trimmed || trimmed.length > PUBLIC_DOMAIN_MAX_QUERY_LEN) {
    throw new PublicDomainCheckError("Enter a short domain name like mybrand.", 400, "INVALID_DOMAIN");
  }
  const parsed = parseDomainQuery(trimmed);
  if (!parsed) {
    throw new PublicDomainCheckError("Enter a domain name like mybrand or mybrand.com.", 400, "INVALID_DOMAIN");
  }
  if (parsed.tld && !isStallDomainTld(parsed.tld)) {
    throw new PublicDomainCheckError(
      `We only offer .com, .co.uk, .uk, .shop and .store for stalls.`,
      400,
      "UNSUPPORTED_TLD"
    );
  }
  const tlds: string[] = parsed.tld
    ? [parsed.tld, ...STALL_DOMAIN_DEFAULT_TLDS.filter((t) => t !== parsed.tld)]
    : [...STALL_DOMAIN_DEFAULT_TLDS];

  const results = await Promise.all(
    tlds.map(async (tld): Promise<PublicDomainCheckItem> => {
      const domain = `${parsed.label}.${tld}`;
      const priceMinor = stallDomainTablePriceMinor(tld) ?? 1500;
      const rawStatus = await probe(domain);
      // Unconfirmed must never be reported as available.
      const status: Availability =
        rawStatus === "available" || rawStatus === "taken" ? rawStatus : "unconfirmed";
      return {
        domain,
        tld,
        priceMinor,
        priceGbp: Math.round(priceMinor / 100),
        currency: "GBP",
        status,
      };
    })
  );

  return { query: parsed.label, results };
}
