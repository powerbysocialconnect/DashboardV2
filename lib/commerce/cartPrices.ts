/**
 * Current prices for a bag, built from the same server lines the order uses
 * (buildCheckoutLines + getEffectivePrice). The browser only ever receives these
 * numbers; it never sends a price that the server trusts.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CheckoutLine } from "./checkoutLines";
import { lookupAndValidateDiscount } from "../discounts/validateDiscount";
import { discountAmount } from "../discounts/discountAmount";

export interface CartPriceLine {
  productId: string;
  variantId: string | null;
  /** Unit price in major units, add-ons included. */
  unitAmount: number;
}

export interface CartPriceDiscount {
  code: string;
  /** False when the code no longer applies (unknown, expired, minimum spend not met). */
  valid: boolean;
  /** Amount taken off the item subtotal; 0 when not valid. */
  amount: number;
  minOrderAmount: number | null;
  message: string | null;
}

export interface CartPriceSnapshot {
  lines: CartPriceLine[];
  subtotal: number;
  discount: CartPriceDiscount | null;
}

export function toCartPriceLines(lines: CheckoutLine[]): CartPriceLine[] {
  return lines.map((l) => ({ productId: l.productId, variantId: l.variantId, unitAmount: l.unitAmount }));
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
    return { code, valid: false, amount: 0, minOrderAmount: null, message: result.message };
  }
  const min = result.discount.min_order_amount ? Number(result.discount.min_order_amount) : null;
  if (min && subtotal < min) {
    return { code, valid: false, amount: 0, minOrderAmount: min, message: "Minimum spend not met" };
  }
  const { data: row } = await admin
    .from("discounts")
    .select("percentage, amount")
    .eq("id", result.discount.id)
    .single();
  const amount = discountAmount(
    { type: result.discount.type, value: result.discount.value, percentage: (row as any)?.percentage, amount: (row as any)?.amount },
    subtotal
  );
  return { code, valid: true, amount, minOrderAmount: min, message: null };
}

/** True when the total the shopper saw is not the total the server has now (to the penny). */
export function subtotalChanged(expected: number, actual: number): boolean {
  return Math.round(expected * 100) !== Math.round(actual * 100);
}
