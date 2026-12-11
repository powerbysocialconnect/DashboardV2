/**
 * Category Circles: either the store's own categories ("Use my categories": name and picture come
 * from Categories, each circle opens that category) or the owner's own list. A store with no
 * categories yet shows the list, so the row is never empty by surprise.
 */
export interface CircleItem {
  label: string;
  image: string;
  url: string;
  /** True for a circle built from a store category. */
  fromCategory?: boolean;
}

export const CIRCLE_MAX = 10;

const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");

export function circleItems(
  source: unknown,
  ownItems: Array<Record<string, unknown>>,
  categories: Array<{ name?: unknown; slug?: unknown; image_url?: unknown }> | null | undefined
): CircleItem[] {
  const own = (Array.isArray(ownItems) ? ownItems : []).map((i) => ({
    label: text(i?.label),
    image: text(i?.image),
    url: text(i?.url),
  }));
  if (source === "custom") return own.slice(0, CIRCLE_MAX);
  const mine = (Array.isArray(categories) ? categories : [])
    .filter((c) => text(c?.name) && text(c?.slug))
    .map((c) => ({
      label: text(c.name),
      image: text(c.image_url),
      url: `/collections/${text(c.slug)}`,
      fromCategory: true,
    }));
  return (mine.length > 0 ? mine : own).slice(0, CIRCLE_MAX);
}
