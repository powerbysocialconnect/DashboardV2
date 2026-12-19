import { getPath } from "@/lib/custom-storefront/paths";
import { orderNotesEnabled } from "@/lib/orders/orderNote";
import { storeHasReviews } from "@/lib/reviews/plan";
import type { ContentDoc, TableValue } from "@/lib/custom-storefront/types";
import type { ThemeDefinition } from "./types";

export type CartType = "drawer" | "page";

export interface CartDrawerConfig {
  cartType: CartType;
  title: string;
  freeDeliveryEnabled: boolean;
  freeDeliveryThreshold: number;
  /** "shipping_rates" (default): threshold from the store's "free over" shipping rate; "theme": use freeDeliveryThreshold. */
  freeDeliverySource?: "shipping_rates" | "theme";
  freeDeliveryRemainingMessage: string;
  freeDeliveryUnlockedMessage: string;
  orderNoteEnabled: boolean;
  orderNoteLabel: string;
  upsellEnabled: boolean;
  upsellHeading: string;
  upsellSource: "related" | "manual";
  upsellProductIds: string[];
  upsellMaxItems: number;
  deliveryNoteText: string;
}

export type GalleryLayout = "thumbs-left" | "thumbs-right" | "thumbs-below" | "grid";
export type InfoBlockStyle = "accordion" | "tabs";
export type InfoBlockSurface = "plain" | "panel";
export type InfoBlockBulletLayout = "list" | "inline";
export type SoldOutStyle = "strike" | "strike-label";
export type OptionStyle = "buttons" | "select";
export type ImageBadgeStyle = "tag" | "pill";
export type TrustRowStyle = "text" | "icons";

export interface TrustRowItem {
  label: string;
  icon?: string;
}

export interface ProductInfoBlockLabels {
  details: string;
  materials: string;
  sizeFit: string;
  shippingReturns: string;
}

export interface ProductPageConfig {
  showBreadcrumbs: boolean;
  galleryLayout: GalleryLayout;
  enableZoom: boolean;
  badgeStyle: ImageBadgeStyle;
  optionStyle: OptionStyle;
  infoBlockStyle: InfoBlockStyle;
  infoBlockSurface: InfoBlockSurface;
  infoBlockPanelColor: string;
  infoBlockBulletLayout: InfoBlockBulletLayout;
  infoBlockLabels: ProductInfoBlockLabels;
  addToCartLabel: string;
  showPriceInButton: boolean;
  showQuantity: boolean;
  showBuyNow: boolean;
  /** Buy it now is the filled button, Add to bag outlined; side by side, no price in button. */
  buyNowPrimary: boolean;
  /** Reviews block style on the product page (only renders when reviews are enabled). */
  reviewsPanelStyle: "cards" | "strip";
  showLowStockNote: boolean;
  lowStockThreshold: number;
  lowStockTemplate: string;
  soldOutStyle: SoldOutStyle;
  trustRowEnabled: boolean;
  trustRowStyle: TrustRowStyle;
  trustRowItems: TrustRowItem[];
  showRelatedProducts: boolean;
  relatedHeading: string;
  relatedCtaLabel: string;
  relatedCount: number;
}

export const DEFAULT_CART_DRAWER_CONFIG: CartDrawerConfig = {
  cartType: "drawer",
  title: "",
  freeDeliveryEnabled: false,
  freeDeliveryThreshold: 75,
  freeDeliverySource: "shipping_rates",
  freeDeliveryRemainingMessage: "{amount} away from complimentary delivery",
  freeDeliveryUnlockedMessage: "Complimentary delivery unlocked",
  orderNoteEnabled: true,
  orderNoteLabel: "Order note",
  upsellEnabled: false,
  upsellHeading: "Complete the edit",
  upsellSource: "related",
  upsellProductIds: [],
  upsellMaxItems: 2,
  deliveryNoteText: "Delivery calculated at checkout.",
};

export const DEFAULT_PRODUCT_PAGE_CONFIG: ProductPageConfig = {
  showBreadcrumbs: true,
  galleryLayout: "thumbs-below",
  enableZoom: false,
  badgeStyle: "tag",
  optionStyle: "buttons",
  infoBlockStyle: "accordion",
  infoBlockSurface: "plain",
  infoBlockPanelColor: "",
  infoBlockBulletLayout: "list",
  infoBlockLabels: {
    details: "Details & care",
    materials: "Materials",
    sizeFit: "Size & fit",
    shippingReturns: "Delivery & returns",
  },
  addToCartLabel: "Add to Cart",
  showPriceInButton: true,
  showQuantity: true,
  showBuyNow: false,
  buyNowPrimary: false,
  reviewsPanelStyle: "cards",
  showLowStockNote: true,
  lowStockThreshold: 5,
  lowStockTemplate: "Only {count} left",
  soldOutStyle: "strike-label",
  trustRowEnabled: false,
  trustRowStyle: "text",
  trustRowItems: [
    { label: "Complimentary delivery" },
    { label: "Easy returns" },
  ],
  showRelatedProducts: true,
  relatedHeading: "You may also like",
  relatedCtaLabel: "Explore all",
  relatedCount: 3,
};

function asRecord(value: unknown): Record<string, any> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, any>)
    : {};
}

export function inheritStoreProductValue<T>(
  productContent: ContentDoc | null | undefined,
  storeContent: ContentDoc | null | undefined,
  key: string
): T | undefined {
  const own = getPath(productContent, key);
  if (own !== undefined && own !== null && own !== "") return own as T;
  const fallback = getPath(storeContent, key);
  if (fallback === undefined || fallback === null || fallback === "") return undefined;
  return fallback as T;
}

export function resolveCartDrawerConfig(
  themeDef?: ThemeDefinition | null,
  settings?: Record<string, unknown> | null,
  store?: { order_notes_enabled?: boolean | null } | null,
  isPreview = false
): CartDrawerConfig {
  const settingsCart = asRecord(settings?.cartDrawer ?? settings?.cart);
  const merged: CartDrawerConfig = {
    ...DEFAULT_CART_DRAWER_CONFIG,
    ...(themeDef?.cartDrawer || {}),
    ...settingsCart,
  };
  // Live drawers may only fall back to a threshold the merchant actually saved.
  if (!isPreview) merged.freeDeliveryThreshold = Number(settingsCart.freeDeliveryThreshold) || 0;
  // Settings → Checkout "Order notes" wins over the theme default (NULL = follow the theme).
  merged.orderNoteEnabled = orderNotesEnabled(store?.order_notes_enabled, merged.orderNoteEnabled);
  return merged;
}

export function resolveProductPageConfig(
  themeDef?: ThemeDefinition | null,
  settings?: Record<string, unknown> | null,
  product?: Record<string, any> | null
): ProductPageConfig {
  const settingsProduct = asRecord(settings?.productPage);
  const perProduct = asRecord(product?.custom_content?.productPage);

  const mergedLabels: ProductInfoBlockLabels = {
    ...DEFAULT_PRODUCT_PAGE_CONFIG.infoBlockLabels,
    ...(themeDef?.productPage?.infoBlockLabels || {}),
    ...asRecord(settingsProduct.infoBlockLabels),
    ...asRecord(perProduct.infoBlockLabels),
  };

  return {
    ...DEFAULT_PRODUCT_PAGE_CONFIG,
    ...(themeDef?.productPage || {}),
    ...settingsProduct,
    ...perProduct,
    infoBlockLabels: mergedLabels,
  };
}

/**
 * Reviews slot is only active when:
 * 1. The theme declares `supportsReviews: true`
 * 2. The store has reviews access (plan includes it OR reviews add-on active)
 * 3. The store setting `reviewsEnabled` is explicitly true (default OFF)
 */
export function resolveReviewsEnabled(
  themeDef?: ThemeDefinition | null,
  settings?: Record<string, unknown> | null,
  store?: Record<string, any> | null
): boolean {
  if (!themeDef?.supportsReviews) return false;
  if (settings?.reviewsAllowed === false) return false;
  if (
    store &&
    ("current_plan_name" in store || "reviews_addon_active" in store) &&
    !storeHasReviews(store)
  ) {
    return false;
  }
  if (typeof store?.reviews_enabled === "boolean") return store.reviews_enabled;
  if (typeof settings?.reviewsEnabled === "boolean") return settings.reviewsEnabled;
  return false;
}

export interface ResolvedProductInfoBlocks {
  collectionLabel: string | null;
  swatches: Record<string, string>;
  sizeGuide: TableValue | null;
  detailsIntro: string;
  detailsBullets: string[];
  materials: string;
  sizeFit: string;
  shippingReturns: string;
  relatedMode: "auto" | "manual";
  relatedIds: string[];
}

export function resolveProductContentFields(
  product: Record<string, any> | null | undefined,
  storeCustomContent: ContentDoc | null | undefined,
  fallbackCategory?: string | null
): ResolvedProductInfoBlocks {
  const pc = (product?.custom_content || null) as ContentDoc | null;
  const sc = (storeCustomContent || null) as ContentDoc | null;

  const collectionRaw =
    inheritStoreProductValue<string>(pc, sc, "collection_label") ??
    fallbackCategory ??
    "";
  const collectionLabel = typeof collectionRaw === "string" && collectionRaw.trim()
    ? collectionRaw.trim()
    : null;

  const swatchesRaw = getPath(pc, "swatches") ?? getPath(sc, "swatches");
  const swatches =
    swatchesRaw && typeof swatchesRaw === "object" && !Array.isArray(swatchesRaw)
      ? (swatchesRaw as Record<string, string>)
      : {};

  const sizeGuide = (inheritStoreProductValue<TableValue>(pc, sc, "size_guide") ?? null) as TableValue | null;

  const detailsIntro = inheritStoreProductValue<string>(pc, sc, "tabs.details.intro") ?? "";
  const detailsBulletsRaw = inheritStoreProductValue<string[]>(pc, sc, "tabs.details.bullets");
  const detailsBullets = Array.isArray(detailsBulletsRaw) ? detailsBulletsRaw.filter(Boolean) : [];
  const materials = inheritStoreProductValue<string>(pc, sc, "tabs.materials") ?? "";
  const sizeFit = inheritStoreProductValue<string>(pc, sc, "tabs.size_fit") ?? "";
  const shippingReturns = inheritStoreProductValue<string>(pc, sc, "tabs.shipping_returns") ?? "";

  const relatedRaw = getPath(pc, "related") as { mode?: string; ids?: unknown } | undefined;
  const relatedMode = relatedRaw?.mode === "manual" ? "manual" : "auto";
  const relatedIds = Array.isArray(relatedRaw?.ids)
    ? relatedRaw.ids.filter((id): id is string => typeof id === "string")
    : [];

  return {
    collectionLabel,
    swatches,
    sizeGuide,
    detailsIntro,
    detailsBullets,
    materials,
    sizeFit,
    shippingReturns,
    relatedMode,
    relatedIds,
  };
}
