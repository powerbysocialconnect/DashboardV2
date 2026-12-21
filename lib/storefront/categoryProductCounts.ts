import type { SupabaseClient } from "@supabase/supabase-js";
import type { PickerCategory } from "@/lib/themes/catalogPicker";

export const STOREFRONT_PRODUCT_LIMIT = 200;
const COUNT_PAGE_SIZE = 1000;

export type ProductCategoryRow = {
  id: string;
  category_id?: string | null;
  product_categories?: Array<{ category_id?: string | null }> | null;
};

/**
 * Counts live products per category from a list of product rows, deduping
 * primary `category_id` and `product_categories` links per product.
 */
export function tallyCategoryProductCounts(
  rows: readonly ProductCategoryRow[]
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const catIds = new Set<string>();
    if (row.category_id) catIds.add(row.category_id);
    if (Array.isArray(row.product_categories)) {
      for (const link of row.product_categories) {
        if (link?.category_id) catIds.add(link.category_id);
      }
    }
    for (const cid of catIds) {
      counts.set(cid, (counts.get(cid) ?? 0) + 1);
    }
  }
  return counts;
}

/**
 * Counts all active, visible products per category for a store across the entire
 * catalogue (paging past the 200-product storefront cap and PostgREST's 1000-row page).
 * Returns null if a read fails so callers can keep categories visible rather than
 * falsely treating them as empty.
 */
export async function countAllStorefrontCategoryProducts(
  supabase: SupabaseClient,
  storeId: string
): Promise<Map<string, number> | null> {
  const counts = new Map<string, number>();
  try {
    for (let from = 0; ; from += COUNT_PAGE_SIZE) {
      const { data, error } = await supabase
        .from("products")
        .select("id, category_id, product_categories(category_id)")
        .eq("store_id", storeId)
        .eq("active", true)
        .eq("visibility", "visible")
        .order("id")
        .range(from, from + COUNT_PAGE_SIZE - 1);
      if (error) return null;
      const rows = (data ?? []) as ProductCategoryRow[];
      for (const row of rows) {
        const catIds = new Set<string>();
        if (row.category_id) catIds.add(row.category_id);
        if (Array.isArray(row.product_categories)) {
          for (const link of row.product_categories) {
            if (link?.category_id) catIds.add(link.category_id);
          }
        }
        for (const cid of catIds) {
          counts.set(cid, (counts.get(cid) ?? 0) + 1);
        }
      }
      if (rows.length < COUNT_PAGE_SIZE) break;
    }
    return counts;
  } catch {
    return null;
  }
}

export type RawStorefrontCategory = {
  id: string;
  name: string;
  slug?: string | null;
  image_url?: string | null;
  active?: boolean | null;
  parent_id?: string | null;
  parent_name?: string | null;
  sort_order?: number | null;
};

/**
 * Filters out hidden (`active === false`) categories for the live storefront
 * and attaches accurate `product_count` when counts are known.
 */
export function prepareStorefrontCategories(
  rawCategories: readonly RawStorefrontCategory[],
  counts: Map<string, number> | null
): PickerCategory[] {
  return rawCategories
    .filter((c) => c.active !== false)
    .map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug ?? null,
      image_url: c.image_url ?? null,
      active: true,
      parent_id: c.parent_id ?? null,
      parent_name: c.parent_name ?? null,
      sort_order: typeof c.sort_order === "number" ? c.sort_order : null,
      ...(counts ? { product_count: counts.get(c.id) ?? 0 } : {}),
    }));
}
