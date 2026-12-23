/**
 * Pure helpers shared by Lacelle sections and unit tests.
 */
import { isProductSoldOut } from "@/lib/commerce/productUtils";
import {
  resolveCategoryTile,
  resolvePickedProducts,
  type CategoryTileInput,
  type PickerCategory,
  type ResolvedCategoryTile,
} from "@/lib/themes/catalogPicker";

export interface PairedCategoryTile<TRaw extends CategoryTileInput = CategoryTileInput> {
  raw: TRaw;
  tile: ResolvedCategoryTile;
}

/**
 * Resolves each tile while keeping it paired with its own raw config entry, so
 * dropping a removed, hidden, or empty category never shifts labels or alt text
 * onto a later tile.
 */
export function pairResolvedCategoryTiles<TRaw extends CategoryTileInput>(
  rawTiles: readonly TRaw[],
  categories: readonly PickerCategory[],
  opts: { isPreview: boolean; products?: readonly any[] }
): PairedCategoryTile<TRaw>[] {
  const out: PairedCategoryTile<TRaw>[] = [];
  for (let i = 0; i < rawTiles.length; i++) {
    const raw = rawTiles[i];
    const resolved = resolveCategoryTile(raw, categories, {
      isPreview: opts.isPreview,
      products: opts.products,
    });
    if (resolved) out.push({ raw, tile: resolved });
  }
  return out;
}

/**
 * Filters products for the Lacelle homepage shelf, using `isProductSoldOut` so
 * variant-level stock is checked accurately.
 */
export function selectLacelleShelfProducts(opts: {
  products: readonly any[];
  pickedIds: readonly string[];
  categoryId: string;
  hideSoldOut: boolean;
  isPreview: boolean;
  limit: number;
}): any[] {
  const { products, pickedIds, categoryId, hideSoldOut, isPreview, limit } = opts;
  const max = Math.max(1, limit || 4);
  if (pickedIds.length > 0) {
    return resolvePickedProducts([...pickedIds], [...products], { isPreview, hideSoldOut }).items.slice(0, max);
  }
  return products
    .filter((p: any) => {
      if (categoryId && p.category_id !== categoryId) return false;
      if (hideSoldOut && isProductSoldOut(p)) return false;
      return true;
    })
    .slice(0, max);
}
