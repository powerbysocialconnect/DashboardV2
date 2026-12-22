/**
 * PixeoCommerce Stalls — Buyer Protection & Multi-Currency Order Price Maths
 *
 * Founder rules (19 Dec 2026):
 * - Seller fee: 0% on every plan. Seller receives 100% of item price + postage.
 * - Buyer Protection fee: 5% of item subtotal (postage excluded) + 0.50 in the stall currency
 *   (50p GBP / $0.50 USD / €0.50 EUR) per order (per checkout from one stall, never per item).
 * - Total = item subtotal + postage + Buyer Protection.
 * - Wording: "Held-payment and dispute service. Not insurance."
 */

import {
  type StallCurrency,
  buyerProtectionFormulaLabel,
  formatCompactStallMoney,
  formatStallMoney,
  normalizeStallCurrency,
} from "./currencies";
import { isNoHoldStall } from "./noHold";

export type { StallCurrency };
export { buyerProtectionFormulaLabel, formatCompactStallMoney, formatStallMoney };

export const BUYER_PROTECTION_RATE = 0.05;
export const BUYER_PROTECTION_FIXED_PENCE = 50;
export const BUYER_PROTECTION_FIXED_MINOR = 50;
export const BUYER_PROTECTION_FORMULA_LABEL = "5% + 50p per order";
export const BUYER_PROTECTION_LEGAL_NOTE =
  "Held-payment and dispute service. Not insurance.";
export const BUYER_PROTECTION_NO_HOLD_NOTE = "Dispute service. Not insurance.";

/** The same note for one stall. Nothing may say a payment is held where it goes straight to the seller. */
export const buyerProtectionNote = (storeId: string | null | undefined): string =>
  isNoHoldStall(storeId) ? BUYER_PROTECTION_NO_HOLD_NOTE : BUYER_PROTECTION_LEGAL_NOTE;

export interface StallOrderTotals {
  currency: StallCurrency;
  itemSubtotalPence: number;
  discountPence: number;
  discountedSubtotalPence: number;
  postagePence: number;
  buyerProtectionPence: number;
  totalPence: number;
  sellerReceivesPence: number;
}

export function poundsToPence(pounds: number): number {
  if (!Number.isFinite(pounds) || pounds <= 0) return 0;
  return Math.round(pounds * 100);
}

export function penceToPounds(pence: number): number {
  if (!Number.isFinite(pence) || pence <= 0) return 0;
  return pence / 100;
}

export function formatGBP(pence: number): string {
  return formatStallMoney(pence, "GBP");
}

/** Compact price for cards (e.g. £48 for whole pounds, £48.50 otherwise). */
export function formatCompactGBP(pence: number): string {
  return formatCompactStallMoney(pence, "GBP");
}

/**
 * Compute Buyer Protection fee in minor units (pence/cents) for an order subtotal (postage excluded).
 * Same formula in GBP, USD, and EUR: 5% + 50 minor units per order.
 * Returns 0 when subtotal is 0 or negative.
 */
export function calculateBuyerProtectionPence(
  itemSubtotalPence: number,
  /** Admin per-stall switch. When false the fee is 0. Default true. */
  enabled: boolean = true
): number {
  if (enabled === false) return 0;
  const safeSubtotal = Number.isFinite(itemSubtotalPence)
    ? Math.max(0, Math.round(itemSubtotalPence))
    : 0;
  if (safeSubtotal <= 0) return 0;
  return Math.round(safeSubtotal * BUYER_PROTECTION_RATE) + BUYER_PROTECTION_FIXED_MINOR;
}

/**
 * Compute full order totals for one or more items from a single stall.
 * For bundles, postage is the highest single item postage in the order (or passed explicitly).
 */
export function calculateStallOrderTotals(
  items: Array<{ pricePence: number; quantity: number; postagePence?: number }>,
  overridePostagePence?: number,
  currency: StallCurrency = "GBP",
  buyerProtectionEnabled: boolean = true,
  discountPenceInput: number = 0
): StallOrderTotals {
  const resolvedCurrency = normalizeStallCurrency(currency);
  let itemSubtotalPence = 0;
  let maxItemPostage = 0;

  for (const item of items) {
    const qty = Math.max(0, Math.floor(item.quantity || 0));
    const unit = Math.max(0, Math.round(item.pricePence || 0));
    if (qty <= 0) continue;
    itemSubtotalPence += unit * qty;
    const itemPost = Math.max(0, Math.round(item.postagePence || 0));
    if (itemPost > maxItemPostage) maxItemPostage = itemPost;
  }

  const safeDiscount = Number.isFinite(discountPenceInput)
    ? Math.max(0, Math.round(discountPenceInput))
    : 0;
  const discountPence = Math.min(safeDiscount, itemSubtotalPence);
  const discountedSubtotalPence = Math.max(0, itemSubtotalPence - discountPence);

  const postagePence =
    typeof overridePostagePence === "number" && Number.isFinite(overridePostagePence)
      ? Math.max(0, Math.round(overridePostagePence))
      : maxItemPostage;

  // Discount comes off the item subtotal first; Buyer Protection (5% + 50p) is worked out on the discounted subtotal.
  const buyerProtectionPence = calculateBuyerProtectionPence(
    discountedSubtotalPence,
    buyerProtectionEnabled
  );
  const totalPence = discountedSubtotalPence + postagePence + buyerProtectionPence;
  const sellerReceivesPence = discountedSubtotalPence + postagePence;

  return {
    currency: resolvedCurrency,
    itemSubtotalPence,
    discountPence,
    discountedSubtotalPence,
    postagePence,
    buyerProtectionPence,
    totalPence,
    sellerReceivesPence,
  };
}

export interface StallHeadlinePrice {
  currency: StallCurrency;
  /** Item price plus its Buyer Protection: the price a buyer must always see first. */
  allInPence: number;
  itemPence: number;
  buyerProtectionPence: number;
  formattedAllIn: string;
  formattedItem: string;
}

/**
 * The headline price of one item (DMCC Act 2024 & CA SB 478: mandatory fee belongs in the price).
 * Cards, pinned items, sale was-prices and item pages all use this. Postage is shown next to it.
 */
export function stallHeadlinePrice(
  itemPriceMajor: number,
  currency: StallCurrency = "GBP",
  buyerProtectionEnabled: boolean = true
): StallHeadlinePrice {
  const resolved = normalizeStallCurrency(currency);
  const itemPence = poundsToPence(itemPriceMajor);
  const buyerProtectionPence = calculateBuyerProtectionPence(itemPence, buyerProtectionEnabled);
  const allInPence = itemPence + buyerProtectionPence;
  return {
    currency: resolved,
    allInPence,
    itemPence,
    buyerProtectionPence,
    formattedAllIn: formatStallMoney(allInPence, resolved),
    formattedItem: formatStallMoney(itemPence, resolved),
  };
}

/** "£3.99 postage", "$5.50 postage", "Free postage" or "No postage, digital download". */
export function stallPostageLabel(
  postageMajor: number,
  digital = false,
  currency: StallCurrency = "GBP"
): string {
  const resolved = normalizeStallCurrency(currency);
  const pence = poundsToPence(postageMajor);
  if (pence > 0) return `${formatCompactStallMoney(pence, resolved)} postage`;
  return digital ? "No postage, digital download" : "Free postage";
}

/**
 * Single-item totals for item pages and the seller "Add item" live preview.
 */
export function calculateSingleItemTotals(
  itemPriceMajor: number,
  postagePriceMajor: number,
  currency: StallCurrency = "GBP",
  buyerProtectionEnabled: boolean = true
): StallOrderTotals {
  return calculateStallOrderTotals(
    [
      {
        pricePence: poundsToPence(itemPriceMajor),
        quantity: 1,
        postagePence: poundsToPence(postagePriceMajor),
      },
    ],
    undefined,
    currency,
    buyerProtectionEnabled
  );
}

/**
 * The Buyer Protection line on the Stripe Checkout session. Empty when an admin switched Buyer
 * Protection off for the stall, or when there is no fee to charge, so Stripe never shows a
 * Buyer Protection line (or a zero-amount line) for such a stall.
 */
export function buyerProtectionStripeLines(
  feeMinor: number,
  enabled: boolean,
  currency: StallCurrency,
  storeId?: string
) {
  if (enabled === false || !(feeMinor > 0)) return [];
  return [
    {
      quantity: 1,
      price_data: {
        currency: currency.toLowerCase(),
        unit_amount: feeMinor,
        // EU VAT on Buyer Protection is INCLUDED in the headline fee; the buyer never pays above the headline total.
        tax_behavior: "inclusive" as const,
        product_data: {
          name: "Buyer Protection",
          description: `${buyerProtectionFormulaLabel(currency)}. ${buyerProtectionNote(storeId)}`,
          tax_code: "txcd_10000000",
        },
      },
    },
  ];
}
