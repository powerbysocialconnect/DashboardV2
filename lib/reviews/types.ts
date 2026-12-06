/**
 * PixeoCommerce — Product Reviews Data Contract
 *
 * Stub contract used by themes with `supportsReviews: true` (currently enabled on `glowing`; planned for `terra` and `velune` once added)
 * when the store's `reviewsEnabled` setting is turned on.
 * Live stores must never display fake/sample review numbers.
 */

export interface ReviewSummary {
  average: number;
  count: number;
}

export interface Review {
  id: string;
  author: string;
  rating: number;
  title?: string;
  body: string;
  createdAt: string;
  verified?: boolean;
}

export interface ProductReviewsResult {
  summary: ReviewSummary | null;
  reviews: Review[];
}
