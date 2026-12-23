/**
 * Shared upsell product selector for CartDrawer.
 * Excludes products already in the bag, inactive products, and sold-out products
 * (including variant products where every active variant has zero stock).
 */
import { isProductSoldOut } from "./productUtils";

export interface SelectUpsellOptions<T = any> {
  products: T[] | null | undefined;
  cartProductIds: ReadonlySet<string>;
  upsellEnabled: boolean;
  upsellSource?: "auto" | "manual" | string;
  upsellProductIds?: readonly string[];
  upsellMaxItems?: number;
}

export function selectUpsellProducts<T extends { id: string; active?: boolean }>(
  opts: SelectUpsellOptions<T>
): T[] {
  if (!opts.upsellEnabled || !Array.isArray(opts.products) || opts.products.length === 0) {
    return [];
  }
  const maxItems = Math.max(1, opts.upsellMaxItems || 2);
  const eligible = (p: T | undefined): p is T =>
    Boolean(p && !opts.cartProductIds.has(p.id) && p.active !== false && !isProductSoldOut(p));

  if (opts.upsellSource === "manual" && Array.isArray(opts.upsellProductIds) && opts.upsellProductIds.length > 0) {
    return opts.upsellProductIds
      .map((id) => opts.products!.find((p) => p && p.id === id))
      .filter(eligible)
      .slice(0, maxItems);
  }

  return opts.products.filter(eligible).slice(0, maxItems);
}
