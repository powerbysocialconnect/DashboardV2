import type { ProductReviewsResult } from "./types";

/**
 * Stub product reviews provider.
 *
 * Returns empty results when reviews are disabled or no real review backend
 * is connected yet. Later review persistence plugs into this single function.
 */
export async function getProductReviews(args: {
  storeId?: string;
  productId?: string;
  enabled?: boolean;
}): Promise<ProductReviewsResult> {
  if (!args.enabled || !args.storeId || !args.productId) {
    return { summary: null, reviews: [] };
  }

  // No review storage yet — never fabricate sample ratings on live stores.
  return { summary: null, reviews: [] };
}
