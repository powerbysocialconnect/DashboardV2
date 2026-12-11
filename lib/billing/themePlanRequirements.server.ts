import "server-only";
import { createAdminClient } from "@/lib/supabase/server";
import { getAllThemes } from "@/lib/themes/registry";
import { getThemeAccess, type ThemeAccess, type ThemePlanRequirement } from "./plans";
import { buildThemePlanRequirements, type TemplatePlanRow } from "./themePlanRequirements";

const CACHE_TTL_MS = 60_000;
let cache: { at: number; value: Record<string, ThemePlanRequirement> } | null = null;

/**
 * Plan requirement per theme code, read from templates.required_subscription_plans
 * (set by the founder on pixeocommerce.com). Cached for 60 seconds; a failed read
 * is not cached and marks every theme { source: "error" }.
 */
export async function loadThemePlanRequirements(): Promise<Record<string, ThemePlanRequirement>> {
  if (cache && Date.now() - cache.at < CACHE_TTL_MS) return cache.value;
  const themes = getAllThemes();
  try {
    const { data, error } = await createAdminClient()
      .from("templates")
      .select("name, required_subscription_plans");
    if (error || !Array.isArray(data)) return buildThemePlanRequirements(null, themes);
    const value = buildThemePlanRequirements(data as TemplatePlanRow[], themes);
    cache = { at: Date.now(), value };
    return value;
  } catch {
    return buildThemePlanRequirements(null, themes);
  }
}

/** Access to every installed theme for one plan, using the same rule as the save route. */
export async function loadThemeAccessMap(planSlug: string | null | undefined): Promise<Record<string, ThemeAccess>> {
  const requirements = await loadThemePlanRequirements();
  const map: Record<string, ThemeAccess> = {};
  for (const theme of getAllThemes()) {
    map[theme.code] = getThemeAccess(planSlug, theme.code, requirements[theme.code]);
  }
  return map;
}
