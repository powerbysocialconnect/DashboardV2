/**
 * Decides which product-picker fields the theme editor shows for a section.
 *
 * Themes name the "where do products come from" control differently. The shared
 * featured-products builder uses `sourceType`; Beauty Klub's shelves use `source`.
 * Both use the values "latest", "category" and "manual", and the storefront reads
 * the same key the editor shows, so the editor must read whichever key the section
 * actually declares.
 */

type FieldLike = { key: string; defaultValue?: unknown };

const SOURCE_KEYS = ["sourceType", "source"] as const;

/** The section's product-source key, or null when the section has no such control. */
export function productSourceKey(fields: FieldLike[]): (typeof SOURCE_KEYS)[number] | null {
  for (const key of SOURCE_KEYS) {
    if (fields.some((f) => f.key === key)) return key;
  }
  return null;
}

/** The current source value, falling back to the field default and then to "latest". */
export function productSourceType(fields: FieldLike[], values: Record<string, unknown>): string {
  const key = productSourceKey(fields);
  if (!key) return "latest";
  const field = fields.find((f) => f.key === key);
  const raw = values[key] ?? field?.defaultValue;
  return typeof raw === "string" && raw ? raw : "latest";
}

/**
 * Whether a field is shown in the editor. Only the two product-picker fields are gated:
 * the collection picker (`categoryId`) and the hand-picked list (`productIds`).
 * Every other field is always shown.
 */
export function isSectionFieldVisible(
  fields: FieldLike[],
  values: Record<string, unknown>,
  fieldKey: string
): boolean {
  if (fieldKey !== "categoryId" && fieldKey !== "productIds") return true;
  const sourceType = productSourceType(fields, values);
  if (fieldKey === "categoryId") return sourceType === "category" || sourceType === "manual";
  return sourceType === "manual";
}
