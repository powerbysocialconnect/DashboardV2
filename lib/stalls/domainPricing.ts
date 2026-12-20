/**
 * What a stall owner pays for a domain. We register domains by hand, so the price has to cover what the registrar
 * charges us, including the renewal (some endings are cheap the first year and dear after). The owner pays the same
 * every year, never less than GBP 15. Billed in GBP.
 *
 * The costs below are estimates of the yearly renewal cost in USD at our registrar, checked 20 Dec 2026. They only
 * set the price shown: +30% and GBP 0.50 on top, rounded up to a whole pound, with the GBP 15 floor. Update them
 * before launch if the registrar's prices have moved. An ending that is not in this list is not sold here: the
 * owner connects a domain they already own.
 */
export const STALL_DOMAIN_COST_USD: Record<string, number> = {
  com: 11.9,
  net: 13.5,
  org: 11,
  info: 25,
  biz: 22,
  co: 25,
  io: 60,
  me: 20,
  app: 16,
  dev: 14,
  xyz: 14.3,
  online: 27,
  site: 30,
  shop: 38.4,
  store: 44,
  uk: 10,
  "co.uk": 10,
  "org.uk": 10,
  "me.uk": 10,
};

/** Shown when the owner just types a name. */
export const STALL_DOMAIN_DEFAULT_TLDS = ["com", "co.uk", "shop", "store", "net", "org"] as const;

export const STALL_DOMAIN_MIN_MINOR = 1500;
/** Anything dearer than this a year is a premium name, which is not sold here. */
export const STALL_DOMAIN_PREMIUM_USD = 80;

function usdToGbp(): number {
  const n = Number(process.env.STALL_DOMAIN_USD_GBP);
  return Number.isFinite(n) && n > 0.3 && n < 2 ? n : 0.8;
}

export function isStallDomainTld(tld: string): boolean {
  return Object.prototype.hasOwnProperty.call(STALL_DOMAIN_COST_USD, tld);
}

/** Yearly price in pence, or null for a premium name. Uses the dearer of first year and renewal. */
export function stallDomainPriceMinor(purchaseUsd: number | null, renewalUsd: number): number | null {
  const cost = Math.max(purchaseUsd ?? 0, renewalUsd);
  if (!Number.isFinite(cost) || cost <= 0 || cost > STALL_DOMAIN_PREMIUM_USD) return null;
  const pounds = Math.ceil(cost * usdToGbp() * 1.3 + 0.5);
  return Math.max(STALL_DOMAIN_MIN_MINOR, pounds * 100);
}

export function stallDomainTablePriceMinor(tld: string): number | null {
  const cost = STALL_DOMAIN_COST_USD[tld];
  return cost === undefined ? null : stallDomainPriceMinor(null, cost);
}

const LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

/** "My Brand", "mybrand", "mybrand.com", "https://www.mybrand.co.uk/" into { label, tld? }. */
export function parseDomainQuery(raw: string): { label: string; tld: string | null } | null {
  let q = (raw || "").trim().toLowerCase().replace(/^[a-z]+:\/\//, "").replace(/^www\./, "").replace(/[/?#].*$/, "");
  q = q.replace(/\s+/g, "");
  if (!q) return null;
  const dot = q.indexOf(".");
  const label = dot === -1 ? q : q.slice(0, dot);
  const tld = dot === -1 ? null : q.slice(dot + 1);
  if (!LABEL.test(label) || label.includes("--")) return null;
  if (tld !== null && !/^[a-z]{2,24}(\.[a-z]{2,24})?$/.test(tld)) return null;
  return { label, tld };
}
