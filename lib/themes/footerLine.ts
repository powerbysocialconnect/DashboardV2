/** The neutral line under the brand name in the footer: the same in the demo and on a new store. */
export const SAMPLE_FOOTER_LINE = "A small collection, chosen with care.";

/** The owner's own footer words, then the store's saved description, then the sample line while it is untouched. */
export function footerLine(saved: unknown, storeDescription: unknown): string {
  const own = typeof saved === "string" ? saved.trim() : "";
  const fromStore = typeof storeDescription === "string" ? storeDescription.trim() : "";
  return own && own !== SAMPLE_FOOTER_LINE ? own : fromStore || own;
}
