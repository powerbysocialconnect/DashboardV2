import { str } from "@/components/themes/shop-kit/shared";

/** Products for a collection row: latest (with offset), a category, or hand-picked in order. */
export function pickProducts(
  products: any[],
  opts: { source?: unknown; categoryId?: unknown; productIds?: unknown; offset?: unknown; limit?: unknown }
): any[] {
  const all = Array.isArray(products) ? products : [];
  const limit = Math.min(Math.max(Number(opts.limit) || 4, 1), 24);
  const source = str(opts.source, "latest");
  const ids = Array.isArray(opts.productIds) ? (opts.productIds as unknown[]).filter((id): id is string => typeof id === "string") : [];
  if (source === "manual") {
    const byId = new Map(all.map((p) => [String(p.id), p]));
    return ids.map((id) => byId.get(id)).filter(Boolean).slice(0, limit);
  }
  const categoryId = str(opts.categoryId);
  if (source === "category") {
    if (!categoryId) return [];
    return all
      .filter((p) => p.category_id === categoryId || (Array.isArray(p.product_categories) && p.product_categories.some((pc: any) => pc?.category_id === categoryId)))
      .slice(0, limit);
  }
  const offset = Math.max(0, Number(opts.offset) || 0);
  return all.slice(offset, offset + limit);
}

/** A real markdown percentage for the tag, or 0. */
export function salePercent(price: number, was?: number | null): number {
  if (!was || was <= price) return 0;
  return Math.round(((was - price) / was) * 100);
}
