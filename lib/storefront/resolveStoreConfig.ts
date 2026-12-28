import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Product } from "@/types/database";
import { STALL_THEME_CODES } from "@/lib/billing/plans";
import { getStoreConfig } from "@/lib/stores/getStoreConfig";
import { loadResolvedStoreMenus } from "@/lib/menus/resolveStoreMenus";
import { menuItemsToNavPages, type NavPage } from "@/lib/menus/navPageHelpers";
import { withDemoImages } from "@/lib/products/demoImages";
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

/** Themes read the published page addresses from the settings, to leave out preset links that would 404. */
async function addPublishedPages(supabase: SupabaseClient, config: NonNullable<Awaited<ReturnType<typeof getStoreConfig>>>) {
  const { data, error } = await supabase
    .from("store_pages")
    .select("slug")
    .eq("store_id", config.store.id)
    .eq("is_published", true);
  if (error || !data) return;
  config.effectiveThemeSettings = {
    ...config.effectiveThemeSettings,
    publishedPageSlugs: data.map((page: { slug: string }) => page.slug),
  } as typeof config.effectiveThemeSettings;
}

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
  const [probe, baseMenus] = await Promise.all([
    isBeautyKlub ? beautyKlubProductList(supabase, config.store.id) : Promise.resolve(null),
    loadResolvedStoreMenus(supabase, config.store.id),
    addPublishedPages(supabase, config),
  ]);
  const resolvedMenus = await applyLiveMenuLinks(supabase, config, baseMenus, probe);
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

  // REPVALE, Peg & Gable and Overprint cards show colour dots, so they need the options too.
  // Stall cards show "From" and the item pages switch photo and price per colour. Fresh and Fit filters by size.
  const cardTheme = String(config.themeConfig?.theme_code);
  const cardsNeedOptions = ["repvale", "pegandgable", "overprint", "fresh-and-fit"].includes(cardTheme) || STALL_THEME_CODES.has(cardTheme);
  const productColumns: string = cardsNeedOptions
    ? "*, product_categories(category_id), product_modifiers(id), product_option_groups(id, name, position, product_option_values(id, value, position)), product_variants(id, stock, active, is_default, price, compare_at_price, sale_price, image_url, position, product_variant_options(option_value_id, product_option_values(id, value, option_group_id)))"
    : "*, product_categories(category_id), product_variants(id, stock, active, is_default, price, compare_at_price, sale_price)";

  const [productsRes, categoriesRes, resolvedMenus] = await Promise.all([
    supabase
      .from("products")
      .select(productColumns)
      .eq("store_id", config.store.id)
      .eq("active", true)
      .eq("visibility", "visible")
      .order("created_at", { ascending: false })
      .limit(STOREFRONT_PRODUCT_LIMIT),
    supabase
      .from("categories")
      .select("id, name, slug, image_url, active, parent_id, parent_name, sort_order")
      .eq("store_id", config.store.id)
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
    loadResolvedStoreMenus(supabase, config.store.id),
    addPublishedPages(supabase, config),
  ]);

  // A failed read (for example a statement timeout) must not look like "no store": throw so the error page shows and can retry.
  const failedRead = [productsRes, categoriesRes].find((result) => result.error);
  if (failedRead?.error) throw failedRead.error;

  const loadedProducts = ((productsRes.data || []) as unknown as Product[]).map(withDemoImages);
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
