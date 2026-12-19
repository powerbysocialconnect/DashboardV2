import type { ProductReviewsResult, Review, ReviewSummary } from "./types";

/**
 * Fetches published product reviews for a storefront product.
 * Works safely from client components (calls GET /api/storefront/reviews).
 * Returns empty results when disabled or when the store does not have reviews access.
 * Never fabricates sample ratings on live stores.
 */
export async function getProductReviews(args: {
  storeId?: string;
  productId?: string;
  enabled?: boolean;
}): Promise<ProductReviewsResult> {
  if (!args.enabled || !args.storeId || !args.productId) {
    return { summary: null, reviews: [] };
  }

  try {
    const url = `/api/storefront/reviews?storeId=${encodeURIComponent(args.storeId)}&productId=${encodeURIComponent(args.productId)}`;
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return { summary: null, reviews: [] };
    const data = (await res.json()) as {
      summary?: ReviewSummary | null;
      reviews?: Review[];
    };
    return {
      summary: data.summary ?? null,
      reviews: Array.isArray(data.reviews) ? data.reviews : [],
    };
  } catch {
    return { summary: null, reviews: [] };
  }
}

/**
 * Fetches rating summaries for multiple products (used by product cards).
 */
export async function getProductReviewSummaries(args: {
  storeId?: string;
  productIds?: string[];
  enabled?: boolean;
}): Promise<Record<string, ReviewSummary>> {
  if (!args.enabled || !args.storeId || !args.productIds?.length) {
    return {};
  }
  const uniqueIds = Array.from(new Set(args.productIds.filter(Boolean))).slice(0, 100);
  if (uniqueIds.length === 0) return {};

  try {
    const url = `/api/storefront/reviews?storeId=${encodeURIComponent(args.storeId)}&productIds=${encodeURIComponent(uniqueIds.join(","))}`;
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return {};
    const data = (await res.json()) as { summaries?: Record<string, ReviewSummary> };
    return data.summaries && typeof data.summaries === "object" ? data.summaries : {};
  } catch {
    return {};
  }
}
