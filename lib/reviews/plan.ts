import { getPlan, isRecognizedPlanName, planIncludesReviews } from "@/lib/billing/plans";
import { isStallPlanName } from "@/lib/stalls/plans";

export { planIncludesReviews };

export const REVIEWS_ADDON_SLUG = "reviews-monthly";
export const REVIEWS_ADDON_PRICE_GBP = 10;
export const REVIEWS_PAUSED_MESSAGE =
  "Reviews are paused. Upgrade or add Reviews for £10/month to show them again.";

/**
 * Website-only plans that have no products and never offer customer product reviews
 * (they keep their editable testimonials/reviews section instead).
 * Note: Starter Site (trial) is NOT in this set — it is eligible for the £10/month add-on.
 * Custom Site is NOT in this set — it includes reviews.
 */
const WEBSITE_ONLY_NO_REVIEWS_PLANS = new Set<string>([
  "basic-site",
  "entry-site",
  "growth-site",
  "maintenance-site",
  "premium-site",
  "pro-site",
  "website-blog",
  "website-bookings-blog",
]);

export function isWebsiteOnlyPlanForReviews(
  planNameOrSlug: string | null | undefined
): boolean {
  if (!planNameOrSlug || !isRecognizedPlanName(planNameOrSlug)) return false;
  const plan = getPlan(planNameOrSlug);
  return WEBSITE_ONLY_NO_REVIEWS_PLANS.has(plan.name);
}

/**
 * True when a store is on a lower shop plan (Launch, Entry, Growth, Store Maintenance,
 * Starter Site trial) that can add Reviews for £10/month.
 */
export function storeCanPurchaseReviewsAddon(
  store: { current_plan_name?: string | null } | null | undefined
): boolean {
  if (!store?.current_plan_name) return true;
  if (isWebsiteOnlyPlanForReviews(store.current_plan_name)) return false;
  return !planIncludesReviews(store.current_plan_name);
}

export interface StoreReviewsAccessInput {
  lane?: string | null;
  current_plan_name?: string | null;
  reviews_addon_active?: boolean | null;
}

/**
 * True when a store is allowed to show and manage live customer product reviews:
 * all Stall plans, plans that include reviews, OR the £10/month reviews add-on is active.
 * Always false on website-only plans.
 */
export function storeHasReviews(
  store: StoreReviewsAccessInput | null | undefined
): boolean {
  if (!store) return false;
  if (store.lane === "stall" || isStallPlanName(store.current_plan_name)) return true;
  if (isWebsiteOnlyPlanForReviews(store.current_plan_name)) return false;
  if (planIncludesReviews(store.current_plan_name)) return true;
  return store.reviews_addon_active === true;
}

/**
 * Stripe subscription status rule for the £10/month Reviews add-on:
 * keep reviews active while active, trialing, or past_due (grace while Stripe retries);
 * hide reviews only when deleted, canceled, or unpaid.
 */
export function isReviewsAddonSubscriptionActive(
  eventType: string,
  status: string | null | undefined
): boolean {
  if (eventType === "customer.subscription.deleted") return false;
  return status === "active" || status === "trialing" || status === "past_due";
}

export interface ReviewsAddonConfirmBanner {
  tone: "ok" | "info" | "err";
  text: string;
}

/**
 * Picks the honest dashboard banner after GET /api/dashboard/stores/[id]/reviews-addon?session_id=...
 * Never claims a payment was received when refused, never tells an owner Reviews is off when a
 * different active subscription is already on (409), and never promises activation on retryable errors.
 */
export function resolveReviewsAddonConfirmBanner(input: {
  ok: boolean;
  status: number | null;
  code?: string | null;
}): ReviewsAddonConfirmBanner {
  if (input.ok) {
    return {
      tone: "ok",
      text: "Reviews add-on is now active. Customer reviews are switched on for your store.",
    };
  }
  if (input.status === 409 && input.code === "different_active_subscription") {
    return {
      tone: "info",
      text: "Reviews is already active on this store. This older checkout link did not change your current subscription.",
    };
  }
  if (
    input.status === null ||
    input.status >= 500 ||
    (input.status === 409 && input.code === "concurrent_update")
  ) {
    return {
      tone: "info",
      text: "We couldn't confirm your Reviews add-on yet. Please refresh in a minute to check.",
    };
  }
  return {
    tone: "err",
    text: "This checkout link can't switch Reviews on. It may be cancelled, refunded, expired, or for another store.",
  };
}
