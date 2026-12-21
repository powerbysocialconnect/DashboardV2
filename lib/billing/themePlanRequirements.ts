import {
  DEFAULT_STALL_THEME_CATALOG,
  isCustomStallTheme,
  isVisibleInStallThemeShop,
} from "@/lib/stalls/themeShop";
import { getThemeAccess, type ThemeAccess, type ThemePlanRequirement } from "./plans";

/** One row of the `templates` table, reduced to what theme access needs. */
export interface TemplatePlanRow {
  name: string | null;
  required_subscription_plans: string[] | null;
}

/** "Beauty Klub" and "beauty-klub" both become "beautyklub". */
export function normaliseThemeKey(value: string | null | undefined): string {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

/**
 * Match `templates` rows to theme definitions by normalised name (theme code or theme name).
 * rows === null means the read failed: every theme gets { source: "error" }.
 */
export function buildThemePlanRequirements(
  rows: TemplatePlanRow[] | null,
  themes: Array<{ code: string; name?: string | null }>
): Record<string, ThemePlanRequirement> {
  const result: Record<string, ThemePlanRequirement> = {};
  if (rows === null) {
    for (const theme of themes) result[theme.code] = { source: "error" };
    return result;
  }

  const byKey = new Map<string, TemplatePlanRow>();
  for (const row of rows) {
    const key = normaliseThemeKey(row.name);
    if (key && !byKey.has(key)) byKey.set(key, row);
  }

  for (const theme of themes) {
    const row = byKey.get(normaliseThemeKey(theme.code)) ?? byKey.get(normaliseThemeKey(theme.name));
    result[theme.code] = row
      ? {
          source: "template",
          plans: Array.isArray(row.required_subscription_plans) ? row.required_subscription_plans : null,
        }
      : { source: "none" };
  }
  return result;
}

/** Anything with a Supabase-style `from()` (the service-role client in routes, a fake in tests). */
export interface TemplatesReader {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  from(table: string): any;
}

const CACHE_TTL_MS = 60_000;
let requirementsCache: { at: number; value: Record<string, ThemePlanRequirement> } | null = null;

/** Test hook: forget the cached templates read. */
export function resetThemePlanRequirementsCache(): void {
  requirementsCache = null;
}

/**
 * Plan requirement per theme code, read from templates.required_subscription_plans
 * (set by the founder on pixeocommerce.com) with the given client. Cached for
 * 60 seconds; a failed read is not cached and marks every theme { source: "error" }.
 */
export async function readThemePlanRequirements(
  client: TemplatesReader,
  themes: Array<{ code: string; name?: string | null }>
): Promise<Record<string, ThemePlanRequirement>> {
  if (requirementsCache && Date.now() - requirementsCache.at < CACHE_TTL_MS) {
    return requirementsCache.value;
  }
  try {
    const { data, error } = await client
      .from("templates")
      .select("name, required_subscription_plans");
    if (error || !Array.isArray(data)) return buildThemePlanRequirements(null, themes);
    const value = buildThemePlanRequirements(data as TemplatePlanRow[], themes);
    requirementsCache = { at: Date.now(), value };
    return value;
  } catch {
    return buildThemePlanRequirements(null, themes);
  }
}

/** Access to every theme for one plan: the one rule shared by the picker, the editor and both save routes. */
export function buildThemeAccessMap(
  planSlug: string | null | undefined,
  requirements: Record<string, ThemePlanRequirement>,
  themes: Array<{ code: string; websiteOnly?: boolean }>,
  currentThemeCode?: string | null,
  headless?: boolean,
  storeId?: string | null
): Record<string, ThemeAccess> {
  const map: Record<string, ThemeAccess> = {};
  const current = (currentThemeCode || "").toLowerCase().trim();
  for (const theme of themes) {
    const code = theme.code.toLowerCase().trim();
    if (isCustomStallTheme(code)) {
      const offer = DEFAULT_STALL_THEME_CATALOG[code];
      const allowed = isVisibleInStallThemeShop(offer, storeId) || (Boolean(current) && current === code);
      map[theme.code] = allowed
        ? { allowed: true, requiredPlan: null }
        : { allowed: false, requiredPlan: null };
      continue;
    }
    map[theme.code] = getThemeAccess(planSlug, theme.code, requirements[theme.code], theme.websiteOnly, currentThemeCode, headless);
  }
  return map;
}

/**
 * The editor's lock for one theme. Uses the server's access map when it has one,
 * else the same rule with only the built-in fallback.
 */
export function editorThemeAccess(
  themeAccess: Record<string, ThemeAccess> | null | undefined,
  planSlug: string | null | undefined,
  code: string,
  websiteOnly?: boolean,
  currentThemeCode?: string | null,
  headless?: boolean
): ThemeAccess {
  return themeAccess?.[code] ?? getThemeAccess(planSlug, code, undefined, websiteOnly, currentThemeCode, headless);
}
