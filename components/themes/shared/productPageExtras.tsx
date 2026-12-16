"use client";

/**
 * What a theme may add to the shared product page: its own words, a size table used
 * when the product has none, and blocks under the buy area. Themes that provide
 * nothing leave the page exactly as it was.
 */
import { createContext, useContext } from "react";
import type { TableValue } from "@/lib/custom-storefront/types";

export interface ProductPageExtras {
  homeLabel?: string;
  shopLabel?: string;
  sizeGuideLabel?: string;
  sizeGuideTitle?: string;
  closeLabel?: string;
  /** Used when the product and the store have no size guide of their own. */
  sizeGuide?: TableValue | null;
  /** Blocks under the buy area; gets the product on screen. */
  belowBuy?: (product: any) => React.ReactNode;
}

const ProductPageExtrasContext = createContext<ProductPageExtras | null>(null);

export const ProductPageExtrasProvider = ProductPageExtrasContext.Provider;

export function useProductPageExtras(): ProductPageExtras | null {
  return useContext(ProductPageExtrasContext);
}
