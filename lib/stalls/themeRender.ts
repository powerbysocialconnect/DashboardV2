import type { SupabaseClient } from "@supabase/supabase-js";
import { getStallPlanTier, isStallStore } from "./plans";
import { loadOwnedThemeCodes } from "./stallBilling";
import { mergeStallThemeCatalog, resolveStallThemeAccess, type StallThemeCatalogRow } from "./themeShop";

export const STALL_FALLBACK_THEME = "replay-rack";

/**
 * Which theme shoppers see. A paid theme the stall no longer has a right to (its purchase was refunded or
 * disputed) shows the starter theme instead. The saved design is not touched, so buying the theme again
 * brings it back. Plus and Pro write their included themes down as purchases, so those are kept after a
 * plan ends. Pro-only themes and unknown themes are left as they are.
 */
export async function stallRenderThemeCode(
  admin: SupabaseClient,
  store: { id: string; lane?: string | null; current_plan_name?: string | null },
  themeCode: string
): Promise<string> {
  if (!isStallStore(store)) return themeCode;
  const { data: rows } = await admin.from("stall_theme_catalog").select("theme_code, price_tier, included_in_plus, pro_only");
  const catalog = mergeStallThemeCatalog((rows ?? []) as StallThemeCatalogRow[]);
  const offer = catalog[themeCode.toLowerCase()];
  if (!offer || offer.kind !== "paid") return themeCode;
  const owned = await loadOwnedThemeCodes(admin, store.id);
  const access = resolveStallThemeAccess({ tier: getStallPlanTier(store.current_plan_name), themeCode, catalog, owned });
  return access.allowed ? themeCode : STALL_FALLBACK_THEME;
}
