import type { SupabaseClient } from "@supabase/supabase-js";
import { isOnSale } from "@/themes/beauty-klub/homeAnchors";

const PAGE = 1000;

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
        .select("price, compare_at_price")
        .eq("store_id", storeId)
        .eq("active", true)
        .eq("visibility", "visible")
        .not("compare_at_price", "is", null)
        .range(from, from + PAGE - 1);
      if (error) return null;
      const rows = (data ?? []) as any[];
      if (rows.some((p) => isOnSale(p))) return true;
      if (rows.length < PAGE) break;
    }
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await admin
        .from("product_variants")
        .select("price, compare_at_price, active, products!inner(price, active, visibility, store_id)")
        .eq("products.store_id", storeId)
        .eq("products.active", true)
        .eq("products.visibility", "visible")
        .not("compare_at_price", "is", null)
        .range(from, from + PAGE - 1);
      if (error) return null;
      const rows = (data ?? []) as any[];
      if (rows.some((v) => {
        const p = Array.isArray(v.products) ? v.products[0] : v.products;
        return isOnSale({ price: p?.price, product_variants: [{ price: v.price, compare_at_price: v.compare_at_price, active: v.active }] });
      })) return true;
      if (rows.length < PAGE) break;
    }
    return false;
  } catch {
    return null;
  }
}
