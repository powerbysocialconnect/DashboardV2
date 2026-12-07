/**
 * Storefront eligibility rules for products.
 *   status:     draft | active | archived
 *   visibility: visible | catalog_hidden (direct link only) | hidden
 * Rows written before product fields v2 may lack status/visibility; they fall back to `active`.
 */

export interface EligibilityInput {
  status?: string | null;
  visibility?: string | null;
  active?: boolean | null;
}

export interface PurchasableInput extends EligibilityInput {
  track_inventory?: boolean | null;
  stock?: number | null;
  inventory_policy?: string | null;
}

function isActive(p: EligibilityInput): boolean {
  if (p.status) return p.status === "active";
  return p.active !== false;
}

function visibilityOf(p: EligibilityInput): "visible" | "catalog_hidden" | "hidden" {
  const v = p.visibility;
  if (v === "catalog_hidden" || v === "hidden") return v;
  if (v === "private") return "hidden";
  return "visible";
}

/** Shown in collections, search, related products, sitemap. */
export function isListable(p: EligibilityInput): boolean {
  return isActive(p) && visibilityOf(p) === "visible";
}

/** Product page reachable by its URL. */
export function isViewable(p: EligibilityInput): boolean {
  return isActive(p) && visibilityOf(p) !== "hidden";
}

/** Can be added to a cart / charged at checkout for this quantity. */
export function isPurchasable(p: PurchasableInput, qty: number): boolean {
  if (!Number.isInteger(qty) || qty < 1) return false;
  if (!isViewable(p)) return false;
  if (p.track_inventory === false) return true;
  if (p.inventory_policy === "continue") return true;
  return (p.stock ?? 0) >= qty;
}
