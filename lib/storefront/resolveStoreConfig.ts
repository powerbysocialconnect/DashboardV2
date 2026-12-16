import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Product } from "@/types/database";
import { getStoreConfig } from "@/lib/stores/getStoreConfig";
import { loadResolvedStoreMenus } from "@/lib/menus/resolveStoreMenus";
import { menuItemsToNavPages, type NavPage } from "@/lib/menus/navPageHelpers";
import { applyLiveMenuLinks } from "@/lib/storefront/liveMenus";
import { beautyKlubProductList } from "@/lib/storefront/beautyKlubProductList";
import {
  countAllStorefrontCategoryProducts,
  prepareStorefrontCategories,
  STOREFRONT_PRODUCT_LIMIT,
  tallyCategoryProductCounts,
  type ProductCategoryRow,
  type RawStorefrontCategory,
} from "@/lib/storefront/categoryProductCounts";

/**
 * Theme shell only: config, header and footer pages. Reads no catalog products, so cart and
 * checkout pages can use it without counting as a storefront page view or loading the catalog.
 * Dead and Sale links are hidden the same way as on the full storefront (no product list, so
 * home-section jumps stay as saved).
 */
export async function resolveStorefrontShell(supabase: SupabaseClient, storeId: string) {
  const config = await getStoreConfig(supabase, storeId);
  if (!config) return null;

  const isBeautyKlub = (config.themeConfig?.theme_code as string | undefined) === "beauty-klub";
  const probe = isBeautyKlub
    ? await beautyKlubProductList(supabase, config.store.id)
    : null;
  const resolvedMenus = await applyLiveMenuLinks(
    supabase,
    config,
    await loadResolvedStoreMenus(supabase, config.store.id),
    probe
  );
  return {
    config,
    headerPages: menuItemsToNavPages(resolvedMenus.header) as NavPage[],
    footerPages: menuItemsToNavPages(
      resolvedMenus.footer.flatMap((menu) => menu.items)
    ) as NavPage[],
  };
}

export async function resolveStorefront(supabase: SupabaseClient, storeId: string) {
  const config = await getStoreConfig(supabase, storeId);
  if (!config) return null;

  const [productsRes, categoriesRes, resolvedMenus] = await Promise.all([
    supabase
      .from("products")
      .select("*, product_categories(category_id), product_variants(id, stock, active, is_default, price, compare_at_price, sale_price)")
      .eq("store_id", config.store.id)
      .eq("active", true)
      .eq("visibility", "visible")
      .order("created_at", { ascending: false })
      .limit(STOREFRONT_PRODUCT_LIMIT),
    supabase
      .from("categories")
      .select("id, name, slug, image_url, active")
      .eq("store_id", config.store.id)
      .order("name"),
    loadResolvedStoreMenus(supabase, config.store.id),
  ]);

  if ([productsRes, categoriesRes].some((result) => result.error)) {
    return null;
  }

  const loadedProducts = (productsRes.data || []) as Product[];
  const categoryCounts =
    loadedProducts.length >= STOREFRONT_PRODUCT_LIMIT
      ? await countAllStorefrontCategoryProducts(supabase, config.store.id)
      : tallyCategoryProductCounts(loadedProducts as unknown as ProductCategoryRow[]);
  const categories = prepareStorefrontCategories(
    (categoriesRes.data || []) as RawStorefrontCategory[],
    categoryCounts
  );

  const liveMenus = await applyLiveMenuLinks(
    supabase,
    config,
    resolvedMenus,
    loadedProducts as any[]
  );

  const headerPages: NavPage[] = menuItemsToNavPages(liveMenus.header);
  const footerPages: NavPage[] = menuItemsToNavPages(
    liveMenus.footer.flatMap((menu) => menu.items)
  );

  return {
    config,
    products: loadedProducts,
    categories,
    headerPages,
    footerPages,
    menus: liveMenus,
  };
}
