import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { getStoreConfig } from "@/lib/stores/getStoreConfig";
import type { loadResolvedStoreMenus } from "@/lib/menus/resolveStoreMenus";
import { storeHasSale } from "@/lib/menus/saleCheck";
import { buildLiveLinkContext, linksToSalePage, markDeadLinks } from "@/lib/menus/deadLinks";

type StoreConfig = NonNullable<Awaited<ReturnType<typeof getStoreConfig>>>;
type ResolvedMenus = Awaited<ReturnType<typeof loadResolvedStoreMenus>>;

/**
 * Beauty Klub home-section jumps only render when their product shelf has products. The shell
 * does not load the catalog, so this asks for at most one product per shelf (or per manual pick)
 * and returns those rows as a small list for the same shelf check the full storefront uses.
 */
export async function beautyKlubShelfProbe(
  supabase: SupabaseClient,
  storeId: string,
  sections: any[]
): Promise<any[]> {
  const probe: any[] = [];
  const base = () =>
    supabase.from("products").select("id, category_id, product_categories(category_id)").eq("store_id", storeId).eq("active", true).eq("visibility", "visible");
  for (const s of Array.isArray(sections) ? sections : []) {
    if (!s || s.type !== "bk_product_shelf" || s.enabled === false) continue;
    if (s.source === "manual" && Array.isArray(s.productIds) && s.productIds.length > 0) {
      const { data } = await base().in("id", s.productIds.filter((id: unknown) => typeof id === "string")).limit(s.productIds.length);
      probe.push(...(data || []));
    } else if (s.source === "category" && s.categoryId) {
      const { data } = await supabase
        .from("products")
        .select("id, category_id, product_categories!inner(category_id)")
        .eq("store_id", storeId).eq("active", true).eq("visibility", "visible")
        .eq("product_categories.category_id", s.categoryId)
        .limit(1);
      probe.push(...(data || []));
    } else {
      const { data } = await base().order("created_at", { ascending: false }).limit(1);
      probe.push(...(data || []));
    }
  }
  return probe;
}

/**
 * Hides saved Sale links and home-section jumps that now lead nowhere (the Menus page says why).
 * Used by the full storefront and by the shell (cart, checkout), so both show the same menus.
 * Pass `products` when the caller has them; null keeps anchor links, since they cannot be checked.
 */
export async function applyLiveMenuLinks(
  supabase: SupabaseClient,
  config: StoreConfig,
  resolvedMenus: ResolvedMenus,
  products: any[] | null
): Promise<ResolvedMenus> {
  // The sale answer comes from a query over ALL products (the list may be only the newest 200),
  // and is only asked when a saved link actually points at the sale page.
  const hasSale = [resolvedMenus.header, ...resolvedMenus.footer.map((m) => m.items)].some(linksToSalePage)
    ? await storeHasSale(supabase, config.store.id)
    : undefined;
  const liveCtx = buildLiveLinkContext({
    themeCode: config.themeConfig?.theme_code ?? null,
    sections: (config.effectiveHomepageLayout as unknown as any[]) ?? [],
    products,
    hasSale,
  });
  const live = (items: ResolvedMenus["header"]) => markDeadLinks(items, liveCtx, { promote: true });
  return {
    ...resolvedMenus,
    header: live(resolvedMenus.header),
    footer: resolvedMenus.footer.map((m) => ({ ...m, items: live(m.items) })),
  };
}
