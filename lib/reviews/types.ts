/**
 * PixeoCommerce — Product Reviews Data Contract
 *
 * Used by all shop themes (`supportsReviews: true`) when `storeHasReviews(store)`
 * and the store's `reviewsEnabled` setting are both on.
 * Live stores must never display fake/sample review numbers.
 */

export type ReviewStatus = "pending" | "published" | "hidden";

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
  ownerReply?: string | null;
  ownerReplyAt?: string | null;
}

export interface ProductReviewsResult {
  summary: ReviewSummary | null;
  reviews: Review[];
}

export type ProductReviewsMap = Record<string, ReviewSummary>;

export interface DashboardReview {
  id: string;
  storeId: string;
  productId: string;
  productName: string;
  productHandle: string | null;
  productImage: string | null;
  orderId: string | null;
  rating: number;
  title: string | null;
  body: string;
  authorName: string;
  authorEmail: string;
  verified: boolean;
  status: ReviewStatus;
  ownerReply: string | null;
  ownerReplyAt: string | null;
  createdAt: string;
  updatedAt: string;
}
