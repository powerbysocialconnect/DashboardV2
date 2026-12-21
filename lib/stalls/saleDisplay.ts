/**
 * Shows a Pro stall-wide sale on the stall: the sale price as the price, the old price as "was".
 * The server hands the page only the sales that are on right now (see loadPublicStall); checkout
 * works the price out again on the server, so this is display only.
 */
import { poundsToPence } from "./pricing";
import { resolveStallSaleUnitMinor, type StallSaleRow } from "./discounts";

/** The part of a sale the buyer's browser needs. No names, no ids of other stalls, nothing private. */
export interface PublicStallSale {
  id: string;
  percentOff: number;
  scope: "all" | "items" | "categories";
  productIds: string[];
  categoryIds: string[];
  startsAt: string;
  endsAt: string | null;
}

export interface StallSaleMark {
  /** Whole percent off the old price, for the badge. */
  percent: number;
  /** When the sale really ends. Null: no end date was set, so no end is ever shown. */
  endsAt: string | null;
}

export function toSaleRows(sales: readonly PublicStallSale[]): StallSaleRow[] {
  return sales.map((s) => ({
    id: s.id,
    store_id: "",
    name: "",
    percent_off: s.percentOff,
    scope: s.scope,
    product_ids: s.productIds,
    category_ids: s.categoryIds,
    starts_at: s.startsAt,
    ends_at: s.endsAt,
    is_active: true,
  }));
}

/**
 * The price a buyer sees for one item while a sale is on. The same function the server uses at
 * checkout picks the sale, so what the page shows and what checkout charges cannot drift apart.
 * Returns null when no sale touches this item.
 */
export function applyStallSaleToPrice(input: {
  productId: string;
  categoryId: string | null;
  pricePounds: number;
  wasPounds: number | null;
  sales: readonly PublicStallSale[];
  /** The moment the server read the sales, so the first paint is the same on the server and in the browser. */
  asOf: string;
}): { pricePounds: number; wasPounds: number; mark: StallSaleMark } | null {
  if (input.sales.length === 0) return null;
  const priceMinor = poundsToPence(input.pricePounds);
  const resolved = resolveStallSaleUnitMinor({
    // The server only sends sales when the plan includes them, so the plan check has already happened.
    planName: "Stall Pro",
    productId: input.productId,
    categoryId: input.categoryId,
    priceMinor,
    compareAtMinor: input.wasPounds ? poundsToPence(input.wasPounds) : null,
    sales: toSaleRows(input.sales),
    now: new Date(input.asOf),
  });
  if (!resolved.appliedSaleId || resolved.unitMinor >= priceMinor) return null;
  const original = input.wasPounds && input.wasPounds > input.pricePounds ? input.wasPounds : input.pricePounds;
  const sale = input.sales.find((s) => s.id === resolved.appliedSaleId);
  return {
    pricePounds: resolved.unitMinor / 100,
    wasPounds: original,
    mark: {
      percent: Math.round(((poundsToPence(original) - resolved.unitMinor) / poundsToPence(original)) * 100),
      endsAt: sale?.endsAt ?? null,
    },
  };
}
