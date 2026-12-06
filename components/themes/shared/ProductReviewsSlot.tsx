"use client";

import React from "react";
import { Star } from "lucide-react";
import type { Review, ReviewSummary } from "@/lib/reviews/types";

export function ProductRatingSummary({
  enabled,
  summary,
}: {
  enabled: boolean;
  summary: ReviewSummary | null;
}) {
  if (!enabled || !summary || summary.count <= 0) {
    return null;
  }

  return (
    <div className="flex items-center gap-2 text-xs text-[var(--pc-text)]">
      <div className="flex items-center gap-0.5" aria-label={`Rated ${summary.average.toFixed(1)} out of 5`}>
        {Array.from({ length: 5 }).map((_, idx) => {
          const filled = idx < Math.round(summary.average);
          return (
            <Star
              key={idx}
              className={`w-3.5 h-3.5 ${
                filled ? "fill-[var(--pc-text)] text-[var(--pc-text)]" : "text-[var(--pc-muted)]"
              }`}
            />
          );
        })}
      </div>
      <span className="font-semibold tabular-nums">{summary.average.toFixed(1)} / 5</span>
      <span className="text-[var(--pc-muted)]">({summary.count})</span>
    </div>
  );
}

export function ProductReviewsPanel({
  enabled,
  summary,
  reviews,
}: {
  enabled: boolean;
  summary: ReviewSummary | null;
  reviews: Review[];
}) {
  if (!enabled || reviews.length === 0) {
    return null;
  }

  return (
    <section className="mt-16 pt-12 border-t border-[var(--pc-border)]">
      <div className="flex flex-wrap items-baseline justify-between gap-4 mb-8">
        <h2 className="pc-heading text-2xl font-bold tracking-tight text-[var(--pc-text)]">
          Ratings &amp; reviews
        </h2>
        {summary && summary.count > 0 && (
          <p className="text-sm text-[var(--pc-muted)] tabular-nums">
            {summary.average.toFixed(1)} / 5 · {summary.count} {summary.count === 1 ? "review" : "reviews"}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {reviews.map((review) => (
          <article
            key={review.id}
            className="p-6 border border-[var(--pc-border)] rounded-[var(--pc-radius)] bg-[var(--pc-surface)] space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-0.5">
                {Array.from({ length: 5 }).map((_, idx) => (
                  <Star
                    key={idx}
                    className={`w-3.5 h-3.5 ${
                      idx < Math.round(review.rating)
                        ? "fill-[var(--pc-text)] text-[var(--pc-text)]"
                        : "text-[var(--pc-muted)]"
                    }`}
                  />
                ))}
              </div>
              <span className="text-[11px] text-[var(--pc-muted)]">{review.createdAt}</span>
            </div>
            {review.title && (
              <h3 className="text-sm font-bold text-[var(--pc-text)]">{review.title}</h3>
            )}
            <p className="text-sm text-[var(--pc-muted)] leading-relaxed">{review.body}</p>
            <p className="text-xs font-medium text-[var(--pc-text)]">
              {review.author}
              {review.verified ? " · Verified buyer" : ""}
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}
