"use client";

import React, { useEffect, useMemo, useState } from "react";
import { CheckCircle2, MessageSquare, Star } from "lucide-react";
import type { Review, ReviewSummary } from "@/lib/reviews/types";
import { buildProductReviewJsonLd } from "@/lib/reviews/validation";

const PAGE_SIZE = 6;

const PREVIEW_SAMPLE_REVIEWS: Review[] = [
  {
    id: "sample-1",
    author: "Claire H.",
    rating: 5,
    title: "Lovely quality, arrived quickly",
    body: "Sample review shown in the editor preview only. Real customer reviews appear here once published.",
    createdAt: "2026-12-10T10:00:00.000Z",
    verified: true,
  },
  {
    id: "sample-2",
    author: "Marcus T.",
    rating: 5,
    title: "Exactly as described",
    body: "Sample review shown in the editor preview only. Live stores never show sample ratings or numbers.",
    createdAt: "2026-12-08T15:30:00.000Z",
    verified: true,
  },
];

function formatReviewDate(raw: string): string {
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function ProductRatingSummary({
  enabled,
  summary,
  compact = false,
}: {
  enabled: boolean;
  summary: ReviewSummary | null | undefined;
  compact?: boolean;
}) {
  if (!enabled || !summary || summary.count <= 0) {
    return null;
  }

  if (compact) {
    return (
      <div
        className="inline-flex items-center gap-1.5 text-[11px] text-[var(--pc-text)]"
        data-pc-card-rating="true"
      >
        <div
          className="flex items-center gap-0.5"
          aria-label={`Rated ${summary.average.toFixed(1)} out of 5`}
        >
          {Array.from({ length: 5 }).map((_, idx) => {
            const filled = idx < Math.round(summary.average);
            return (
              <Star
                key={idx}
                className={`w-3 h-3 ${
                  filled
                    ? "fill-[var(--pc-text)] text-[var(--pc-text)]"
                    : "text-[var(--pc-muted)] opacity-50"
                }`}
              />
            );
          })}
        </div>
        <span className="font-medium tabular-nums">{summary.average.toFixed(1)}</span>
        <span className="text-[var(--pc-muted)] tabular-nums">({summary.count})</span>
      </div>
    );
  }

  return (
    <a
      href="#reviews"
      className="inline-flex items-center gap-2 text-xs text-[var(--pc-text)] hover:opacity-80 transition-opacity"
      data-pc-rating-summary="true"
    >
      <div
        className="flex items-center gap-0.5"
        aria-label={`Rated ${summary.average.toFixed(1)} out of 5`}
      >
        {Array.from({ length: 5 }).map((_, idx) => {
          const filled = idx < Math.round(summary.average);
          return (
            <Star
              key={idx}
              className={`w-3.5 h-3.5 ${
                filled
                  ? "fill-[var(--pc-text)] text-[var(--pc-text)]"
                  : "text-[var(--pc-muted)] opacity-50"
              }`}
            />
          );
        })}
      </div>
      <span className="font-semibold tabular-nums">{summary.average.toFixed(1)} / 5</span>
      <span className="text-[var(--pc-muted)] tabular-nums">
        ({summary.count} {summary.count === 1 ? "review" : "reviews"})
      </span>
    </a>
  );
}

export function ProductReviewsPanel({
  enabled,
  summary,
  reviews,
  panelStyle = "cards",
  storeId,
  productId,
  storeName,
  productName,
  isPreview = false,
  onReviewSubmitted,
}: {
  enabled: boolean;
  summary: ReviewSummary | null;
  reviews: Review[];
  panelStyle?: "cards" | "strip";
  storeId?: string;
  productId?: string;
  storeName?: string;
  productName?: string;
  isPreview?: boolean;
  onReviewSubmitted?: (review: Review, status: "published" | "pending") => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [formOpen, setFormOpen] = useState(false);
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [authorName, setAuthorName] = useState("");
  const [authorEmail, setAuthorEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [localReviews, setLocalReviews] = useState<Review[]>(reviews);
  const [localSummary, setLocalSummary] = useState<ReviewSummary | null>(summary);

  useEffect(() => {
    setLocalReviews(reviews);
    setLocalSummary(summary);
  }, [reviews, summary]);

  useEffect(() => {
    if (typeof window !== "undefined" && window.location.hash === "#write-review") {
      setFormOpen(true);
    }
  }, []);

  const showSamples = isPreview && localReviews.length === 0;
  const displayReviews = showSamples ? PREVIEW_SAMPLE_REVIEWS : localReviews;
  const displaySummary = showSamples
    ? { average: 5.0, count: PREVIEW_SAMPLE_REVIEWS.length }
    : localSummary;

  const jsonLd = useMemo(() => {
    if (isPreview || !productName) return null;
    return buildProductReviewJsonLd({
      productName,
      summary: localSummary,
      reviews: localReviews,
    });
  }, [isPreview, productName, localSummary, localReviews]);

  if (!enabled) {
    return null;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    if (isPreview) {
      setSuccessMessage("Preview mode: customer reviews can be submitted on your live store.");
      return;
    }

    if (!storeId || !productId) {
      setError("Unable to submit review right now.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/storefront/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeId,
          productId,
          rating,
          title,
          body,
          authorName,
          authorEmail,
          website,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        status?: "published" | "pending";
        review?: Review;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "Could not submit your review. Please check the form and try again.");
        return;
      }

      if (data.status === "published" && data.review) {
        const nextList = [data.review, ...localReviews];
        const avg =
          Math.round(
            (nextList.reduce((acc, r) => acc + r.rating, 0) / nextList.length) * 10
          ) / 10;
        setLocalReviews(nextList);
        setLocalSummary({ average: avg, count: nextList.length });
        setSuccessMessage("Thank you! Your review is now live.");
        onReviewSubmitted?.(data.review, "published");
      } else {
        setSuccessMessage("Thank you! Your review has been submitted and is awaiting approval.");
        if (data.review) onReviewSubmitted?.(data.review, "pending");
      }

      setTitle("");
      setBody("");
      setAuthorName("");
      setAuthorEmail("");
      setRating(5);
      setFormOpen(false);
    } catch {
      setError("Network error while submitting your review. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const renderForm = () => {
    if (!formOpen) return null;
    return (
      <form
        id="write-review"
        onSubmit={handleSubmit}
        data-pc-review-form="true"
        className="mt-6 p-6 border border-[var(--pc-border)] rounded-[var(--pc-radius)] bg-[var(--pc-surface)] space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-semibold text-[var(--pc-text)]">Write a review</h3>
          <button
            type="button"
            onClick={() => setFormOpen(false)}
            className="text-xs text-[var(--pc-muted)] hover:text-[var(--pc-text)]"
          >
            Cancel
          </button>
        </div>

        {/* Honeypot field — hidden from humans */}
        <input
          type="text"
          name="website"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
          tabIndex={-1}
          autoComplete="off"
          aria-hidden="true"
          className="hidden"
        />

        <div>
          <label className="block text-xs font-medium text-[var(--pc-text)] mb-1.5">
            Rating <span aria-hidden="true">*</span>
          </label>
          <div className="flex items-center gap-1" role="radiogroup" aria-label="Star rating">
            {[1, 2, 3, 4, 5].map((starValue) => {
              const active = starValue <= (hoverRating || rating);
              return (
                <button
                  key={starValue}
                  type="button"
                  role="radio"
                  aria-checked={rating === starValue}
                  aria-label={`${starValue} ${starValue === 1 ? "star" : "stars"}`}
                  onClick={() => setRating(starValue)}
                  onMouseEnter={() => setHoverRating(starValue)}
                  onMouseLeave={() => setHoverRating(0)}
                  className="p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pc-text)] rounded"
                >
                  <Star
                    className={`w-5 h-5 transition-colors ${
                      active
                        ? "fill-[var(--pc-text)] text-[var(--pc-text)]"
                        : "text-[var(--pc-muted)] opacity-50"
                    }`}
                  />
                </button>
              );
            })}
            <span className="ml-2 text-xs text-[var(--pc-muted)]">{rating} / 5</span>
          </div>
        </div>

        <div>
          <label
            htmlFor="pc-review-title"
            className="block text-xs font-medium text-[var(--pc-text)] mb-1"
          >
            Title (optional)
          </label>
          <input
            id="pc-review-title"
            type="text"
            maxLength={120}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Sum up your experience"
            className="w-full rounded-[var(--pc-radius)] border border-[var(--pc-border)] bg-[var(--pc-bg)] px-3 py-2 text-sm text-[var(--pc-text)] focus:outline-none focus:ring-2 focus:ring-[var(--pc-text)]"
          />
        </div>

        <div>
          <label
            htmlFor="pc-review-body"
            className="block text-xs font-medium text-[var(--pc-text)] mb-1"
          >
            Your review <span aria-hidden="true">*</span>
          </label>
          <textarea
            id="pc-review-body"
            required
            minLength={5}
            maxLength={2000}
            rows={4}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="What did you like or dislike about this product?"
            className="w-full rounded-[var(--pc-radius)] border border-[var(--pc-border)] bg-[var(--pc-bg)] px-3 py-2 text-sm text-[var(--pc-text)] focus:outline-none focus:ring-2 focus:ring-[var(--pc-text)]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="pc-review-name"
              className="block text-xs font-medium text-[var(--pc-text)] mb-1"
            >
              Your name <span aria-hidden="true">*</span>
            </label>
            <input
              id="pc-review-name"
              type="text"
              required
              minLength={2}
              maxLength={80}
              value={authorName}
              onChange={(e) => setAuthorName(e.target.value)}
              placeholder="e.g. Alex M."
              className="w-full rounded-[var(--pc-radius)] border border-[var(--pc-border)] bg-[var(--pc-bg)] px-3 py-2 text-sm text-[var(--pc-text)] focus:outline-none focus:ring-2 focus:ring-[var(--pc-text)]"
            />
          </div>
          <div>
            <label
              htmlFor="pc-review-email"
              className="block text-xs font-medium text-[var(--pc-text)] mb-1"
            >
              Email address <span aria-hidden="true">*</span>
            </label>
            <input
              id="pc-review-email"
              type="email"
              required
              maxLength={254}
              value={authorEmail}
              onChange={(e) => setAuthorEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-[var(--pc-radius)] border border-[var(--pc-border)] bg-[var(--pc-bg)] px-3 py-2 text-sm text-[var(--pc-text)] focus:outline-none focus:ring-2 focus:ring-[var(--pc-text)]"
            />
            <p className="mt-1 text-[11px] text-[var(--pc-muted)]">
              Never shown publicly. Used only to verify purchases.
            </p>
          </div>
        </div>

        {error && (
          <p
            className="rounded-[var(--pc-radius)] border border-[var(--pc-border)] bg-[var(--pc-bg)] px-3 py-2 text-xs font-medium text-[var(--pc-text)]"
            role="alert"
          >
            {error}
          </p>
        )}

        <div className="flex items-center gap-3 pt-1">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center justify-center rounded-[var(--pc-radius)] bg-[var(--pc-text)] px-5 py-2.5 text-xs font-semibold text-[var(--pc-bg)] hover:opacity-90 disabled:opacity-50 transition-opacity"
          >
            {submitting ? "Submitting..." : "Submit review"}
          </button>
        </div>
      </form>
    );
  };

  const renderReviewCard = (review: Review) => (
    <article
      key={review.id}
      className="p-6 border border-[var(--pc-border)] rounded-[var(--pc-radius)] bg-[var(--pc-surface)] space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-0.5" aria-label={`Rated ${review.rating} out of 5`}>
          {Array.from({ length: 5 }).map((_, idx) => (
            <Star
              key={idx}
              className={`w-3.5 h-3.5 ${
                idx < Math.round(review.rating)
                  ? "fill-[var(--pc-text)] text-[var(--pc-text)]"
                  : "text-[var(--pc-muted)] opacity-50"
              }`}
            />
          ))}
        </div>
        <span className="text-[11px] text-[var(--pc-muted)]">
          {formatReviewDate(review.createdAt)}
        </span>
      </div>
      {review.title && (
        <h3 className="text-sm font-bold text-[var(--pc-text)]">{review.title}</h3>
      )}
      <p className="text-sm text-[var(--pc-muted)] leading-relaxed whitespace-pre-line">
        {review.body}
      </p>
      <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[var(--pc-text)]">
        <span>{review.author}</span>
        {review.verified && (
          <span className="inline-flex items-center gap-1 rounded-full border border-[var(--pc-border)] px-2 py-0.5 text-[11px] font-medium text-[var(--pc-text)]">
            <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
            Verified buyer
          </span>
        )}
      </div>
      {review.ownerReply && (
        <div className="mt-3 pt-3 border-t border-[var(--pc-border)] space-y-1">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--pc-text)]">
            <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
            Reply from {storeName || "the store"}
          </p>
          <p className="text-xs text-[var(--pc-muted)] leading-relaxed whitespace-pre-line">
            {review.ownerReply}
          </p>
        </div>
      )}
    </article>
  );

  // Empty state on live store (0 reviews — honest, never sample numbers)
  if (displayReviews.length === 0) {
    return (
      <section
        id="reviews"
        className="mt-16 pt-12 border-t border-[var(--pc-border)]"
        data-pc-reviews="empty"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="pc-heading text-2xl font-bold tracking-tight text-[var(--pc-text)]">
              Ratings &amp; reviews
            </h2>
            <p className="mt-1.5 text-sm text-[var(--pc-muted)]">
              No reviews yet. Be the first to review.
            </p>
          </div>
          {!formOpen && (
            <button
              type="button"
              onClick={() => setFormOpen(true)}
              data-pc-write-review-btn="true"
              className="inline-flex items-center justify-center rounded-[var(--pc-radius)] border border-[var(--pc-border)] bg-[var(--pc-surface)] px-5 py-2.5 text-xs font-semibold text-[var(--pc-text)] hover:opacity-80 transition-opacity self-start sm:self-auto"
            >
              Write a review
            </button>
          )}
        </div>
        {successMessage && (
          <p className="mt-4 text-sm text-[var(--pc-text)]" role="status">
            {successMessage}
          </p>
        )}
        {renderForm()}
      </section>
    );
  }

  const visibleReviews = displayReviews.slice(0, visibleCount);
  const hasMore = displayReviews.length > visibleCount;

  if (panelStyle === "strip") {
    const featured = displayReviews[0];
    return (
      <section id="reviews" className="mt-12" data-pc-reviews="strip">
        {jsonLd && (
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
          />
        )}
        {showSamples && (
          <p className="mb-3 text-xs text-[var(--pc-muted)]">
            Sample reviews shown in preview only — live stores show real customer reviews.
          </p>
        )}
        <div className="flex flex-col gap-6 md:flex-row md:items-center md:gap-12 bg-[var(--pc-surface)] px-6 py-8 md:px-10 rounded-[var(--pc-radius)]">
          {displaySummary && displaySummary.count > 0 && (
            <div className="shrink-0">
              <p className="pc-heading text-5xl text-[var(--pc-text)] tabular-nums">
                {displaySummary.average.toFixed(1)} / 5
              </p>
              <p className="mt-2 text-sm text-[var(--pc-text)] tabular-nums">
                {displaySummary.count} {displaySummary.count === 1 ? "review" : "reviews"}
              </p>
            </div>
          )}
          <div className="min-w-0 flex-1">
            <h2 className="pc-heading text-2xl text-[var(--pc-text)]">Ratings &amp; reviews</h2>
            <p className="pc-heading mt-1 text-xl italic text-[var(--pc-text)]">
              {featured.title || featured.body}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 shrink-0">
            <button
              type="button"
              onClick={() => setFormOpen((v) => !v)}
              data-pc-write-review-btn="true"
              className="rounded-[var(--pc-radius)] border border-[var(--pc-border)] px-4 py-2 text-xs font-semibold text-[var(--pc-text)] hover:opacity-80"
            >
              Write a review
            </button>
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-expanded={expanded}
              className="text-sm text-[var(--pc-text)] hover:opacity-70"
            >
              {expanded ? "Hide reviews" : "Read all reviews"}
            </button>
          </div>
        </div>
        {successMessage && (
          <p className="mt-4 text-sm text-[var(--pc-text)]" role="status">
            {successMessage}
          </p>
        )}
        {renderForm()}
        {expanded && (
          <div className="mt-6 space-y-6">
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              {visibleReviews.map(renderReviewCard)}
            </div>
            {hasMore && (
              <div className="text-center">
                <button
                  type="button"
                  onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}
                  className="rounded-[var(--pc-radius)] border border-[var(--pc-border)] px-5 py-2 text-xs font-semibold text-[var(--pc-text)] hover:opacity-80"
                >
                  Show more
                </button>
              </div>
            )}
          </div>
        )}
      </section>
    );
  }

  return (
    <section
      id="reviews"
      className="mt-16 pt-12 border-t border-[var(--pc-border)]"
      data-pc-reviews="cards"
    >
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      )}
      {showSamples && (
        <p className="mb-3 text-xs text-[var(--pc-muted)]">
          Sample reviews shown in preview only — live stores show real customer reviews.
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
        <div>
          <h2 className="pc-heading text-2xl font-bold tracking-tight text-[var(--pc-text)]">
            Ratings &amp; reviews
          </h2>
          {displaySummary && displaySummary.count > 0 && (
            <div className="mt-1.5 flex items-center gap-2 text-sm text-[var(--pc-muted)] tabular-nums">
              <div className="flex items-center gap-0.5">
                {Array.from({ length: 5 }).map((_, idx) => (
                  <Star
                    key={idx}
                    className={`w-3.5 h-3.5 ${
                      idx < Math.round(displaySummary.average)
                        ? "fill-[var(--pc-text)] text-[var(--pc-text)]"
                        : "text-[var(--pc-muted)] opacity-50"
                    }`}
                  />
                ))}
              </div>
              <span>
                {displaySummary.average.toFixed(1)} / 5 · {displaySummary.count}{" "}
                {displaySummary.count === 1 ? "review" : "reviews"}
              </span>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={() => setFormOpen((v) => !v)}
          data-pc-write-review-btn="true"
          className="inline-flex items-center justify-center rounded-[var(--pc-radius)] border border-[var(--pc-border)] bg-[var(--pc-surface)] px-5 py-2.5 text-xs font-semibold text-[var(--pc-text)] hover:opacity-80 transition-opacity"
        >
          Write a review
        </button>
      </div>

      {successMessage && (
        <p className="mb-4 text-sm text-[var(--pc-text)]" role="status">
          {successMessage}
        </p>
      )}

      {renderForm()}

      <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-6">
        {visibleReviews.map(renderReviewCard)}
      </div>

      {hasMore && (
        <div className="mt-8 text-center">
          <button
            type="button"
            onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}
            className="rounded-[var(--pc-radius)] border border-[var(--pc-border)] bg-[var(--pc-surface)] px-6 py-2.5 text-xs font-semibold text-[var(--pc-text)] hover:opacity-80 transition-opacity"
          >
            Show more
          </button>
        </div>
      )}
    </section>
  );
}
