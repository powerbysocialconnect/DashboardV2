/**
 * Free-shipping discounts, merchant-controlled like Shopify's:
 *  - only discounts the owner ticks "Free shipping" on give it;
 *  - optional country list (empty = all countries);
 *  - optional "Exclude shipping rates over <amount>" so express / international rates stay paid.
 * Local delivery and pickup are not shipping rates for this purpose (pickup is already free).
 */
export interface FreeShippingRule {
  /** ISO-2 codes; null = every country. */
  countries: string[] | null;
  /** Rates above this amount are not made free; null = no cap. */
  maxRate: number | null;
}

/** Columns to select on discounts alongside free_shipping. */
export const FREE_SHIPPING_COLUMNS = "free_shipping, free_shipping_countries, free_shipping_max_rate";

export function toFreeShippingRule(
  row: { free_shipping?: boolean | null; free_shipping_countries?: string[] | null; free_shipping_max_rate?: number | string | null } | null | undefined
): FreeShippingRule | null {
  if (!row?.free_shipping) return null;
  const countries = (row.free_shipping_countries || [])
    .map((c) => String(c).trim().toUpperCase())
    .filter((c) => /^[A-Z]{2}$/.test(c));
  const cap = row.free_shipping_max_rate === null || row.free_shipping_max_rate === undefined || row.free_shipping_max_rate === ""
    ? null
    : Number(row.free_shipping_max_rate);
  return {
    countries: countries.length ? Array.from(new Set(countries)) : null,
    maxRate: cap !== null && Number.isFinite(cap) && cap >= 0 ? cap : null,
  };
}

/** Accepts the old boolean for callers/tests that predate the rule. */
export function normalizeFreeShipping(value: FreeShippingRule | boolean | null | undefined): FreeShippingRule | null {
  if (value === true) return { countries: null, maxRate: null };
  if (!value) return null;
  return value;
}

export function freeShippingApplies(
  rule: FreeShippingRule | null,
  country: string,
  rate: { kind: string; amount: number }
): boolean {
  if (!rule) return false;
  if (rate.kind === "local_delivery" || rate.kind === "pickup") return false;
  if (rule.countries && !rule.countries.includes((country || "").toUpperCase())) return false;
  if (rule.maxRate !== null && rate.amount > rule.maxRate) return false;
  return true;
}
