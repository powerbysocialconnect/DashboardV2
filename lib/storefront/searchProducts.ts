import type { SupabaseClient } from "@supabase/supabase-js";
import { searchWords, wordFilter } from "@/lib/storefront/searchText";

export const SEARCH_SELECT =
  "id, name, handle, brand, price, compare_at_price, sale_price, sale_starts_at, sale_ends_at, image_url, image_urls, category_id, product_categories(category_id), product_variants(price, stock, active, compare_at_price, sale_price)";

export const SEARCH_MAX_LIMIT = 24;
const MAX_OFFSET = 5000;

export interface SearchPage {
  products: any[];
  total: number;
}

/**
 * Finds a store's live products by name or brand, asked of the database (every product, not a
 * pre-loaded list). Only that one store's active, visible products; the caller passes the client
 * that the storefront access rules allow (public, or the owner's preview).
 * Returns null when the read failed, so the shopper can be told and retry.
 */
export async function searchStoreProducts(
  client: SupabaseClient,
  storeId: string,
  rawQuery: unknown,
  opts: { limit?: unknown; offset?: unknown } = {}
): Promise<SearchPage | null> {
  const words = searchWords(rawQuery);
  if (words.length === 0) return { products: [], total: 0 };
  const limit = Math.min(SEARCH_MAX_LIMIT, Math.max(1, Math.floor(Number(opts.limit)) || 8));
  const offset = Math.min(MAX_OFFSET, Math.max(0, Math.floor(Number(opts.offset)) || 0));
  try {
    let query = client
      .from("products")
      .select(SEARCH_SELECT, { count: "exact" })
      .eq("store_id", storeId)
      .eq("active", true)
      .eq("visibility", "visible");
    for (const word of words) query = query.or(wordFilter(word));
    const { data, error, count } = await query
      .order("created_at", { ascending: false })
      .order("id")
      .range(offset, offset + limit - 1);
    if (error) return null;
    return { products: (data ?? []) as any[], total: count ?? (data ?? []).length };
  } catch {
    return null;
  }
}
