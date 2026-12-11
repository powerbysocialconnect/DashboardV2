import type { ThemePlanRequirement } from "./plans";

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
