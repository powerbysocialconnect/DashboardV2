import type { ThemeSectionDefinition } from "@/lib/themes/types";

export const SAMPLE_CIRCLES_NOTICE = "These are sample circles.";

/**
 * "Use my categories" with no categories draws the theme's sample circles. The editor says so
 * (and where to add categories) instead of leaving the owner to guess.
 * Only true once the store's categories have really loaded and there are none.
 */
export function showSampleCirclesNotice(
  section: Pick<ThemeSectionDefinition, "id" | "type" | "fields">,
  values: Record<string, unknown>,
  fieldKey: string,
  categoriesLoaded: boolean,
  categoryCount: number
): boolean {
  if (!categoriesLoaded || categoryCount > 0) return false;
  if (!(/category_circles$/.test(section.type) || section.id === "category_circles")) return false;
  if (fieldKey !== "source") return false;
  const field = section.fields.find((f) => f.key === "source");
  if (!field) return false;
  const source = values.source ?? field.defaultValue;
  return source === "categories" && values.enabled !== false;
}
