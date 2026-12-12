import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Product } from "@/types/database";
import { getStoreConfig } from "@/lib/stores/getStoreConfig";
import { loadResolvedStoreMenus } from "@/lib/menus/resolveStoreMenus";
import { menuItemsToNavPages, type NavPage } from "@/lib/menus/navPageHelpers";
import { storeHasSale } from "@/lib/menus/saleCheck";
import { buildLiveLinkContext, linksToSalePage, markDeadLinks } from "@/lib/menus/deadLinks";

/**
 * Theme shell only: config, header and footer pages. Reads no products, so cart and
 * checkout pages can use it without counting as a storefront page view or loading the catalog.
 */
export async function resolveStorefrontShell(supabase: SupabaseClient, storeId: string) {
  const config = await getStoreConfig(supabase, storeId);
  if (!config) return null;

  const resolvedMenus = await loadResolvedStoreMenus(supabase, config.store.id);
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

  // A saved Sale link or home-section jump that now leads nowhere is hidden here (the Menus page says why).
  // The sale answer comes from a query over ALL products (the list above is only the newest 200),
  // and is only asked when a saved link actually points at the sale page.
  const hasSale = [resolvedMenus.header, ...resolvedMenus.footer.map((m) => m.items)].some(linksToSalePage)
    ? await storeHasSale(supabase, config.store.id)
    : undefined;
  const liveCtx = buildLiveLinkContext({
    themeCode: config.themeConfig?.theme_code ?? null,
    sections: (config.effectiveHomepageLayout as unknown as any[]) ?? [],
    products: (productsRes.data || []) as any[],
    hasSale,
  });
  const live = (items: typeof resolvedMenus.header) => markDeadLinks(items, liveCtx, { promote: true });
  resolvedMenus.header = live(resolvedMenus.header);
  resolvedMenus.footer = resolvedMenus.footer.map((m) => ({ ...m, items: live(m.items) }));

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
