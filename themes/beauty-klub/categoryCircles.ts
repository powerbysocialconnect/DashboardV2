/**
 * Category Circles: either the store's own categories ("Use my categories": name and picture come
 * from Categories, each circle opens that category) or the owner's own list. A store with no
 * categories yet shows the list, so the row is never empty by surprise.
 */
import { resolveImage } from "@/lib/commerce/productUtils";

export interface CircleItem {
  label: string;
  image: string;
  url: string;
  /** True for a circle built from a store category. */
  fromCategory?: boolean;
  /** Original index in the owner's custom `items` repeater (undefined for store categories). */
  sourceIndex?: number;
  /** First letter of the name, drawn when the circle has no picture. */
  initial: string;
}

type Cat = { id?: unknown; name?: unknown; slug?: unknown; image_url?: unknown };

/** First photo of any product in the category (used when the category has no picture of its own). */
function productPhoto(cat: Cat, products: any[] | null | undefined): string {
  const id = text(cat.id);
  if (!id || !Array.isArray(products)) return "";
  for (const p of products) {
    const inCat =
      p?.category_id === id ||
      (Array.isArray(p?.product_categories) && p.product_categories.some((pc: any) => pc?.category_id === id));
    if (!inCat) continue;
    const img = resolveImage(p);
    if (img) return img;
  }
  return "";
}

const initialOf = (label: string) => (label.trim().charAt(0) || "").toUpperCase();

export const CIRCLE_MAX = 10;

const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");

export function circleItems(
  source: unknown,
  ownItems: Array<Record<string, unknown>>,
  categories: Cat[] | null | undefined,
  products?: any[] | null
): CircleItem[] {
  const own = (Array.isArray(ownItems) ? ownItems : []).map((i, idx) => ({
    label: text(i?.label),
    image: text(i?.image),
    url: text(i?.url),
    initial: initialOf(text(i?.label)),
    sourceIndex: idx,
  }));
  // A circle with neither a name nor a picture would draw an empty disc: leave it out.
  const named = own.filter((i) => i.label || i.image);
  if (source === "custom") return named.slice(0, CIRCLE_MAX);
  const mine = (Array.isArray(categories) ? categories : [])
    .filter((c) => text(c?.name) && text(c?.slug))
    .map((c) => ({
      label: text(c.name),
      image: text(c.image_url) || productPhoto(c, products),
      initial: initialOf(text(c.name)),
      url: `/collections/${text(c.slug)}`,
      fromCategory: true,
    }));
  return (mine.length > 0 ? mine : named).slice(0, CIRCLE_MAX);
}
