import type { SupabaseClient } from "@supabase/supabase-js";
import { mergeStallThemeCatalog, resolveStallThemeAccess, type StallThemeCatalogRow } from "./themeShop";

/**
 * A new stall owns nothing and is on Basic, so it may only start on a starter theme. Paid and Pro-only themes
 * are bought or earned later. Themes outside the shop catalogue are left to the other rules (admin exempt).
 * Returns an error message when the choice must be refused.
 */
export async function newStallThemeError(admin: SupabaseClient, themeCode: string): Promise<string | null> {
  const { data: rows } = await admin.from("stall_theme_catalog").select("theme_code, price_tier, included_in_plus, pro_only");
  const catalog = mergeStallThemeCatalog((rows ?? []) as StallThemeCatalogRow[]);
  if (!catalog[themeCode.toLowerCase()]) return null;
  const access = resolveStallThemeAccess({ tier: "basic", themeCode, catalog, owned: new Set() });
  if (access.allowed) return null;
  if (access.state === "unknown") {
    return "That theme is not available.";
  }
  return access.state === "pro_only"
    ? "That theme is only on Stall Pro. Start with a free theme and change it later."
    : "That theme has to be bought first. Start with a free theme and buy it in the theme shop.";
}
