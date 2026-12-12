/**
 * Current prices for a bag, built from the same server lines the order uses
 * (buildCheckoutLines + getEffectivePrice). The browser only ever receives these
 * numbers; it never sends a price that the server trusts.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { buildCheckoutLines, type CheckoutItemInput, type CheckoutLine } from "./checkoutLines";
import { lookupAndValidateDiscount } from "../discounts/validateDiscount";
import { discountAmount } from "../discounts/discountAmount";

/** Why one line of the bag cannot be bought right now. */
export type LineProblemCode = "UNAVAILABLE" | "OUT_OF_STOCK" | "OTHER";

export interface CartPriceLine {
  productId: string;
  variantId: string | null;
  /** Unit price in major units, add-ons included. Null when the line has a problem. */
  unitAmount: number | null;
  problem?: { code: LineProblemCode; available?: number | null };
}

export interface CartPriceDiscount {
  code: string;
  /** False when the code no longer applies (unknown, expired, minimum spend not met). */
  valid: boolean;
  /** Amount taken off the item subtotal; 0 when not valid. */
  amount: number;
  minOrderAmount: number | null;
  message: string | null;
  /** The code's current rate, so the page never keeps an old one. */
  type: string | null;
  value: number | null;
}

export interface CartPriceSnapshot {
  lines: CartPriceLine[];
  subtotal: number;
  discount: CartPriceDiscount | null;
}

export function toCartPriceLines(lines: CheckoutLine[]): CartPriceLine[] {
  return lines.map((l) => ({ productId: l.productId, variantId: l.variantId, unitAmount: l.unitAmount }));
}

function classify(code: string, message: string): NonNullable<CartPriceLine["problem"]> {
  if (code === "PRODUCT_NOT_FOUND" || code === "VARIANT_NOT_FOUND" || code === "PRODUCT_UNAVAILABLE") {
    return { code: "UNAVAILABLE" };
  }
  if (code === "OUT_OF_STOCK") {
    const m = /Available:\s*(\d+)/.exec(message);
    return { code: "OUT_OF_STOCK", available: m ? Number(m[1]) : null };
  }
  return { code: "OTHER" };
}

/**
 * Prices every line. When the whole bag prices, that is the answer. When it does not, each
 * line is tried on its own so one problem line (deleted product, removed option, not enough
 * stock) is named and the others still get their prices.
 */
export function priceBag(
  items: CheckoutItemInput[],
  productsById: Map<string, any>,
  now: Date
): { lines: CartPriceLine[]; subtotal: number; problems: number } {
  const whole = buildCheckoutLines(items, productsById, now, { modifiers: "lenient" });
  if (whole.ok) return { lines: toCartPriceLines(whole.lines), subtotal: whole.subtotal, problems: 0 };

  // Line by line, counting what earlier lines already took: the line that does not fit is the one flagged,
  // even when the same item sits on two lines.
  const lines: CartPriceLine[] = [];
  const accepted: CheckoutItemInput[] = [];
  let cents = 0;
  let problems = 0;
  items.forEach((item) => {
    const tried = buildCheckoutLines([...accepted, item], productsById, now, { modifiers: "lenient" });
    if (tried.ok) {
      const l = toCartPriceLines(tried.lines)[tried.lines.length - 1];
      accepted.push(item);
      lines.push(l);
      cents += Math.round((l.unitAmount ?? 0) * 100) * item.quantity;
      return;
    }
    problems += 1;
    const p = classify(tried.code, tried.message);
    if (p.code === "OUT_OF_STOCK" && typeof p.available === "number") {
      const taken = accepted
        .filter((x) => x.productId === item.productId && (x.variantId ?? null) === (item.variantId ?? null))
        .reduce((n, x) => n + x.quantity, 0);
      p.available = Math.max(0, p.available - taken);
    }
    lines.push({ productId: item.productId, variantId: item.variantId ?? null, unitAmount: null, problem: p });
  });
  return { lines, subtotal: cents / 100, problems };
}

/** Same checks the order makes: active, dates, usage, minimum spend, then the amount off. */
export async function evaluateCartDiscount(
  admin: Pick<SupabaseClient, "from">,
  storeId: string,
  code: string,
  subtotal: number
): Promise<CartPriceDiscount> {
  const result = await lookupAndValidateDiscount(admin, storeId, code);
  if (!result.valid) {
    return { code, valid: false, amount: 0, minOrderAmount: null, message: result.message, type: null, value: null };
  }
  const min = result.discount.min_order_amount ? Number(result.discount.min_order_amount) : null;
  const type = result.discount.type;
  const { data: row } = await admin
    .from("discounts")
    .select("percentage, amount")
    .eq("id", result.discount.id)
    .single();
  // The effective rate, the same fallback discountAmount uses: an old code with a null value
  // still carries its rate in the percentage / amount column.
  const value =
    Number(result.discount.value ?? (type === "fixed" ? (row as any)?.amount : (row as any)?.percentage) ?? 0) || 0;
  if (min && subtotal < min) {
    return { code, valid: false, amount: 0, minOrderAmount: min, message: "Minimum spend not met", type, value };
  }
  const amount = discountAmount(
    { type, value: result.discount.value, percentage: (row as any)?.percentage, amount: (row as any)?.amount },
    subtotal
  );
  return { code, valid: true, amount, minOrderAmount: min, message: null, type, value };
}

/** True when the total the shopper saw is not the total the server has now (to the penny). */
export function subtotalChanged(expected: number, actual: number): boolean {
  return Math.round(expected * 100) !== Math.round(actual * 100);
}
