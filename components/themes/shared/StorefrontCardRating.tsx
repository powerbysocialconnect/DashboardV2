"use client";

import React from "react";
import { useStorefront } from "@/components/themes/shared/ThemeFrame";
import { ProductRatingSummary } from "@/components/themes/shared/ProductReviewsSlot";

export function StorefrontCardRating({ productId }: { productId: string }) {
  const { reviewsEnabled, reviewSummaries } = useStorefront();
  const summary = reviewSummaries[productId] ?? null;
  if (!reviewsEnabled || !summary || summary.count <= 0) return null;
  return (
    <div className="pt-1">
      <ProductRatingSummary enabled={reviewsEnabled} summary={summary} compact />
    </div>
  );
}
