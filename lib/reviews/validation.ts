import type { Review, ReviewSummary } from "./types";

export const REVIEW_TITLE_MAX = 120;
export const REVIEW_BODY_MIN = 5;
export const REVIEW_BODY_MAX = 2000;
export const REVIEW_AUTHOR_MIN = 2;
export const REVIEW_AUTHOR_MAX = 80;
export const REVIEW_REPLY_MAX = 1500;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Strips HTML tags and control characters from user- or owner-submitted review text.
 */
export function sanitizeReviewText(raw: unknown, maxLength: number): string {
  if (typeof raw !== "string") return "";
  return raw
    .replace(/<[^>]*>/g, "")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .replace(/\r\n?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, maxLength);
}

export interface ValidatedReviewInput {
  rating: number;
  title: string | null;
  body: string;
  authorName: string;
  authorEmail: string;
}

export type ReviewValidationResult =
  | { ok: true; data: ValidatedReviewInput; honeypot?: false }
  | { ok: true; honeypot: true }
  | { ok: false; error: string };

export function validateReviewSubmission(raw: Record<string, unknown>): ReviewValidationResult {
  // Honeypot field: bots fill it, humans never see it.
  if (typeof raw.website === "string" && raw.website.trim().length > 0) {
    return { ok: true, honeypot: true };
  }

  const ratingNum = Number(raw.rating);
  if (!Number.isInteger(ratingNum) || ratingNum < 1 || ratingNum > 5) {
    return { ok: false, error: "Please choose a star rating between 1 and 5." };
  }

  const body = sanitizeReviewText(raw.body, REVIEW_BODY_MAX);
  if (body.length < REVIEW_BODY_MIN) {
    return { ok: false, error: `Please write at least ${REVIEW_BODY_MIN} characters for your review.` };
  }

  const titleRaw = sanitizeReviewText(raw.title, REVIEW_TITLE_MAX);
  const title = titleRaw.length > 0 ? titleRaw : null;

  const authorName = sanitizeReviewText(raw.authorName, REVIEW_AUTHOR_MAX);
  if (authorName.length < REVIEW_AUTHOR_MIN) {
    return { ok: false, error: "Please enter your name." };
  }

  const authorEmail =
    typeof raw.authorEmail === "string" ? raw.authorEmail.trim().toLowerCase().slice(0, 254) : "";
  if (!authorEmail || !EMAIL_RE.test(authorEmail)) {
    return { ok: false, error: "Please enter a valid email address." };
  }

  return {
    ok: true,
    data: {
      rating: ratingNum,
      title,
      body,
      authorName,
      authorEmail,
    },
  };
}

export function buildReviewSummary(ratings: readonly number[]): ReviewSummary | null {
  const valid = ratings.filter((r) => Number.isFinite(r) && r >= 1 && r <= 5);
  if (valid.length === 0) return null;
  const sum = valid.reduce((acc, r) => acc + r, 0);
  return {
    average: Math.round((sum / valid.length) * 10) / 10,
    count: valid.length,
  };
}

/**
 * Builds Schema.org Product AggregateRating + Review JSON-LD for published reviews.
 * Returns null when there are 0 published reviews (never emits fabricated ratings).
 */
export function buildProductReviewJsonLd(args: {
  productName: string;
  productUrl?: string;
  summary: ReviewSummary | null;
  reviews: readonly Review[];
}): Record<string, unknown> | null {
  if (!args.summary || args.summary.count <= 0 || args.reviews.length === 0) {
    return null;
  }

  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: args.productName,
    ...(args.productUrl ? { url: args.productUrl } : {}),
    aggregateRating: {
      "@type": "AggregateRating",
      ratingValue: args.summary.average.toFixed(1),
      reviewCount: args.summary.count,
      bestRating: "5",
      worstRating: "1",
    },
    review: args.reviews.slice(0, 20).map((r) => ({
      "@type": "Review",
      author: {
        "@type": "Person",
        name: r.author,
      },
      datePublished: r.createdAt,
      ...(r.title ? { name: r.title } : {}),
      reviewBody: r.body,
      reviewRating: {
        "@type": "Rating",
        ratingValue: String(r.rating),
        bestRating: "5",
        worstRating: "1",
      },
    })),
  };
}

/**
 * Serializes JSON-LD safely for embedding inside a <script type="application/ld+json"> tag,
 * escaping "<" (prevents "</script>" breakout) and Unicode line/paragraph separators.
 */
export function serializeReviewJsonLd(jsonLd: Record<string, unknown>): string {
  return JSON.stringify(jsonLd)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

/**
 * Escapes LIKE/ILIKE wildcard characters (%, _, \) so user input is matched literally.
 */
export function escapeIlikePattern(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

// Simple sliding-window rate limiter per IP and per email (5 submissions / 15 min)
const RATE_WINDOW_MS = 15 * 60 * 1000;
const RATE_MAX_PER_KEY = 5;
const rateBuckets = new Map<string, number[]>();

export function checkReviewRateLimit(key: string, now = Date.now()): boolean {
  const recent = (rateBuckets.get(key) ?? []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX_PER_KEY) {
    rateBuckets.set(key, recent);
    return false;
  }
  recent.push(now);
  rateBuckets.set(key, recent);
  return true;
}
