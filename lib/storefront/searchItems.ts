import { productPath } from "@/lib/products/handle";
import { resolveImage, resolvePrice, resolveCompareAtPrice } from "@/lib/commerce/productUtils";

export interface SearchPanelItem {
  id: string;
  name: string;
  href: string;
  image: string;
  /** What the shopper pays now (sale price when a sale is running). */
  price: number;
  compareAt: number | null;
}

export interface SearchCategoryLink {
  id: string;
  name: string;
  href: string;
}

/** One search result as the panels show it. The price is the same one the card and checkout use. */
export function toSearchItem(p: any, link: (path: string) => string, now: Date = new Date()): SearchPanelItem {
  const price = resolvePrice(p, undefined, now);
  const was = resolveCompareAtPrice(p, undefined, now);
  return {
    id: String(p.id),
    name: String(p.name || ""),
    href: link(productPath(p)),
    image: resolveImage(p),
    price,
    compareAt: was && was > price ? was : null,
  };
}

/** Up to `max` of the store's own categories that have at least one product, in store order. */
export function searchCategoryLinks(categories: any[] | undefined, products: any[] | undefined, link: (path: string) => string, max = 6): SearchCategoryLink[] {
  const used = new Set<string>();
  for (const p of products || []) {
    if (p?.category_id) used.add(String(p.category_id));
    for (const pc of p?.product_categories || []) if (pc?.category_id) used.add(String(pc.category_id));
  }
  return (categories || [])
    .filter((c: any) => c && c.slug && c.name && used.has(String(c.id)) && c.is_active !== false)
    .slice(0, max)
    .map((c: any) => ({ id: String(c.id), name: String(c.name), href: link(`/collections/${c.slug}`) }));
}
