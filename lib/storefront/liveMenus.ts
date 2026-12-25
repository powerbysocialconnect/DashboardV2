import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { getStoreConfig } from "@/lib/stores/getStoreConfig";
import type { loadResolvedStoreMenus } from "@/lib/menus/resolveStoreMenus";
import { storeHasSale } from "@/lib/menus/saleCheck";
import { buildLiveLinkContext, linksToSalePage, markDeadLinks } from "@/lib/menus/deadLinks";
import { bookingsLiveFromSettings } from "@/lib/bookings/live";
import { getThemeByCode } from "@/lib/themes/registry";
import { isSiteModeStore } from "@/lib/themes/siteMode";

type StoreConfig = NonNullable<Awaited<ReturnType<typeof getStoreConfig>>>;
type ResolvedMenus = Awaited<ReturnType<typeof loadResolvedStoreMenus>>;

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
  const isWebsite =
    Boolean(getThemeByCode(config.themeConfig?.theme_code ?? "")?.websiteOnly) ||
    isSiteModeStore(config.store as unknown as Record<string, unknown>);
  const liveCtx = buildLiveLinkContext({
    themeCode: config.themeConfig?.theme_code ?? null,
    sections: (config.effectiveHomepageLayout as unknown as any[]) ?? [],
    products,
    hasSale,
    bookingsLive: isWebsite
      ? bookingsLiveFromSettings(config.effectiveThemeSettings as unknown as Record<string, unknown>)
      : null,
  });
  const live = (items: ResolvedMenus["header"]) => markDeadLinks(items, liveCtx, { promote: true });
  return {
    ...resolvedMenus,
    header: live(resolvedMenus.header),
    footer: resolvedMenus.footer.map((m) => ({ ...m, items: live(m.items) })),
  };
}
