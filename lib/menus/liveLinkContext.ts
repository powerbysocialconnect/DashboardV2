import type { SupabaseClient } from "@supabase/supabase-js";
import { storeHasSale } from "@/lib/menus/saleCheck";
import { buildLiveLinkContext, type LiveLinkContext } from "@/lib/menus/deadLinks";
import { bookingsLiveFromSettings } from "@/lib/bookings/live";
import { getThemeByCode } from "@/lib/themes/registry";
import { isSiteModeStore } from "@/lib/themes/siteMode";

/** For the Menus page: what the live store has right now (sale products, home sections). Unknown on any read problem, so nothing is flagged by mistake. */
export async function loadLiveLinkContext(admin: SupabaseClient, storeId: string): Promise<LiveLinkContext> {
  try {
    const { getStoreConfig } = await import("@/lib/stores/getStoreConfig");
    const [config, productsRes, hasSale] = await Promise.all([
      getStoreConfig(admin, storeId),
      admin
        .from("products")
        .select("id, price, compare_at_price, category_id, product_categories(category_id), product_variants(price, compare_at_price, active)")
        .eq("store_id", storeId)
        .eq("active", true)
        .eq("visibility", "visible")
        .limit(200),
      storeHasSale(admin, storeId),
    ]);
    if (!config || productsRes.error) return { anchors: null, hasSale: null, bookingsLive: null };
    const isWebsite =
      Boolean(getThemeByCode(config.themeConfig?.theme_code ?? "")?.websiteOnly) ||
      isSiteModeStore(config.store as unknown as Record<string, unknown>);
    return buildLiveLinkContext({
      themeCode: config.themeConfig?.theme_code ?? null,
      sections: (config.effectiveHomepageLayout as unknown as any[]) ?? [],
      products: (productsRes.data ?? []) as any[],
      hasSale,
      bookingsLive: isWebsite
        ? bookingsLiveFromSettings(config.effectiveThemeSettings as unknown as Record<string, unknown>)
        : null,
    });
  } catch {
    return { anchors: null, hasSale: null, bookingsLive: null };
  }
}
