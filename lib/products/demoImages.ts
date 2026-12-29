/**
 * Some demos show another photo on the card, in the range row or in the bag than on the product page.
 * Sample products keep those in `custom_content.demo_images`. They are used only while the product is
 * still an untouched sample: once the owner edits it (`is_demo` cleared), the owner's photos count.
 */
const KEYS = ["card_image", "range_image", "bag_image", "pairs_image"] as const;

/** `{ demo_images: {...} }` from a demo product's extras, or `{}` when it has none. */
export function demoImagesFrom(extra: Record<string, unknown>): { demo_images?: Record<string, string> } {
  const images: Record<string, string> = {};
  for (const key of KEYS) {
    const value = extra[key];
    if (typeof value === "string" && value.trim()) images[key] = value;
  }
  return Object.keys(images).length > 0 ? { demo_images: images } : {};
}

/** Puts the demo's card photos on an untouched sample product; every other product is returned as it is. */
export function withDemoImages<T>(product: T): T {
  const row = product as { is_demo?: unknown; custom_content?: { demo_images?: Record<string, unknown> } | null } | null;
  const images = row?.custom_content?.demo_images;
  if (!row || row.is_demo !== true || !images || typeof images !== "object") return product;
  const out: Record<string, unknown> = { ...(product as Record<string, unknown>) };
  for (const key of KEYS) if (typeof images[key] === "string") out[key] = images[key];
  return out as T;
}
