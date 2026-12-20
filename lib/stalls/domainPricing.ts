/**
 * What a stall owner pays for a domain. We register domains by hand, so the price must cover what any registrar
 * charges us, including the renewal (some endings are cheap the first year and dear after). The owner pays the same
 * every year. Billed in GBP.
 *
 * Source: C:\Users\mulag\OpenBot\Shared\stalls-domain-prices-2026-12-20.md (public list prices, checked 20 Dec 2026,
 * 1 USD = GBP 0.7815). Cost basis = the HIGHEST renewal across Cloudflare, Namecheap and Porkbun for each ending, so
 * the price is safe whichever of them we buy at. On top: 20% UK VAT assumed, Stripe fees (2.9% + 30p, worst case)
 * and a 15% margin. The result is rounded up to a whole pound and never below GBP 15.
 *
 * Only the endings below are sold. Any other ending: the owner connects a domain they already own. Refresh the
 * numbers (and the test that checks no ending sells below cost) when registrar prices move.
 */
export const STALL_DOMAIN_COST_USD: Record<string, number> = {
  com: 19.98, // Namecheap renewal (Cloudflare 11.17, Porkbun 11.81)
  "co.uk": 9.98, // Namecheap renewal (Cloudflare 5.30, Porkbun 5.66)
  uk: 9.98, // Namecheap renewal (Cloudflare 5.30, Porkbun 5.66)
  shop: 48.98, // Namecheap renewal (Cloudflare 30.20, Porkbun 31.41)
  store: 44.48, // Namecheap renewal (Cloudflare 42.20, Porkbun 43.77)
};

/** Shown when the owner just types a name. */
export const STALL_DOMAIN_DEFAULT_TLDS = ["com", "co.uk", "uk", "shop", "store"] as const;

export const STALL_DOMAIN_MIN_MINOR = 1500;
/** Anything dearer than this a year is a premium name, which is not sold here. */
export const STALL_DOMAIN_PREMIUM_USD = 80;

const USD_GBP = 0.7815;
const VAT = 1.2;
const MARGIN = 1.15;
const STRIPE_PCT = 0.029;
const STRIPE_FIXED_GBP = 0.3;

function usdToGbp(): number {
  const n = Number(process.env.STALL_DOMAIN_USD_GBP);
  return Number.isFinite(n) && n > 0.3 && n < 2 ? n : USD_GBP;
}

/** What it costs us in pence to register for a year at the dearest registrar: cost + VAT + Stripe fees (no margin). */
export function stallDomainCostMinor(costUsd: number): number {
  const net = costUsd * usdToGbp() * VAT;
  return Math.ceil(((net + STRIPE_FIXED_GBP) / (1 - STRIPE_PCT)) * 100);
}

export function isStallDomainTld(tld: string): boolean {
  return Object.prototype.hasOwnProperty.call(STALL_DOMAIN_COST_USD, tld);
}

/** Yearly price in pence, or null for a premium name. Uses the dearer of first year and renewal. */
export function stallDomainPriceMinor(purchaseUsd: number | null, renewalUsd: number): number | null {
  const cost = Math.max(purchaseUsd ?? 0, renewalUsd);
  if (!Number.isFinite(cost) || cost <= 0 || cost > STALL_DOMAIN_PREMIUM_USD) return null;
  const withMargin = costUsd2(cost);
  return Math.max(STALL_DOMAIN_MIN_MINOR, Math.ceil(withMargin / 100) * 100);
}

function costUsd2(cost: number): number {
  const net = cost * usdToGbp() * VAT * MARGIN;
  return ((net + STRIPE_FIXED_GBP) / (1 - STRIPE_PCT)) * 100;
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
