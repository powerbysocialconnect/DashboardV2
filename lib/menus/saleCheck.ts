import type { SupabaseClient } from "@supabase/supabase-js";
import { isOnSale } from "@/themes/beauty-klub/homeAnchors";

const PAGE = 1000;
const PRODUCT_COLS = "price, compare_at_price, sale_price, sale_starts_at, sale_ends_at";
/** Only rows that can be on sale: a compare-at price or a scheduled sale price. */
const HAS_MARKDOWN = "compare_at_price.not.is.null,sale_price.not.is.null";

/** A product row with just this one variant, so isOnSale judges that variant. */
const withVariant = (p: any, v: any) => ({ ...p, product_variants: [{ price: v.price, compare_at_price: v.compare_at_price, sale_price: v.sale_price, active: v.active }] });

/**
 * Does the store run a real sale right now? Asks the database about EVERY active, visible
 * product and its active variants (not just the newest few hundred), using the storefront's
 * own on-sale rule (isOnSale). Only rows that carry a compare-at price are read, so it stays
 * small even for a store with thousands of products.
 * Returns null when the answer is unknown (a read failed): callers then keep the link visible.
 */
export async function storeHasSale(admin: SupabaseClient, storeId: string): Promise<boolean | null> {
  try {
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await admin
        .from("products")
        .select(PRODUCT_COLS)
        .eq("store_id", storeId)
        .eq("active", true)
        .eq("visibility", "visible")
        .or(HAS_MARKDOWN)
        .order("id")
        .range(from, from + PAGE - 1);
      if (error) return null;
      const rows = (data ?? []) as any[];
      if (rows.some((p) => isOnSale(p))) return true;
      if (rows.length < PAGE) break;
    }
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await admin
        .from("product_variants")
        .select(`price, compare_at_price, sale_price, active, products!inner(${PRODUCT_COLS}, active, visibility, store_id)`)
        .eq("products.store_id", storeId)
        .eq("products.active", true)
        .eq("products.visibility", "visible")
        .or(HAS_MARKDOWN)
        .order("id")
        .range(from, from + PAGE - 1);
      if (error) return null;
      const rows = (data ?? []) as any[];
      if (rows.some((v) => {
        const p = Array.isArray(v.products) ? v.products[0] : v.products;
        return isOnSale(withVariant(p, v));
      })) return true;
      if (rows.length < PAGE) break;
    }
    return false;
  } catch {
    return null;
  }
}

export interface SaleProductRef {
  id: string;
  created_at: string | null;
}

/**
 * Every discounted product of the store (newest first), as light id + date pairs, found by the
 * database across the whole catalogue: only rows that carry a compare-at price are read, and the
 * caller then loads just one page of full products by id. Null when a read failed.
 */
export async function listSaleProducts(admin: SupabaseClient, storeId: string): Promise<SaleProductRef[] | null> {
  try {
    const found = new Map<string, SaleProductRef>();
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await admin
        .from("products")
        .select(`id, created_at, ${PRODUCT_COLS}`)
        .eq("store_id", storeId)
        .eq("active", true)
        .eq("visibility", "visible")
        .or(HAS_MARKDOWN)
        .order("id")
        .range(from, from + PAGE - 1);
      if (error) return null;
      const rows = (data ?? []) as any[];
      for (const p of rows) if (isOnSale(p)) found.set(p.id, { id: p.id, created_at: p.created_at ?? null });
      if (rows.length < PAGE) break;
    }
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await admin
        .from("product_variants")
        .select(`price, compare_at_price, sale_price, active, products!inner(id, created_at, ${PRODUCT_COLS}, active, visibility, store_id)`)
        .eq("products.store_id", storeId)
        .eq("products.active", true)
        .eq("products.visibility", "visible")
        .or(HAS_MARKDOWN)
        .order("id")
        .range(from, from + PAGE - 1);
      if (error) return null;
      const rows = (data ?? []) as any[];
      for (const v of rows) {
        const p = Array.isArray(v.products) ? v.products[0] : v.products;
        if (p && isOnSale(withVariant(p, v))) {
          found.set(p.id, { id: p.id, created_at: p.created_at ?? null });
        }
      }
      if (rows.length < PAGE) break;
    }
    return [...found.values()].sort((a, b) => String(b.created_at ?? "").localeCompare(String(a.created_at ?? "")));
  } catch {
    return null;
  }
}
