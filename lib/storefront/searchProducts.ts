import type { SupabaseClient } from "@supabase/supabase-js";
import { nameFilter, searchWords, wordFilter } from "@/lib/storefront/searchText";

export const SEARCH_SELECT =
  "id, name, handle, brand, price, compare_at_price, sale_price, sale_starts_at, sale_ends_at, image_url, image_urls, category_id, product_categories(category_id), product_variants(id, price, stock, active, is_default, compare_at_price, sale_price)";

export const SEARCH_MAX_LIMIT = 24;
const MAX_OFFSET = 5000;

export interface SearchPage {
  products: any[];
  total: number;
}

/** Most ids kept per typed word when a word also names a category (see searchWithCategories). */
const ID_CAP = 1000;

const scope = (q: any, storeId: string) => q.eq("store_id", storeId).eq("active", true).eq("visibility", "visible");

/**
 * Finds a store's live products by name, brand, category or tag, asked of the database (every
 * product, not a pre-loaded list). Only that one store's active, visible products; the caller
 * passes the client that the storefront access rules allow (public, or the owner's preview).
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
    const categoryIds = await categoryIdsPerWord(client, storeId, words);
    if (!categoryIds) return null;
    if (categoryIds.every((ids) => ids.length === 0)) {
      let query = scope(client.from("products").select(SEARCH_SELECT, { count: "exact" }), storeId);
      for (const word of words) query = query.or(wordFilter(word));
      const { data, error, count } = await query
        .order("created_at", { ascending: false })
        .order("id")
        .range(offset, offset + limit - 1);
      if (error) return null;
      return { products: (data ?? []) as any[], total: count ?? (data ?? []).length };
    }
    return await searchWithCategories(client, storeId, words, categoryIds, limit, offset);
  } catch {
    return null;
  }
}

/** For each word, the ids of this store's categories whose name contains it. null when the read failed. */
async function categoryIdsPerWord(client: SupabaseClient, storeId: string, words: string[]): Promise<string[][] | null> {
  const out: string[][] = [];
  for (const word of words) {
    const { data, error } = await client
      .from("categories")
      .select("id")
      .eq("store_id", storeId)
      .or(nameFilter(word))
      .limit(50);
    if (error) return null;
    out.push((data ?? []).map((c: any) => String(c.id)));
  }
  return out;
}

/**
 * A word that names a category also matches products linked to it through product_categories,
 * which the database cannot OR with the name filter in one query. So each word's matching ids are
 * read (newest first, at most ID_CAP per word), the words are ANDed here, and only the page
 * that is shown is loaded in full.
 */
async function searchWithCategories(
  client: SupabaseClient,
  storeId: string,
  words: string[],
  categoryIds: string[][],
  limit: number,
  offset: number
): Promise<SearchPage | null> {
  let matched: Map<string, string> | undefined;
  for (let i = 0; i < words.length; i++) {
    const ids = categoryIds[i];
    const own = await scope(client.from("products").select("id, created_at"), storeId)
      .or(wordFilter(words[i], { categoryIds: ids }))
      .order("created_at", { ascending: false })
      .order("id")
      .limit(ID_CAP);
    if (own.error) return null;
    const found = new Map<string, string>((own.data ?? []).map((r: any) => [String(r.id), String(r.created_at)]));
    if (ids.length) {
      const linked = await scope(client.from("products").select("id, created_at, product_categories!inner(category_id)"), storeId)
        .in("product_categories.category_id", ids)
        .order("created_at", { ascending: false })
        .order("id")
        .limit(ID_CAP);
      if (linked.error) return null;
      for (const r of linked.data ?? []) found.set(String((r as any).id), String((r as any).created_at));
    }
    const prev: Map<string, string> | undefined = matched;
    matched = prev ? new Map([...prev].filter(([id]) => found.has(id))) : found;
  }
  const sorted = [...(matched ?? new Map<string, string>())].sort((a, b) => (a[1] === b[1] ? (a[0] < b[0] ? -1 : 1) : a[1] < b[1] ? 1 : -1));
  const total = sorted.length;
  const pageIds = sorted.slice(offset, offset + limit).map(([id]) => id);
  if (pageIds.length === 0) return { products: [], total };
  const { data, error } = await scope(client.from("products").select(SEARCH_SELECT), storeId).in("id", pageIds);
  if (error) return null;
  const byId = new Map((data ?? []).map((p: any) => [String(p.id), p]));
  return { products: pageIds.map((id) => byId.get(id)).filter(Boolean) as any[], total };
}
