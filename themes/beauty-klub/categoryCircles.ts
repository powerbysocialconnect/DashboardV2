/**
 * Category Circles: either the store's own categories ("Use my categories": name and picture come
 * from Categories, each circle opens that category) or the owner's own list. A store with no
 * categories yet shows the list, so the row is never empty by surprise.
 */
import { resolveImage } from "@/lib/commerce/productUtils";
import {
  categoryStatus,
  resolveCategoryTile,
  type PickerCategory,
  type PickerProductLike,
} from "@/lib/themes/catalogPicker";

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

type Cat = {
  id?: unknown;
  name?: unknown;
  slug?: unknown;
  image_url?: unknown;
  active?: boolean | null;
  product_count?: number | null;
};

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

function toPickerCategories(categories: Cat[] | null | undefined): PickerCategory[] {
  if (!Array.isArray(categories)) return [];
  return categories
    .filter((c) => Boolean(text(c?.id)))
    .map((c) => ({
      id: text(c.id),
      name: text(c.name),
      slug: text(c.slug) || null,
      image_url: text(c.image_url) || null,
      active: c.active,
      product_count: typeof c.product_count === "number" ? c.product_count : undefined,
    }));
}

export function circleItems(
  source: unknown,
  ownItems: Array<Record<string, unknown>>,
  categories: Cat[] | null | undefined,
  products?: any[] | null,
  isPreview = false
): CircleItem[] {
  const pickerCats = toPickerCategories(categories);
  const pickerProducts = Array.isArray(products) ? (products as PickerProductLike[]) : undefined;

  const own: CircleItem[] = [];
  for (let idx = 0; idx < (Array.isArray(ownItems) ? ownItems.length : 0); idx++) {
    const i = ownItems[idx];
    const catId = text(i?.categoryId);
    if (catId) {
      const resolved = resolveCategoryTile(
        {
          categoryId: catId,
          title: text(i?.label),
          image: text(i?.image),
          link: text(i?.url),
        },
        pickerCats,
        { isPreview, products: pickerProducts }
      );
      if (!resolved) continue;
      own.push({
        label: resolved.title,
        image: resolved.image,
        url: resolved.link,
        initial: initialOf(resolved.title),
        sourceIndex: idx,
      });
      continue;
    }
    const label = text(i?.label);
    const image = text(i?.image);
    const url = text(i?.url);
    if (!label && !image) continue;
    own.push({
      label,
      image,
      url,
      initial: initialOf(label),
      sourceIndex: idx,
    });
  }

  if (source === "custom") return own.slice(0, CIRCLE_MAX);

  const mine = (Array.isArray(categories) ? categories : [])
    .filter((c) => {
      if (!text(c?.name) || !text(c?.slug)) return false;
      if (c.active === false) return false;
      if (!isPreview && text(c.id) && typeof c.product_count === "number") {
        return categoryStatus(text(c.id), pickerCats, { products: pickerProducts }) === "active";
      }
      return true;
    })
    .map((c) => ({
      label: text(c.name),
      image: text(c.image_url) || productPhoto(c, products),
      initial: initialOf(text(c.name)),
      url: `/collections/${text(c.slug)}`,
      fromCategory: true,
    }));
  return (mine.length > 0 ? mine : own).slice(0, CIRCLE_MAX);
}
