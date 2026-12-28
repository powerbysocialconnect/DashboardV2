import { getEffectivePrice, type EffectivePrice, type PriceInput } from "./pricing";
/**
 * Shared product & variant commerce helpers used across themes, storefront pages, and tests.
 */

export function getActiveVariants(product: any): any[] {
  if (!product || !Array.isArray(product.product_variants)) return [];
  return product.product_variants.filter((v: any) => v && v.active !== false);
}

/** An option group's values in the owner's order (S, M, L…): the database returns them in any order. */
export function valuesInOrder<T extends { position?: number | null }>(values: T[] | null | undefined): T[] {
  return Array.isArray(values) ? [...values].sort((a, b) => (a?.position ?? 0) - (b?.position ?? 0)) : [];
}

/**
 * Determines if a product has active relational variants
 */
export function hasVariants(product: any): boolean {
  return getActiveVariants(product).length > 0;
}

/**
 * Mode-aware product-level stock check (for product cards on homepage & collections).
 * Variant products are in stock if ANY active variant has stock > 0.
 */
export function isProductInStock(product: any): boolean {
  if (!product) return false;
  const activeVariants = getActiveVariants(product);
  if (activeVariants.length > 0) {
    return activeVariants.some((v: any) => (v.stock ?? 0) > 0);
  }
  if (typeof product.in_stock === "boolean") {
    return product.in_stock;
  }
  return (product.stock ?? 0) > 0;
}

export function isProductSoldOut(product: any): boolean {
  return !isProductInStock(product);
}

/**
 * Resolves the display price for a product or selected variant
 */
/**
 * Price inputs for a product or its selected variant. A variant with its own
 * price uses its own compare-at/sale price; the sale window is the product's.
 */
export function priceInputFor(product: any, selectedVariant?: any): PriceInput {
  const variantPrice = hasVariants(product) ? selectedVariant?.price : null;
  if (variantPrice !== null && variantPrice !== undefined) {
    return {
      price: variantPrice,
      compare_at_price: selectedVariant?.compare_at_price ?? product.compare_at_price ?? null,
      sale_price: selectedVariant?.sale_price ?? null,
      sale_starts_at: product.sale_starts_at ?? null,
      sale_ends_at: product.sale_ends_at ?? null,
    };
  }
  return {
    price: product.price,
    compare_at_price: hasVariants(product)
      ? selectedVariant?.compare_at_price ?? product.compare_at_price ?? null
      : product.compare_at_price ?? null,
    sale_price: product.sale_price ?? null,
    sale_starts_at: product.sale_starts_at ?? null,
    sale_ends_at: product.sale_ends_at ?? null,
  };
}

/**
 * The variant a product card prices and quick-adds, and the product page opens on: the default
 * if it is in stock, else any variant in stock, else the default, else the first. A card, its
 * page and its quick-add all agree, and a sold-out default never hides an in-stock option.
 */
export function pickDefaultVariant(product: any): any | null {
  const active = getActiveVariants(product);
  if (active.length === 0) return null;
  return (
    active.find((v: any) => v.is_default && (v.stock ?? 0) > 0) ||
    active.find((v: any) => (v.stock ?? 0) > 0) ||
    active.find((v: any) => v.is_default) ||
    active[0]
  );
}

/** Short option label for a variant ("Small / Red"), or its SKU, or null. */
export function variantLabel(variant: any): string | null {
  if (!variant) return null;
  const opts = Array.isArray(variant.product_variant_options) ? variant.product_variant_options : [];
  const parts = opts
    .map((vo: any) => {
      const ov = Array.isArray(vo?.product_option_values) ? vo.product_option_values[0] : vo?.product_option_values;
      return ov?.value;
    })
    .filter(Boolean);
  return parts.length > 0 ? parts.join(" / ") : variant.sku || variant.name || null;
}

/** The cart line a card or upsell adds for a product: the default variant's id and name, its effective price. */
export function quickAddLine(product: any, image: string, now: Date = new Date()) {
  const variant = pickDefaultVariant(product);
  return {
    id: variant?.id || product.id,
    product_id: product.id,
    name: product.name,
    variant_id: variant?.id || null,
    variant_name: variantLabel(variant),
    price: getCardPrice(product, now).price,
    image,
    quantity: 1,
  };
}

/** What a product card shows: the effective price now, and the struck-through old price. */
export function getCardPrice(product: any, now: Date = new Date()): EffectivePrice {
  if (!product) return { price: 0, wasPrice: null, onSale: false };
  return getEffectivePrice(priceInputFor(product, pickDefaultVariant(product)), now);
}

export function resolvePrice(product: any, selectedVariant?: any, now: Date = new Date()): number {
  if (!product) return 0;
  return getEffectivePrice(priceInputFor(product, selectedVariant), now).price;
}

/** Struck-through price to show (compare-at, or the regular price during a sale). */
export function resolveCompareAtPrice(product: any, selectedVariant?: any, now: Date = new Date()): number | null {
  if (!product) return null;
  return getEffectivePrice(priceInputFor(product, selectedVariant), now).wasPrice;
}

/**
 * Resolves the compare-at price for a product or selected variant
 */

/**
 * Resolves the inventory stock for a product or selected variant
 */
export function resolveInventory(product: any, selectedVariant?: any): number {
  if (!product) return 0;
  if (hasVariants(product)) {
    return selectedVariant?.stock ?? 0;
  }
  return product.stock ?? 0;
}

/**
 * Resolves the featured image for a product or selected variant (no stock-photo placeholder).
 */
export function resolveImage(product: any, selectedVariant?: any): string {
  if (!product) return "";

  if (selectedVariant?.image_url) {
    return selectedVariant.image_url;
  }

  const galleryImage =
    product.image_urls?.[0] ||
    product.images?.[0]?.url ||
    (typeof product.images?.[0] === "string" ? product.images[0] : "");

  return galleryImage || "";
}

export const PRODUCT_CARD_IMAGE_PLACEHOLDER =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 600 800'%3E%3Crect width='600' height='800' fill='%23f3f4f6'/%3E%3Cpath d='M210 310h180v230H210z' fill='none' stroke='%23d1d5db' stroke-width='12'/%3E%3Ccircle cx='300' cy='270' r='34' fill='none' stroke='%23d1d5db' stroke-width='12'/%3E%3C/svg%3E";

export function getProductCardImageSrc(imageUrls: unknown): string {
  const firstImage = Array.isArray(imageUrls) ? imageUrls[0] : undefined;
  return typeof firstImage === "string" && firstImage.trim()
    ? firstImage.trim()
    : PRODUCT_CARD_IMAGE_PLACEHOLDER;
}

/**
 * Builds an ordered, deduplicated gallery with the selected variant's image first,
 * followed by all product images.
 */
export function buildProductGallery(product: any, selectedVariant?: any): string[] {
  if (!product) return [];
  const seen = new Set<string>();
  const out: string[] = [];

  const pushUrl = (url: unknown) => {
    if (typeof url === "string" && url.trim() && !seen.has(url)) {
      seen.add(url);
      out.push(url);
    }
  };

  pushUrl(selectedVariant?.image_url);
  if (Array.isArray(product.image_urls)) {
    product.image_urls.forEach(pushUrl);
  }
  if (Array.isArray(product.images)) {
    product.images.forEach((img: any) => pushUrl(typeof img === "string" ? img : img?.url));
  }

  return out;
}

/**
 * Resolves the SKU for a product or selected variant
 */
export function resolveSKU(product: any, selectedVariant?: any): string | null {
  if (!product) return null;
  if (hasVariants(product) && selectedVariant?.sku) {
    return selectedVariant.sku;
  }
  return (product as any).sku || null;
}

/**
 * Checks if a product/variant is in stock
 */
export function isInStock(product: any, selectedVariant?: any): boolean {
  return resolveInventory(product, selectedVariant) > 0;
}

/**
 * Checks if a product/variant is sold out
 */
export function isSoldOut(product: any, selectedVariant?: any): boolean {
  return !isInStock(product, selectedVariant);
}

/**
 * Calculates total stock across all variants (useful for dashboard)
 */
export function getTotalVariantStock(product: any): number {
  const activeVariants = getActiveVariants(product);
  if (activeVariants.length === 0) return product?.stock || 0;
  return activeVariants.reduce((sum: number, v: any) => sum + (v.stock || 0), 0);
}

/**
 * Finds the active variant matching all selected option values (lowercase-normalized).
 */
export function findMatchingVariant(
  variants: any[],
  selectedOptions: Record<string, string>
): any | null {
  const entries = Object.entries(selectedOptions);
  if (entries.length === 0) return variants[0] ?? null;

  return (
    variants.find((v: any) => {
      if (v.active === false) return false;
      const ov = v.optionValues || {};
      return entries.every(([key, value]) => ov[key.toLowerCase().trim()] === value.toLowerCase().trim());
    }) ?? null
  );
}

/**
 * Returns true if selecting `valueLower` for `groupKey` (given other selected options)
 * corresponds to at least one active variant.
 */
export function isOptionValueAvailable(
  variants: any[],
  selectedOptions: Record<string, string>,
  groupKey: string,
  valueLower: string
): boolean {
  const normalizedGroup = groupKey.toLowerCase().trim();
  const normalizedVal = valueLower.toLowerCase().trim();
  const otherSelections = Object.entries(selectedOptions).filter(
    ([k]) => k.toLowerCase().trim() !== normalizedGroup
  );

  return variants.some((v: any) => {
    if (v.active === false) return false;
    const ov = v.optionValues || {};
    if (ov[normalizedGroup] !== normalizedVal) return false;
    return otherSelections.every(([k, val]) => ov[k.toLowerCase().trim()] === val.toLowerCase().trim());
  });
}

/**
 * Returns true if at least one active variant for `valueLower` (compatible with other selected options)
 * has stock > 0.
 */
export function isOptionValueInStock(
  variants: any[],
  selectedOptions: Record<string, string>,
  groupKey: string,
  valueLower: string
): boolean {
  const normalizedGroup = groupKey.toLowerCase().trim();
  const normalizedVal = valueLower.toLowerCase().trim();
  const otherSelections = Object.entries(selectedOptions).filter(
    ([k]) => k.toLowerCase().trim() !== normalizedGroup
  );

  return variants.some((v: any) => {
    if (v.active === false) return false;
    const ov = v.optionValues || {};
    if (ov[normalizedGroup] !== normalizedVal) return false;
    const matchesOthers = otherSelections.every(
      ([k, val]) => ov[k.toLowerCase().trim()] === val.toLowerCase().trim()
    );
    return matchesOthers && (v.stock ?? 0) > 0;
  });
}
