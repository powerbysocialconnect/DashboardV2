/**
 * PixeoCommerce Stalls — Buyer Protection & Order Price Maths
 *
 * Founder rules (19 Dec 2026):
 * - Seller fee: 0% on every plan. Seller receives 100% of item price + postage.
 * - Buyer Protection fee: 5% of item subtotal (postage excluded) + 50p per order
 *   (per checkout from one stall, never per item).
 * - Total = item subtotal + postage + Buyer Protection.
 * - Wording: "Held-payment and dispute service. Not insurance."
 */

export const BUYER_PROTECTION_RATE = 0.05;
export const BUYER_PROTECTION_FIXED_PENCE = 50;
export const BUYER_PROTECTION_FORMULA_LABEL = "5% + 50p per order";
export const BUYER_PROTECTION_LEGAL_NOTE =
  "Held-payment and dispute service. Not insurance.";

export interface StallOrderTotals {
  itemSubtotalPence: number;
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
  const safe = Number.isFinite(pence) ? Math.max(0, Math.round(pence)) : 0;
  return `£${(safe / 100).toFixed(2)}`;
}

/** Compact price for cards (e.g. £48 for whole pounds, £48.50 otherwise). */
export function formatCompactGBP(pence: number): string {
  const safe = Number.isFinite(pence) ? Math.max(0, Math.round(pence)) : 0;
  if (safe % 100 === 0) return `£${safe / 100}`;
  return `£${(safe / 100).toFixed(2)}`;
}

/**
 * Compute Buyer Protection fee in pence for an order subtotal (postage excluded).
 * Returns 0 when subtotal is 0 or negative.
 */
export function calculateBuyerProtectionPence(itemSubtotalPence: number): number {
  const safeSubtotal = Number.isFinite(itemSubtotalPence)
    ? Math.max(0, Math.round(itemSubtotalPence))
    : 0;
  if (safeSubtotal <= 0) return 0;
  return Math.round(safeSubtotal * BUYER_PROTECTION_RATE) + BUYER_PROTECTION_FIXED_PENCE;
}

/**
 * Compute full order totals for one or more items from a single stall.
 * For bundles, postage is the highest single item postage in the order (or passed explicitly).
 */
export function calculateStallOrderTotals(
  items: Array<{ pricePence: number; quantity: number; postagePence?: number }>,
  overridePostagePence?: number
): StallOrderTotals {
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

  const postagePence =
    typeof overridePostagePence === "number" && Number.isFinite(overridePostagePence)
      ? Math.max(0, Math.round(overridePostagePence))
      : maxItemPostage;

  const buyerProtectionPence = calculateBuyerProtectionPence(itemSubtotalPence);
  const totalPence = itemSubtotalPence + postagePence + buyerProtectionPence;
  const sellerReceivesPence = itemSubtotalPence + postagePence;

  return {
    itemSubtotalPence,
    postagePence,
    buyerProtectionPence,
    totalPence,
    sellerReceivesPence,
  };
}

export interface StallHeadlinePrice {
  /** Item price plus its Buyer Protection: the price a buyer must always see first. */
  allInPence: number;
  itemPence: number;
  buyerProtectionPence: number;
}

/**
 * The headline price of one item (DMCC Act 2024: a mandatory fee belongs in the price).
 * Cards, pinned items and item pages all use this. Postage is shown next to it, never hidden.
 */
export function stallHeadlinePrice(itemPricePounds: number): StallHeadlinePrice {
  const itemPence = poundsToPence(itemPricePounds);
  const buyerProtectionPence = calculateBuyerProtectionPence(itemPence);
  return { allInPence: itemPence + buyerProtectionPence, itemPence, buyerProtectionPence };
}

/** "£3.99 postage", "Free postage" or "Digital download" with no postage. */
export function stallPostageLabel(postagePounds: number, digital = false): string {
  const pence = poundsToPence(postagePounds);
  if (pence > 0) return `${formatCompactGBP(pence)} postage`;
  return digital ? "No postage, digital download" : "Free postage";
}

/**
 * Single-item totals for item pages and the seller "Add item" live preview.
 */
export function calculateSingleItemTotals(
  itemPricePounds: number,
  postagePricePounds: number
): StallOrderTotals {
  return calculateStallOrderTotals([
    {
      pricePence: poundsToPence(itemPricePounds),
      quantity: 1,
      postagePence: poundsToPence(postagePricePounds),
    },
  ]);
}
