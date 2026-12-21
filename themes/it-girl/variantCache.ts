// Lightweight client-side cache of full product variant data so the It Girl
// cart drawer can show the size <select> even when the catalog summary omits variants.
const productVariantCache = new Map<string, any>();

export function rememberProductVariants(product: any) {
  if (!product?.id) return;
  if (Array.isArray(product.product_variants) && product.product_variants.length > 0) {
    productVariantCache.set(String(product.id), product);
  }
}

export function getCachedProduct(productId: string | null | undefined): any | undefined {
  if (!productId) return undefined;
  return productVariantCache.get(String(productId));
}
