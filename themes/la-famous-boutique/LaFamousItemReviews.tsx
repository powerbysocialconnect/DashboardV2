"use client";

import React, { useEffect, useState } from "react";
import type { StallItemReview } from "@/components/themes/stall-kit/StallItemPage";
import { useStall } from "@/components/themes/stall-kit/StallContext";
import { lfbSectionAttrs } from "./sectionColours";

const EMPTY_REVIEWS: StallItemReview[] = [];

export function LaFamousItemReviews({
  productId,
  initialReviews = EMPTY_REVIEWS,
}: {
  productId: string;
  initialReviews?: StallItemReview[];
}) {
  const { isPreview, storeId, sectionStyle } = useStall();
  const [reviews, setReviews] = useState<StallItemReview[]>(initialReviews);
  const [canReview, setCanReview] = useState(false);
  const [open, setOpen] = useState(false);
  const [orderId, setOrderId] = useState("");
  const [authorName, setAuthorName] = useState("");
  const [authorEmail, setAuthorEmail] = useState("");
  const [rating, setRating] = useState(5);
  const [body, setBody] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    setReviews(initialReviews);
  }, [initialReviews]);

  useEffect(() => {
    if (isPreview || !storeId || !productId) return;
    let cancelled = false;
    fetch(
      `/api/storefront/reviews?storeId=${encodeURIComponent(storeId)}&productId=${encodeURIComponent(productId)}`
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (cancelled || !json) return;
        if (Array.isArray(json.reviews) && initialReviews.length === 0) {
          setReviews(json.reviews);
        }
        setCanReview(Boolean(json.canReview));
        if (typeof json.eligibleOrderId === "string") setOrderId(json.eligibleOrderId);
        if (typeof json.buyerEmail === "string") setAuthorEmail(json.buyerEmail);
        if (typeof json.buyerName === "string") setAuthorName(json.buyerName);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isPreview, storeId, productId, initialReviews.length]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isPreview || !storeId) {
      setError("Theme preview mode: reviews are disabled here.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/storefront/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeId,
          productId,
          orderId,
          authorName,
          authorEmail,
          rating,
          body,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Could not submit your review.");
      } else {
        if (json.review) {
          setReviews((prev) => [json.review as StallItemReview, ...prev]);
        }
        setCanReview(false);
        setSuccess(true);
        setBody("");
      }
    } catch {
      setError("Network error while submitting review.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section
      className="lfb-rev"
      data-pc-section="reviews"
      data-editor-section={isPreview ? "reviews" : undefined}
      aria-label="Buyer reviews"
      {...lfbSectionAttrs(sectionStyle("reviews") || sectionStyle("catalog"))}
    >
      <div className="lfb-rev-h">
        <h2>Buyer Reviews{reviews.length > 0 ? ` (${reviews.length})` : ""}</h2>
        {!isPreview && storeId && canReview ? (
          <button
            type="button"
            className="lfb-lk"
            onClick={() => {
              setSuccess(false);
              setError(null);
              setOpen((v) => !v);
            }}
          >
            {open ? "CANCEL" : "LEAVE A REVIEW"}
          </button>
        ) : null}
      </div>

      {success ? (
        <p className="lfb-rev-note" role="status">
          Thanks! Your verified buyer review is now published.
        </p>
      ) : null}

      {open ? (
        <form className="lfb-rev-form" onSubmit={handleSubmit}>
          <div className="lfb-rev-row">
            <span>Rating</span>
            <div className="lfb-rev-stars" role="radiogroup" aria-label="Star rating">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={rating === n}
                  aria-label={`${n} ${n === 1 ? "star" : "stars"}`}
                  className={n <= rating ? "is-on" : undefined}
                  onClick={() => setRating(n)}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill={n <= rating ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                  </svg>
                </button>
              ))}
            </div>
          </div>
          <label className="lfb-rev-field">
            <span>Name</span>
            <input type="text" required value={authorName} onChange={(e) => setAuthorName(e.target.value)} />
          </label>
          <label className="lfb-rev-field">
            <span>Your review</span>
            <textarea
              rows={3}
              required
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="How was the item and delivery?"
            />
          </label>
          {error ? <p className="lfb-rev-err" role="alert">{error}</p> : null}
          <button type="submit" className="lfb-btn lfb-rev-submit" disabled={submitting}>
            {submitting ? "PUBLISHING..." : "PUBLISH REVIEW"}
          </button>
        </form>
      ) : null}

      {reviews.length === 0 ? (
        <p className="lfb-rev-empty">No buyer reviews yet.</p>
      ) : (
        <div className="lfb-rev-list">
          {reviews.map((r) => (
            <article key={r.id} className="lfb-rev-card">
              <div className="lfb-rev-meta">
                <span className="lfb-rev-stars" aria-label={`${r.rating} out of 5 stars`}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <svg key={n} width="13" height="13" viewBox="0 0 24 24" fill={n <= r.rating ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                    </svg>
                  ))}
                </span>
                <strong>{r.author}</strong>
                {r.verified ? <span className="lfb-rev-verified">Verified buyer</span> : null}
              </div>
              <p>{r.body}</p>
              {r.ownerReply ? (
                <div className="lfb-rev-reply">
                  <strong>Seller reply</strong>
                  <p>{r.ownerReply}</p>
                </div>
              ) : null}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
