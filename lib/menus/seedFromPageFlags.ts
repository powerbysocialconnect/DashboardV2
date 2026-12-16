/**
 * A new, empty Header or Footer menu starts with what the store already shows there,
 * so creating it never makes links disappear: the pages flagged for that place, or, where
 * the theme gives way to a menu, the theme's own links (see themeNavSeed.ts).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadLegacyFlaggedPages, pickLegacyPages } from "@/lib/menus/resolveStoreMenus";
import { replaceStoreMenuAtomic } from "@/lib/menus/menuService";
import { storeHasSale } from "@/lib/menus/saleCheck";
import { chooseSeedItems, seedItemsFromPages, type SeedItem } from "@/lib/menus/themeNavSeed";

export { seedItemsFromPages };

/** What the store shows today in this place, as menu items. Throws when the theme cannot be read. */
export async function loadSeedItems(admin: SupabaseClient, storeId: string, location: "header" | "footer"): Promise<SeedItem[]> {
  const pages = await loadLegacyFlaggedPages(admin, storeId);
  let themeCode: string | null = null;
  let sections: any[] = [];
  let products: any[] | null = null;
  let hasSale: boolean | null | undefined;
  let categories: Array<{ id: string; slug?: string | null; active?: boolean | null }> = [];

  // Only a place with no flagged page can be showing theme links.
  if (pickLegacyPages(pages, location).length === 0) {
    const { getStoreConfig } = await import("@/lib/stores/getStoreConfig");
    // A failed store read keeps the old behaviour here (no theme links), now that getStoreConfig throws on errors.
    const config = await getStoreConfig(admin, storeId).catch(() => null);
    themeCode = config?.themeConfig?.theme_code ?? null;
    sections = (config?.effectiveHomepageLayout as unknown as any[]) ?? [];
    if (themeCode === "beauty-klub") {
      const [productsRes, categoriesRes, saleAnswer] = await Promise.all([
        admin
          .from("products")
          .select("id, price, compare_at_price, category_id, product_categories(category_id), product_variants(price, compare_at_price, active)")
          .eq("store_id", storeId)
          .eq("active", true)
          .eq("visibility", "visible")
          .limit(200),
        admin.from("categories").select("id, slug, active").eq("store_id", storeId),
        storeHasSale(admin, storeId),
      ]);
      if (productsRes.error || categoriesRes.error) throw new Error("Could not read your products to start the menu.");
      products = (productsRes.data ?? []) as any[];
      hasSale = saleAnswer;
      categories = (categoriesRes.data ?? []) as typeof categories;
    }
  }
  return chooseSeedItems({ location, themeCode, pages, sections, products, hasSale, categories });
}

/**
 * Fill an empty Header/Footer menu with what the store shows today. Does nothing when the
 * menu already has links. Throws when the links could not be worked out or saved, so the
 * caller can undo the new menu and leave the store as it was.
 */
export async function seedMenuFromPageFlags(
  admin: SupabaseClient,
  opts: { storeId: string; menuId: string; location: string }
): Promise<number> {
  if (opts.location !== "header" && opts.location !== "footer") return 0;
  const { count } = await admin.from("store_menu_items").select("id", { count: "exact", head: true }).eq("menu_id", opts.menuId);
  if ((count ?? 0) > 0) return 0;
  const items = await loadSeedItems(admin, opts.storeId, opts.location);
  if (items.length === 0) return 0;
  const res = await replaceStoreMenuAtomic(admin, { storeId: opts.storeId, menuId: opts.menuId, items });
  if (!res.ok) throw new Error(res.error);
  return items.length;
}
