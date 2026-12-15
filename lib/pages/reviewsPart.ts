/**
 * Reviews part: quote cards with optional stars, a name and a role.
 * Nothing is ever pre-filled. A new part is empty, and an empty part (or one with only
 * blank quotes) is hidden on the live store, so no made-up review can appear.
 * All values are plain text or a number from 1 to 5. No HTML or CSS is stored.
 */

export const REVIEWS_MAX_ITEMS = 12;
export const REVIEW_QUOTE_MAX = 400;
export const REVIEW_NAME_MAX = 80;
export const REVIEW_HEADING_MAX = 120;
export const REVIEW_STARS = [1, 2, 3, 4, 5] as const;

export interface ReviewItem {
  quote: string;
  name: string;
  role: string;
  /** 1 to 5, or 0 for no stars. */
  stars: number;
}

export interface ReviewFields {
  review_heading?: string;
  review_items?: Partial<ReviewItem>[];
}

function clip(v: unknown, max: number): string {
  return typeof v === "string" ? v.slice(0, max) : "";
}

function cleanStars(v: unknown): number {
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= 5 ? n : 0;
}

/** Every stored item, made safe and complete. Blank items are kept so the editor can show them. */
export function cleanReviewItems(raw: unknown): ReviewItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, REVIEWS_MAX_ITEMS).map((r) => {
    const o = (r && typeof r === "object" ? r : {}) as Record<string, unknown>;
    return {
      quote: clip(o.quote, REVIEW_QUOTE_MAX),
      name: clip(o.name, REVIEW_NAME_MAX),
      role: clip(o.role, REVIEW_NAME_MAX),
      stars: cleanStars(o.stars),
    };
  });
}

/** What the store shows: only items that have a real quote. */
export function readReviews(part: ReviewFields & Record<string, unknown>) {
  const items = cleanReviewItems(part.review_items).filter((i) => i.quote.trim().length > 0);
  return { heading: clip(part.review_heading, REVIEW_HEADING_MAX), items };
}

/** Checks a reviews part. Returns true or an error message. */
export function validateReviewFields(p: ReviewFields & Record<string, unknown>): true | string {
  if (p.review_heading !== undefined && typeof p.review_heading !== "string") return "Reviews heading must be words";
  if (typeof p.review_heading === "string" && p.review_heading.length > REVIEW_HEADING_MAX) return `Keep the reviews heading under ${REVIEW_HEADING_MAX} characters`;
  if (p.review_items !== undefined) {
    if (!Array.isArray(p.review_items)) return "Reviews must be a list";
    if (p.review_items.length > REVIEWS_MAX_ITEMS) return `Add up to ${REVIEWS_MAX_ITEMS} reviews`;
    for (const r of p.review_items) {
      if (!r || typeof r !== "object") return "Each review must have a quote";
      if (typeof r.quote !== "string" || (r.name !== undefined && typeof r.name !== "string") || (r.role !== undefined && typeof r.role !== "string")) return "Each review needs words for the quote, name and role";
      if (r.quote.length > REVIEW_QUOTE_MAX) return `Keep each quote under ${REVIEW_QUOTE_MAX} characters`;
      if ((r.name ?? "").length > REVIEW_NAME_MAX || (r.role ?? "").length > REVIEW_NAME_MAX) return `Keep names and roles under ${REVIEW_NAME_MAX} characters`;
      if (r.stars !== undefined && (!Number.isInteger(r.stars) || r.stars < 0 || r.stars > 5)) return "Stars must be 1 to 5, or none";
    }
  }
  return true;
}
