/**
 * PixeoCommerce Stalls — Pro Discount Codes & Stall-Wide Timed Sales
 *
 * Pure validation, maths, Stripe line-item penny allocation, and DB/RPC helpers.
 * All enforcement happens on the server; client values are display only.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { poundsToPence } from "./pricing";
import { stallHasFeature } from "./plans";

export const DISCOUNT_CODES_REQUIRES_PRO_ERROR =
  "Discount codes are included with Stall Pro.";
export const STALL_SALES_REQUIRES_PRO_ERROR =
  "Stall-wide sales are included with Stall Pro.";
export const ANNOUNCEMENT_BAR_REQUIRES_PRO_ERROR =
  "The announcement bar is included with Stall Pro.";
export const DISCOUNT_OFFER_STACK_ERROR =
  "Discount codes can't be used with an accepted offer.";

export type StallDiscountType = "percentage" | "fixed";

export interface StallDiscountRow {
  id: string;
  store_id: string;
  code: string;
  description: string | null;
  type: StallDiscountType;
  value: number;
  min_order_amount: number | null;
  max_uses: number | null;
  uses_count: number;
  starts_at: string | null;
  expires_at: string | null;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface StallSaleRow {
  id: string;
  store_id: string;
  name: string;
  percent_off: number;
  scope: "all" | "items" | "categories";
  product_ids: string[] | null;
  category_ids: string[] | null;
  starts_at: string;
  ends_at: string | null;
  is_active: boolean;
}

export type StallDiscountValidationReason =
  | "PRO_REQUIRED"
  | "EMPTY_CODE"
  | "INVALID_CODE"
  | "INACTIVE"
  | "NOT_YET_ACTIVE"
  | "EXPIRED"
  | "LIMIT_REACHED"
  | "MIN_SPEND_NOT_MET";

export type StallDiscountValidationResult =
  | {
      valid: true;
      discount: StallDiscountRow;
      discountMinor: number;
    }
  | {
      valid: false;
      reason: StallDiscountValidationReason;
      error: string;
    };

/**
 * Public (buyer-facing) view of a failed code check. Every "this code can't be used" reason
 * collapses to one message so a visitor can't probe which codes exist, are switched off or
 * have expired. Only the minimum-spend hint stays specific because the buyer can act on it.
 */
export const STALL_DISCOUNT_GENERIC_ERROR = "This discount code can't be used on this order.";

export function publicStallDiscountFailure(
  result: Extract<StallDiscountValidationResult, { valid: false }>
): { reason: "INVALID_CODE" | "MIN_SPEND_NOT_MET"; error: string } {
  if (result.reason === "MIN_SPEND_NOT_MET") {
    return { reason: "MIN_SPEND_NOT_MET", error: result.error };
  }
  return { reason: "INVALID_CODE", error: STALL_DISCOUNT_GENERIC_ERROR };
}

/** Smallest card payment Stripe Checkout accepts per stall currency (minor units). */
const STRIPE_MIN_CHARGE_MINOR: Record<string, number> = { GBP: 30, USD: 50, EUR: 50 };

export function stripeMinimumChargeMinor(currency: string): number {
  return STRIPE_MIN_CHARGE_MINOR[currency.toUpperCase()] ?? 50;
}

export const STALL_DISCOUNT_BELOW_MINIMUM_ERROR =
  "This code brings the total below the smallest card payment we can take. Add another item to use it.";

const CODE_RE = /^[A-Z0-9_-]{2,40}$/;

export function normalizeStallDiscountCode(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.trim().toUpperCase();
}

export interface ParsedStallDiscountInput {
  code: string;
  description: string | null;
  type: StallDiscountType;
  value: number;
  min_order_amount: number | null;
  max_uses: number | null;
  starts_at: string | null;
  expires_at: string | null;
  is_active: boolean;
}

export function parseStallDiscountInput(
  raw: Record<string, unknown> | null | undefined,
  opts: { partial?: boolean } = {}
): { ok: true; data: Partial<ParsedStallDiscountInput> } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") {
    return { ok: false, error: "Enter discount code details." };
  }
  const out: Partial<ParsedStallDiscountInput> = {};

  if (!opts.partial || raw.code !== undefined) {
    const code = normalizeStallDiscountCode(raw.code);
    if (!CODE_RE.test(code)) {
      return {
        ok: false,
        error: "Use 2 to 40 letters, numbers, dashes or underscores for the code.",
      };
    }
    out.code = code;
  }

  if (raw.description !== undefined) {
    const desc = typeof raw.description === "string" ? raw.description.trim().slice(0, 160) : "";
    out.description = desc || null;
  }

  if (!opts.partial || raw.type !== undefined) {
    if (raw.type !== "percentage" && raw.type !== "fixed") {
      return { ok: false, error: "Choose a percentage or fixed amount discount." };
    }
    out.type = raw.type;
  }

  if (!opts.partial || raw.value !== undefined) {
    const val = Number(raw.value);
    if (!Number.isFinite(val) || val <= 0) {
      return { ok: false, error: "Enter a discount amount greater than zero." };
    }
    const effectiveType = out.type ?? (raw.type === "fixed" ? "fixed" : "percentage");
    if (effectiveType === "percentage" && val > 100) {
      return { ok: false, error: "Percentage discounts can't be more than 100%." };
    }
    if (effectiveType === "fixed" && val > 100000) {
      return { ok: false, error: "Fixed discount amount is too high." };
    }
    out.value = Math.round(val * 100) / 100;
  }

  if (raw.min_order_amount !== undefined) {
    if (raw.min_order_amount === null || raw.min_order_amount === "") {
      out.min_order_amount = null;
    } else {
      const min = Number(raw.min_order_amount);
      if (!Number.isFinite(min) || min < 0) {
        return { ok: false, error: "Minimum spend must be zero or more." };
      }
      out.min_order_amount = Math.round(min * 100) / 100;
    }
  }

  if (raw.max_uses !== undefined) {
    if (raw.max_uses === null || raw.max_uses === "") {
      out.max_uses = null;
    } else {
      const max = Number(raw.max_uses);
      if (!Number.isInteger(max) || max < 1 || max > 1_000_000) {
        return { ok: false, error: "Usage limit must be a whole number of at least 1." };
      }
      out.max_uses = max;
    }
  }

  if (raw.starts_at !== undefined) {
    if (raw.starts_at === null || raw.starts_at === "") {
      out.starts_at = null;
    } else {
      const d = new Date(String(raw.starts_at));
      if (Number.isNaN(d.getTime())) {
        return { ok: false, error: "Start date is not valid." };
      }
      out.starts_at = d.toISOString();
    }
  }

  if (raw.expires_at !== undefined) {
    if (raw.expires_at === null || raw.expires_at === "") {
      out.expires_at = null;
    } else {
      const d = new Date(String(raw.expires_at));
      if (Number.isNaN(d.getTime())) {
        return { ok: false, error: "Expiry date is not valid." };
      }
      out.expires_at = d.toISOString();
    }
  }

  if (out.starts_at && out.expires_at && new Date(out.expires_at) <= new Date(out.starts_at)) {
    return { ok: false, error: "Expiry date must be after the start date." };
  }

  if (raw.is_active !== undefined) {
    out.is_active = Boolean(raw.is_active);
  } else if (!opts.partial) {
    out.is_active = true;
  }

  return { ok: true, data: out };
}

/** Compute discount in minor units (pence/cents), clamped to [0, itemSubtotalMinor]. */
export function computeStallDiscountMinor(
  discount: Pick<StallDiscountRow, "type" | "value">,
  itemSubtotalMinor: number
): number {
  const safeSubtotal = Number.isFinite(itemSubtotalMinor)
    ? Math.max(0, Math.round(itemSubtotalMinor))
    : 0;
  if (safeSubtotal <= 0) return 0;

  const rawValue = Number(discount.value);
  if (!Number.isFinite(rawValue) || rawValue <= 0) return 0;

  const computed =
    discount.type === "percentage"
      ? Math.round((safeSubtotal * Math.min(100, rawValue)) / 100)
      : poundsToPence(rawValue);

  return Math.min(Math.max(0, computed), safeSubtotal);
}

/**
 * Pure server-side evaluation of a stall discount code against plan, dates, usage limit,
 * active reservations, and minimum spend.
 */
export function evaluateStallDiscount(input: {
  planName: string | null | undefined;
  discount: StallDiscountRow | null;
  itemSubtotalMinor: number;
  activeReservedCount?: number;
  now?: Date;
}): StallDiscountValidationResult {
  if (!stallHasFeature(input.planName, "discountCodes")) {
    return {
      valid: false,
      reason: "PRO_REQUIRED",
      error: "This stall is not accepting discount codes right now.",
    };
  }
  const d = input.discount;
  if (!d) {
    return { valid: false, reason: "INVALID_CODE", error: "That discount code was not found." };
  }
  if (!d.is_active) {
    return { valid: false, reason: "INACTIVE", error: "This discount code is switched off." };
  }

  const now = input.now ?? new Date();
  if (d.starts_at && new Date(d.starts_at).getTime() > now.getTime()) {
    return {
      valid: false,
      reason: "NOT_YET_ACTIVE",
      error: "This discount code is not active yet.",
    };
  }
  if (d.expires_at && new Date(d.expires_at).getTime() <= now.getTime()) {
    return { valid: false, reason: "EXPIRED", error: "This discount code has expired." };
  }

  const reserved = Math.max(0, Math.floor(input.activeReservedCount ?? 0));
  const used = Math.max(0, Math.floor(Number(d.uses_count ?? 0)));
  if (d.max_uses !== null && d.max_uses !== undefined && used + reserved >= d.max_uses) {
    return {
      valid: false,
      reason: "LIMIT_REACHED",
      error: "This discount code has reached its usage limit.",
    };
  }

  const minMinor =
    d.min_order_amount !== null && d.min_order_amount !== undefined && Number(d.min_order_amount) > 0
      ? poundsToPence(Number(d.min_order_amount))
      : 0;
  if (minMinor > 0 && input.itemSubtotalMinor < minMinor) {
    return {
      valid: false,
      reason: "MIN_SPEND_NOT_MET",
      error: `Spend at least ${(minMinor / 100).toFixed(2)} on items to use this code.`,
    };
  }

  const discountMinor = computeStallDiscountMinor(d, input.itemSubtotalMinor);
  return { valid: true, discount: d, discountMinor };
}

/**
 * Resolve the effective unit price of a stall item when a Pro stall-wide timed sale is active.
 * Rule (locked 21 Dec): if an item already has a compare_at_price (was/now), the lower final
 * price wins — they never stack.
 */
export function resolveStallSaleUnitMinor(input: {
  planName: string | null | undefined;
  productId: string;
  categoryId?: string | null;
  priceMinor: number;
  compareAtMinor?: number | null;
  sales: readonly StallSaleRow[];
  now?: Date;
}): { unitMinor: number; appliedSaleId: string | null; percentOff: number | null } {
  const basePrice = Math.max(0, Math.round(input.priceMinor));
  if (!stallHasFeature(input.planName, "stallSales") || input.sales.length === 0) {
    return { unitMinor: basePrice, appliedSaleId: null, percentOff: null };
  }

  const nowMs = (input.now ?? new Date()).getTime();
  const originalMinor =
    typeof input.compareAtMinor === "number" && input.compareAtMinor > basePrice
      ? Math.round(input.compareAtMinor)
      : basePrice;

  let bestUnit = basePrice;
  let appliedSaleId: string | null = null;
  let appliedPercent: number | null = null;

  for (const sale of input.sales) {
    if (!sale.is_active) continue;
    if (new Date(sale.starts_at).getTime() > nowMs) continue;
    if (sale.ends_at && new Date(sale.ends_at).getTime() <= nowMs) continue;

    const matchesScope =
      sale.scope === "all" ||
      (sale.scope === "items" &&
        Array.isArray(sale.product_ids) &&
        sale.product_ids.includes(input.productId)) ||
      (sale.scope === "categories" &&
        Boolean(input.categoryId) &&
        Array.isArray(sale.category_ids) &&
        sale.category_ids.includes(input.categoryId!));
    if (!matchesScope) continue;

    const pct = Math.min(90, Math.max(0, Number(sale.percent_off)));
    if (pct <= 0) continue;

    const candidate = Math.max(1, Math.round((originalMinor * (100 - pct)) / 100));
    if (candidate < bestUnit) {
      bestUnit = candidate;
      appliedSaleId = sale.id;
      appliedPercent = pct;
    }
  }

  return { unitMinor: bestUnit, appliedSaleId, percentOff: appliedPercent };
}

export interface DiscountedStripeItemLine {
  productId: string;
  name: string;
  quantity: number;
  /** Total amount in minor units for this line after discount (exact penny sum). */
  lineTotalMinor: number;
  /** Unit amount for Stripe line_items (when quantity > 1 and indivisible, stripeQuantity becomes 1). */
  stripeQuantity: number;
  stripeUnitMinor: number;
  stripeName: string;
  digital: boolean;
  meta: string;
}

/**
 * Proportionally allocates `discountMinor` across item lines using largest-remainder rounding
 * so the sum of Stripe item line totals equals `itemSubtotalMinor - discountMinor` to the exact penny.
 */
export function allocateDiscountToStripeLines(
  lines: ReadonlyArray<{
    productId: string;
    name: string;
    quantity: number;
    unitMinor: number;
    digital: boolean;
    meta: string;
  }>,
  discountMinor: number
): DiscountedStripeItemLine[] {
  const lineTotals = lines.map((l) => Math.max(0, l.unitMinor) * Math.max(1, l.quantity));
  const subtotal = lineTotals.reduce((a, b) => a + b, 0);
  const targetDiscount = Math.min(Math.max(0, Math.round(discountMinor)), subtotal);

  const discounts = new Array<number>(lines.length).fill(0);
  if (targetDiscount > 0 && subtotal > 0) {
    const exact = lineTotals.map((t) => (t * targetDiscount) / subtotal);
    const floors = exact.map((e) => Math.floor(e));
    let remainder = targetDiscount - floors.reduce((a, b) => a + b, 0);
    const order = exact
      .map((e, i) => ({ i, frac: e - floors[i], total: lineTotals[i] }))
      .sort((a, b) => b.frac - a.frac || b.total - a.total);
    for (let k = 0; k < order.length && remainder > 0; k++) {
      const idx = order[k].i;
      if (floors[idx] < lineTotals[idx]) {
        floors[idx] += 1;
        remainder -= 1;
      }
    }
    for (let i = 0; i < lines.length; i++) discounts[i] = floors[i];
  }

  return lines.map((l, i) => {
    const lineTotalMinor = Math.max(0, lineTotals[i] - discounts[i]);
    const qty = Math.max(1, l.quantity);
    if (qty > 1 && lineTotalMinor % qty !== 0) {
      return {
        productId: l.productId,
        name: l.name,
        quantity: qty,
        lineTotalMinor,
        stripeQuantity: 1,
        stripeUnitMinor: lineTotalMinor,
        stripeName: `${l.name} (x${qty})`,
        digital: l.digital,
        meta: l.meta,
      };
    }
    return {
      productId: l.productId,
      name: l.name,
      quantity: qty,
      lineTotalMinor,
      stripeQuantity: qty,
      stripeUnitMinor: Math.round(lineTotalMinor / qty),
      stripeName: l.name,
      digital: l.digital,
      meta: l.meta,
    };
  });
}

// ---------------------------------------------------------------------------
// Server-side DB & RPC helpers (service_role client)
// ---------------------------------------------------------------------------

export async function lookupStallDiscount(
  admin: SupabaseClient,
  storeId: string,
  rawCode: string
): Promise<{ discount: StallDiscountRow | null; activeReservedCount: number }> {
  const code = normalizeStallDiscountCode(rawCode);
  if (!code) return { discount: null, activeReservedCount: 0 };

  const { data: discount } = await admin
    .from("stall_discounts")
    .select(
      "id, store_id, code, description, type, value, min_order_amount, max_uses, uses_count, starts_at, expires_at, is_active"
    )
    .eq("store_id", storeId)
    .eq("code", code)
    .maybeSingle();

  if (!discount) return { discount: null, activeReservedCount: 0 };

  let activeReservedCount = 0;
  if (discount.max_uses !== null && discount.max_uses !== undefined) {
    const { count } = await admin
      .from("stall_discount_redemptions")
      .select("id", { count: "exact", head: true })
      .eq("discount_id", discount.id)
      .eq("status", "reserved")
      .gt("expires_at", new Date().toISOString());
    activeReservedCount = count ?? 0;
  }

  return { discount: discount as StallDiscountRow, activeReservedCount };
}

export async function reserveStallDiscountSlot(
  admin: SupabaseClient,
  input: {
    discountId: string;
    storeId: string;
    orderId: string;
    code: string;
    discountMinor: number;
    expiresAt: string;
  }
): Promise<boolean> {
  const { data, error } = await admin.rpc("reserve_stall_discount_slot", {
    p_discount_id: input.discountId,
    p_store_id: input.storeId,
    p_order_id: input.orderId,
    p_code: input.code,
    p_discount_minor: input.discountMinor,
    p_expires_at: input.expiresAt,
  });
  if (error) {
    console.error("[stall-discounts] reserve_stall_discount_slot failed:", error.message);
    return false;
  }
  return data === true;
}

export async function redeemStallDiscountSlot(
  admin: SupabaseClient,
  orderId: string
): Promise<boolean> {
  const { data, error } = await admin.rpc("redeem_stall_discount_slot", {
    p_order_id: orderId,
  });
  if (error) {
    console.error("[stall-discounts] redeem_stall_discount_slot failed:", error.message);
    return false;
  }
  return data === true;
}

export async function releaseStallDiscountSlot(
  admin: SupabaseClient,
  orderId: string
): Promise<boolean> {
  const { data, error } = await admin.rpc("release_stall_discount_slot", {
    p_order_id: orderId,
  });
  if (error) {
    console.error("[stall-discounts] release_stall_discount_slot failed:", error.message);
    return false;
  }
  return data === true;
}
