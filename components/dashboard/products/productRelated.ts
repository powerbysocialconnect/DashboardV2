/**
 * What the product editor saves next to the products row: options, tabs, cost, categories and page content.
 * Read the same way before and after an edit, so a sample only becomes the owner's own when something changed.
 */
import { z } from "zod";
import { shouldClearDemoFlag } from "@/lib/commerce/demoGuard";
import { fromProductRow, toProductColumns, type ProductFields } from "@/lib/products/productFields";
import { shippingFromRow } from "./ProductFieldsCards";
import { EMPTY_VARIANTS, toSavePayload, type VariantsState } from "./variantsData";
import { EMPTY_PRODUCT_TABS, toOverrides, type ProductTabsState } from "./productTabsData";

export interface ProductRelated {
  variants: VariantsState;
  tabs: ProductTabsState;
  enabledTabKeys: string[];
  cost: number | null;
  categoryIds: string[];
  content: unknown;
}

export const NOTHING_RELATED: Omit<ProductRelated, "enabledTabKeys" | "content"> = {
  variants: EMPTY_VARIANTS,
  tabs: EMPTY_PRODUCT_TABS,
  cost: null,
  categoryIds: [],
};

export function relatedToProduct({ variants, tabs, enabledTabKeys, cost, categoryIds, content }: ProductRelated) {
  const saved = toSavePayload(variants);
  return {
    groups: saved.groups.map(({ id: _id, ...group }) => group),
    // A typed variant cost is always an edit: the saved cost is not part of the payload.
    variants: saved.variants.map(({ id: _id, ...variant }) => variant),
    tabs: toOverrides(tabs, enabledTabKeys),
    cost: cost === null ? null : Number(cost),
    categories: [...categoryIds].sort(),
    content,
  };
}

/** An uploaded photo, or a photo that came with the theme's sample products ("/themes/..."). */
export const productImageUrl = z
  .string()
  .refine((v) => /^\/themes\/[^\s]+$/.test(v) || z.string().url().safeParse(v).success, "Must be a valid URL");

/** What the editor's form shows for a saved product. */
export function productFormFromRow(row: Record<string, any>, cost: number | null, categoryIds: string[]) {
  const photos: string[] = row.image_urls?.length ? row.image_urls : row.image_url ? [row.image_url] : [];
  return {
    ...fromProductRow(row, cost),
    ...shippingFromRow(row),
    name: row.name,
    description: row.description || "",
    price: row.price,
    compare_at_price: row.compare_at_price ?? undefined,
    stock_quantity: row.stock,
    category_id: row.category_id || "",
    category_ids: categoryIds,
    images: photos.map((url) => ({ url })),
  };
}

/** The products columns the editor writes. */
export function productColumnsFromForm(
  values: Record<string, any>,
  fields: ProductFields,
  shippingColumns: Record<string, any>
) {
  const photos: string[] = values.images.map((img: { url: string }) => img.url);
  return {
    name: values.name,
    description: values.description || null,
    price: values.price,
    compare_at_price: values.compare_at_price || null,
    stock: values.stock_quantity,
    category_id: values.category_ids?.[0] || null,
    image_url: photos[0] || null,
    image_urls: photos,
    ...toProductColumns(fields),
    ...shippingColumns,
  };
}

/** True when the owner changed anything about the product, in its row or next to it. */
export function productWasChanged(
  saved: object,
  columns: ReturnType<typeof productColumnsFromForm>,
  before: ReturnType<typeof relatedToProduct>,
  after: ReturnType<typeof relatedToProduct>
): boolean {
  // The categories are compared as a list: their order is not an edit.
  return shouldClearDemoFlag(saved, { ...columns, category_id: undefined }, [{ before, after }]);
}
