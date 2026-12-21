import "server-only";
import { createAdminClient } from "@/lib/supabase/server";
import { getAllThemes } from "@/lib/themes/registry";
import type { ThemeAccess, ThemePlanRequirement } from "./plans";
import { buildThemeAccessMap, readThemePlanRequirements } from "./themePlanRequirements";

/**
 * Plan requirement per theme code, read from templates.required_subscription_plans
 * (set by the founder on pixeocommerce.com). Cached for 60 seconds; a failed read
 * is not cached and marks every theme { source: "error" }.
 */
export async function loadThemePlanRequirements(): Promise<Record<string, ThemePlanRequirement>> {
  return readThemePlanRequirements(createAdminClient(), getAllThemes());
}

/** Access to every installed theme for one plan, using the same rule as the save routes. */
export async function loadThemeAccessMap(
  planSlug: string | null | undefined,
  currentThemeCode?: string | null,
  headless?: boolean,
  storeId?: string | null
): Promise<Record<string, ThemeAccess>> {
  return buildThemeAccessMap(planSlug, await loadThemePlanRequirements(), getAllThemes(), currentThemeCode, headless, storeId);
}
