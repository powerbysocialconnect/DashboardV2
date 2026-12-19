import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Server-side product lookup for the theme editor's product picker.
 * Two modes: a name search (as the owner types) and a lookup by id (so hand-picked
 * products always resolve, even when they are not among the newest products).
 * Both are scoped to one store and to active products only.
 */

export const PICKER_SEARCH_LIMIT = 50;
export const PICKER_ID_LIMIT = 200;
export const PICKER_SEARCH_MAX_CHARS = 100;

export const PICKER_PRODUCT_SELECT =
  "id, name, category_id, price, image_urls, active, status, stock, created_at, product_variants(price, active), product_categories(category_id)";

const PICKER_PRODUCT_JOIN_SELECT =
  "id, name, category_id, price, image_urls, active, status, stock, created_at, product_variants(price, active), product_categories!inner(category_id)";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Trim and cap the search text. Empty text means no name filter. */
export function normalizePickerSearch(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.trim().slice(0, PICKER_SEARCH_MAX_CHARS);
}

/** Escape LIKE wildcards so the owner's text is matched literally. */
export function escapeLikePattern(q: string): string {
  return q.replace(/[\\%_]/g, (c) => `\\${c}`);
}

/** Parse a comma list of product ids. Non-uuid entries are dropped; duplicates removed. */
export function parsePickerIds(raw: unknown): string[] {
  if (typeof raw !== "string") return [];
  const seen = new Set<string>();
  for (const part of raw.split(",")) {
    const id = part.trim();
    if (UUID_RE.test(id)) seen.add(id);
    if (seen.size >= PICKER_ID_LIMIT) break;
  }
  return [...seen];
}

export type PickerLookupParams = {
  q?: unknown;
  ids?: unknown;
  categoryId?: unknown;
  /** When true, also returns draft/inactive products so the editor can show Draft badges. */
  includeDrafts?: boolean;
};

/**
 * Looks up picker products for one store. When `ids` is given, returns exactly those
 * products (no name filter, no limit beyond the id cap). Otherwise returns up to
 * PICKER_SEARCH_LIMIT products, newest first, matching `q` and `categoryId`.
 * By default only active products are returned; pass `includeDrafts: true` for editor badges.
 */
export type PickerProductRow = {
  id: string;
  name: string;
  category_id: string | null;
  price: number | null;
  image_urls: string[] | null;
  active: boolean | null;
  status: string | null;
  stock: number | null;
  created_at?: string | null;
  product_variants: Array<{ price: number | null; active: boolean | null }> | null;
  product_categories: Array<{ category_id: string | null }> | null;
};

export async function lookupPickerProducts(
  admin: SupabaseClient,
  storeId: string,
  params: PickerLookupParams
): Promise<PickerProductRow[]> {
  const ids = parsePickerIds(params.ids);
  let base = admin
    .from("products")
    .select(PICKER_PRODUCT_SELECT)
    .eq("store_id", storeId);

  if (!params.includeDrafts) {
    base = base.eq("active", true);
  }

  if (typeof params.ids === "string" && params.ids.length > 0) {
    if (ids.length === 0) return [];
    const { data, error } = await base.in("id", ids);
    if (error) throw error;
    return (data ?? []) as unknown as PickerProductRow[];
  }

  const q = normalizePickerSearch(params.q);
  const categoryId =
    typeof params.categoryId === "string" && UUID_RE.test(params.categoryId)
      ? params.categoryId
      : null;

  if (categoryId) {
    let primaryQuery = base.eq("category_id", categoryId);
    let linkedQuery = admin
      .from("products")
      .select(PICKER_PRODUCT_JOIN_SELECT)
      .eq("store_id", storeId)
      .eq("product_categories.category_id", categoryId);

    if (!params.includeDrafts) {
      linkedQuery = linkedQuery.eq("active", true);
    }
    if (q) {
      const pattern = `%${escapeLikePattern(q)}%`;
      primaryQuery = primaryQuery.ilike("name", pattern);
      linkedQuery = linkedQuery.ilike("name", pattern);
    }

    const [primaryRes, linkedRes] = await Promise.all([
      primaryQuery.order("created_at", { ascending: false }).limit(PICKER_SEARCH_LIMIT),
      linkedQuery.order("created_at", { ascending: false }).limit(PICKER_SEARCH_LIMIT),
    ]);
    if (primaryRes.error) throw primaryRes.error;
    if (linkedRes.error) throw linkedRes.error;

    const merged = new Map<string, PickerProductRow>();
    for (const row of (primaryRes.data ?? []) as unknown as PickerProductRow[]) {
      merged.set(String(row.id), row);
    }
    for (const row of (linkedRes.data ?? []) as unknown as PickerProductRow[]) {
      if (!merged.has(String(row.id))) {
        merged.set(String(row.id), row);
      }
    }

    return [...merged.values()]
      .sort((a, b) => {
        const ta = typeof a.created_at === "string" ? a.created_at : "";
        const tb = typeof b.created_at === "string" ? b.created_at : "";
        return tb.localeCompare(ta);
      })
      .slice(0, PICKER_SEARCH_LIMIT);
  }

  let query = base;
  if (q) {
    query = query.ilike("name", `%${escapeLikePattern(q)}%`);
  }
  const { data, error } = await query
    .order("created_at", { ascending: false })
    .limit(PICKER_SEARCH_LIMIT);
  if (error) throw error;
  return (data ?? []) as unknown as PickerProductRow[];
}
