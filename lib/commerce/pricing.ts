/**
 * Single source of truth for what a product (or variant) costs right now.
 * Used by the storefront (display) and the checkout route (charging), so the
 * price a shopper sees is the price they pay.
 */

type Numeric = number | string | null | undefined;

export interface PriceInput {
  price: Numeric;
  compare_at_price?: Numeric;
  sale_price?: Numeric;
  sale_starts_at?: string | null;
  sale_ends_at?: string | null;
}

export interface EffectivePrice {
  /** What the shopper pays per unit. */
  price: number;
  /** Struck-through price to show, or null. */
  wasPrice: number | null;
  onSale: boolean;
}

export function toMoney(value: Numeric): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return null;
  return roundMoney(n);
}

/** Half-up to 2 dp without binary float drift (9.995 → 10.00, not 9.99). */
export function roundMoney(n: number): number {
  const s = String(n);
  if (/e/i.test(s)) return Math.round(n * 100) / 100;
  return Number(`${Math.round(Number(`${s}e2`))}e-2`);
}

/** Sale window is [start, end): on at the start instant, off at the end instant. */
export function isSaleActive(
  input: Pick<PriceInput, "sale_price" | "sale_starts_at" | "sale_ends_at">,
  now: Date
): boolean {
  if (toMoney(input.sale_price) === null) return false;
  const t = now.getTime();
  if (input.sale_starts_at) {
    const start = Date.parse(input.sale_starts_at);
    if (Number.isFinite(start) && t < start) return false;
  }
  if (input.sale_ends_at) {
    const end = Date.parse(input.sale_ends_at);
    if (Number.isFinite(end) && t >= end) return false;
  }
  return true;
}

export function getEffectivePrice(input: PriceInput, now: Date): EffectivePrice {
  const base = toMoney(input.price) ?? 0;
  const compareAt = toMoney(input.compare_at_price);
  const sale = toMoney(input.sale_price);
  const listWas = compareAt !== null && compareAt > base ? compareAt : null;

  if (sale !== null && sale < base && isSaleActive(input, now)) {
    return { price: sale, wasPrice: listWas ?? base, onSale: true };
  }
  if (listWas !== null) {
    return { price: base, wasPrice: listWas, onSale: true };
  }
  return { price: base, wasPrice: null, onSale: false };
}

/** Stripe wants integer minor units. */
export function toMinorUnits(amount: number): number {
  return Math.round(roundMoney(amount) * 100);
}
