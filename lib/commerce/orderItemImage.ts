// Picks the photo for one order line: the variant's image first, then the
// product's main image, then the first gallery image. Returns null when none is set.
export type OrderItemImageSource = {
  product_variants?: { image_url?: string | null } | null;
  products?: { image_url?: string | null; image_urls?: string[] | null } | null;
};

export function pickOrderItemImage(item: OrderItemImageSource): string | null {
  return (
    item.product_variants?.image_url ||
    item.products?.image_url ||
    item.products?.image_urls?.[0] ||
    null
  );
}

// Select string for order_items queries that need the photo. Both joins are
// foreign keys (order_items.product_id, order_items.variant_id), so RLS still
// applies to the rows returned.
export const ORDER_ITEM_IMAGE_SELECT =
  "*, products(name, image_url, image_urls), product_variants(image_url)";
