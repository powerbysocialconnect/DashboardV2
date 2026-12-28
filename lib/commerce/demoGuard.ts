/**
 * Server-side safeguards for seeded theme demo items (`is_demo = true`).
 *
 * Rules:
 * - Visitors see demo items normally on the storefront, but can NEVER pay for them
 *   or submit offers on them (enforced on the server in every payment/offer path).
 * - Demo items become normal sellable owner products (`is_demo = false`,
 *   `demo_seed_key = null`) as soon as the owner saves a change to any core
 *   product detail (name, price, description, or images).
 */

export const DEMO_ITEM_PURCHASE_ERROR = "This is a sample item. It cannot be bought right now.";
export const DEMO_ITEM_ERROR_CODE = "DEMO_ITEM_NOT_FOR_SALE";

export function hasDemoItem(rows: ReadonlyArray<{ is_demo?: boolean | null } | null | undefined>): boolean {
  return rows.some((row) => row?.is_demo === true);
}

function normStr(value: unknown): string {
  return String(value ?? "").trim();
}

function normNum(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

function normImages(imageUrl: unknown, imageUrls: unknown): string[] {
  const list: string[] = [];
  if (Array.isArray(imageUrls)) {
    for (const u of imageUrls) {
      const s = normStr(u);
      if (s && !list.includes(s)) list.push(s);
    }
  }
  const single = normStr(imageUrl);
  if (single && !list.includes(single)) list.unshift(single);
  return list;
}

export interface DemoEditableProductFields {
  name?: unknown;
  price?: unknown;
  description?: unknown;
  image_url?: unknown;
  image_urls?: unknown;
  stock?: unknown;
  category_id?: unknown;
  sizes?: unknown;
  colors?: unknown;
  variants?: unknown;
  size_label?: unknown;
  condition?: unknown;
  postage_price?: unknown;
}

function normJson(value: unknown): string {
  if (value === null || value === undefined) return "";
  try {
    return JSON.stringify(value);
  } catch {
    return "";
  }
}

/**
 * Clear trigger for converting a seeded demo product into a sellable owner product:
 * returns true when the owner changed any product detail (name, price, description,
 * images, stock, category, sizes/colors/variants, size label, condition, or postage).
 * Opening and saving without editing any field keeps it as a sample item.
 */
export function shouldClearDemoFlag(
  existing: DemoEditableProductFields,
  next: DemoEditableProductFields
): boolean {
  if (next.name !== undefined && normStr(next.name) !== normStr(existing.name)) return true;
  if (next.price !== undefined && normNum(next.price) !== normNum(existing.price)) return true;
  if (next.description !== undefined && normStr(next.description) !== normStr(existing.description)) return true;
  if (next.image_url !== undefined || next.image_urls !== undefined) {
    const prevImgs = normImages(existing.image_url, existing.image_urls);
    const nextImgs = normImages(
      next.image_url !== undefined ? next.image_url : existing.image_url,
      next.image_urls !== undefined ? next.image_urls : existing.image_urls
    );
    if (JSON.stringify(prevImgs) !== JSON.stringify(nextImgs)) return true;
  }
  if (next.stock !== undefined && normNum(next.stock) !== normNum(existing.stock)) return true;
  if (next.category_id !== undefined && normStr(next.category_id) !== normStr(existing.category_id)) return true;
  if (next.size_label !== undefined && normStr(next.size_label) !== normStr(existing.size_label)) return true;
  if (next.condition !== undefined && normStr(next.condition) !== normStr(existing.condition)) return true;
  if (next.postage_price !== undefined && normNum(next.postage_price) !== normNum(existing.postage_price)) return true;
  if (next.sizes !== undefined && normJson(next.sizes) !== normJson(existing.sizes)) return true;
  if (next.colors !== undefined && normJson(next.colors) !== normJson(existing.colors)) return true;
  if (next.variants !== undefined && normJson(next.variants) !== normJson(existing.variants)) return true;
  return false;
}
