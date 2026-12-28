import type { SupabaseClient } from "@supabase/supabase-js";
import { getStallPlanTier, isStallStore, readStallUpgrade } from "./plans";
import { loadOwnedThemeCodes } from "./stallBilling";
import { mergeStallThemeCatalog, resolveStallThemeAccess, type StallThemeCatalogRow } from "./themeShop";

export type StallThemeGateResult =
  | { handled: false }
  | { handled: true; allowed: true }
  | {
      handled: true;
      allowed: false;
      body: { error: string; requiresUpgrade: boolean; requiredPlan?: string; buyable: boolean; code: string };
    };

/**
 * The server gate for choosing a theme on a stall. `handled: false` means "not a stall theme choice":
 * the normal Store theme rules then apply (and still refuse a Store theme on a stall).
 */
export async function stallThemeGate(
  admin: SupabaseClient,
  store: { id: string; lane?: string | null; current_plan_name?: string | null; stall_upgrade?: unknown },
  themeCode: string,
  currentCode?: string | null
): Promise<StallThemeGateResult> {
  // A store that was a stall keeps the design it had and the ones it bought. Nothing else opens to it:
  // any other stall theme falls to the Store rules, which refuse it.
  const upgraded = readStallUpgrade(store);
  if (upgraded) {
    const code = themeCode.toLowerCase().trim();
    if (code === upgraded.theme) return { handled: true, allowed: true };
    return (await loadOwnedThemeCodes(admin, store.id)).has(code) ? { handled: true, allowed: true } : { handled: false };
  }
  if (!isStallStore(store)) return { handled: false };
  const { data: rows } = await admin.from("stall_theme_catalog").select("theme_code, price_tier, included_in_plus, pro_only");
  const catalog = mergeStallThemeCatalog((rows ?? []) as StallThemeCatalogRow[]);
  if (!catalog[themeCode.toLowerCase()]) return { handled: false };
  const owned = await loadOwnedThemeCodes(admin, store.id);
  const access = resolveStallThemeAccess({
    tier: getStallPlanTier(store.current_plan_name),
    themeCode,
    catalog,
    owned,
    currentCode,
    storeId: store.id,
  });
  if (access.allowed) return { handled: true, allowed: true };
  if (access.state === "unknown") {
    return {
      handled: true,
      allowed: false,
      body: {
        error: "Theme not found.",
        requiresUpgrade: false,
        buyable: false,
        code: "THEME_NOT_AVAILABLE",
      },
    };
  }
  if (access.state === "pro_only") {
    return {
      handled: true,
      allowed: false,
      body: {
        error: "This theme is only on Stall Pro.",
        requiresUpgrade: true,
        requiredPlan: "Stall Pro",
        buyable: false,
        code: "PRO_ONLY",
      },
    };
  }
  return {
    handled: true,
    allowed: false,
    body: {
      error: access.freeOn
        ? `Buy this theme once, or get it free on Stall ${access.freeOn}.`
        : "Buy this theme to use it.",
      requiresUpgrade: false,
      buyable: true,
      code: "THEME_NOT_OWNED",
    },
  };
}
