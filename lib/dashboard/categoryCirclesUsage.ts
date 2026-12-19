import type { ThemeDefinition } from "@/lib/themes/types";

/**
 * True when the store's home page shows its own categories in a "Category Circles" row,
 * so the Categories screen can say "Used in: Homepage Category Circles".
 * A theme without such a section (or with "My own list" chosen, or the section turned off) is false.
 */
export function usesCategoriesInCircles(
  themeDef: Pick<ThemeDefinition, "editableSections"> | null | undefined,
  rawThemeSettings: Record<string, unknown> | null | undefined
): boolean {
  const section = themeDef?.editableSections?.find((s) => /category_circles$/.test(s.type) || s.id === "category_circles");
  if (!section) return false;
  const stored = (rawThemeSettings?.sections as Record<string, Record<string, unknown>> | undefined)?.[section.id] ?? {};
  const enabled = stored.enabled ?? (section as { defaultEnabled?: boolean }).defaultEnabled ?? true;
  if (enabled === false) return false;
  const field = section.fields.find((f) => f.key === "source");
  if (!field) return false;
  const source = stored.source ?? field.defaultValue;
  return source === "categories";
}
