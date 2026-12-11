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
 * The source values each source-dependent field applies to. The storefront ignores a field
 * outside its values, so the editor hides it there:
 * - `categoryId` ("Only show products from", a collection) applies to "category" only;
 * - `productIds` (hand-picked list) applies to "manual" only;
 * - `offset` ("Skip the first N products") applies to "latest" only.
 */
const SOURCE_GATES: Record<string, readonly string[]> = {
  categoryId: ["category"],
  productIds: ["manual"],
  offset: ["latest"],
};

/**
 * Whether a field is shown in the editor. Gated fields show only for their source values.
 * A section with no source control shows every field, and every other field is always shown.
 */
export function isSectionFieldVisible(
  fields: FieldLike[],
  values: Record<string, unknown>,
  fieldKey: string
): boolean {
  const gate = SOURCE_GATES[fieldKey];
  if (!gate) return true;
  if (productSourceKey(fields) === null) return true;
  return gate.includes(productSourceType(fields, values));
}
