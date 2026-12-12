import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Product } from "@/types/database";
import { getStoreConfig } from "@/lib/stores/getStoreConfig";
import { loadResolvedStoreMenus } from "@/lib/menus/resolveStoreMenus";
import { menuItemsToNavPages, type NavPage } from "@/lib/menus/navPageHelpers";

export async function resolveStorefront(supabase: SupabaseClient, storeId: string) {
  const config = await getStoreConfig(supabase, storeId);
  if (!config) return null;

  const [productsRes, categoriesRes, resolvedMenus] = await Promise.all([
    supabase
      .from("products")
      .select("*, product_categories(category_id), product_variants(id, stock, active, price, compare_at_price)")
      .eq("store_id", config.store.id)
      .eq("active", true)
      .eq("visibility", "visible")
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("categories")
      .select("id, name, slug, image_url")
      .eq("store_id", config.store.id)
      .order("name"),
    loadResolvedStoreMenus(supabase, config.store.id),
  ]);

  if ([productsRes, categoriesRes].some((result) => result.error)) {
    return null;
  }

  const headerPages: NavPage[] = menuItemsToNavPages(resolvedMenus.header);
  const footerPages: NavPage[] = menuItemsToNavPages(
    resolvedMenus.footer.flatMap((menu) => menu.items)
  );

  return {
    config,
    products: (productsRes.data || []) as Product[],
    categories: categoriesRes.data || [],
    headerPages,
    footerPages,
    menus: resolvedMenus,
  };
}
