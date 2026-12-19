/**
 * Stall to Store upgrade (Batch 4b).
 *
 * Store plans are bought on pixeocommerce.com, not here, so this never charges. A stall can become a
 * Store once the owner has a real Store subscription on it. Until then the answer is a pointer to the
 * pricing page. The upgrade keeps everything the stall has (items, orders, reviews, theme purchases).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { siteSubscription, type SubscriptionFields } from "@/lib/billing/siteSubscription";
import { isStallPlanName } from "./plans";

export const STORE_PRICING_URL = "https://www.pixeocommerce.com/pricing";
const PAID_STATUSES = new Set(["active", "trialing", "past_due"]);

export type UpgradeEligibility =
  | { eligible: true; planName: string }
  | { eligible: false; reason: "NO_STORE_PLAN" | "STALL_PLAN_ONLY" | "PAYMENT_PROBLEM"; url: string };

/** A real Stripe subscription on a non-stall plan is what makes the upgrade possible. */
export function stallUpgradeEligibility(input: {
  sitePlan: string | null | undefined;
  billing: SubscriptionFields | null | undefined;
  account: SubscriptionFields | null | undefined;
  ownerSiteCount: number;
}): UpgradeEligibility {
  const sub = siteSubscription(input);
  const url = STORE_PRICING_URL;
  if (!sub.subscriptionId || !sub.plan) return { eligible: false, reason: "NO_STORE_PLAN", url };
  if (isStallPlanName(sub.plan)) return { eligible: false, reason: "STALL_PLAN_ONLY", url };
  if (!PAID_STATUSES.has(sub.status ?? "")) return { eligible: false, reason: "PAYMENT_PROBLEM", url };
  return { eligible: true, planName: sub.plan };
}

export async function loadUpgradeEligibility(
  admin: SupabaseClient,
  store: { id: string; owner_id: string; current_plan_name?: string | null }
): Promise<UpgradeEligibility> {
  const [billing, profile, sites] = await Promise.all([
    admin
      .from("store_billing_settings")
      .select("stripe_subscription_id, subscription_plan, subscription_status, subscription_frequency")
      .eq("store_id", store.id)
      .maybeSingle(),
    admin
      .from("profiles")
      .select("stripe_subscription_id, subscription_plan, subscription_status, subscription_frequency")
      .eq("id", store.owner_id)
      .maybeSingle(),
    admin.from("stores").select("id").eq("owner_id", store.owner_id).is("trashed_at", null),
  ]);
  if (billing.error || profile.error || sites.error) {
    throw new Error("Could not check the owner's plan");
  }
  return stallUpgradeEligibility({
    sitePlan: store.current_plan_name,
    billing: billing.data as SubscriptionFields | null,
    account: profile.data as SubscriptionFields | null,
    ownerSiteCount: sites.data?.length ?? 1,
  });
}

/**
 * Turns the stall into a Store. Products, orders and reviews stay; theme purchases stay on record. The
 * stall plan subscription (if any) is set to end with its paid period, so the seller is not charged twice.
 */
export async function upgradeStallToStore(
  admin: SupabaseClient,
  stripe: { subscriptions: { update: (id: string, p: { cancel_at_period_end: boolean }) => Promise<unknown> } },
  store: { id: string; lane?: string | null },
  planName: string
): Promise<{ upgraded: true }> {
  if (store.lane !== "stall") throw new Error("Not a stall");
  const { data: sub } = await admin
    .from("stall_subscriptions")
    .select("stripe_subscription_id, status")
    .eq("store_id", store.id)
    .maybeSingle();
  if (sub?.stripe_subscription_id && ["active", "trialing", "past_due"].includes(sub.status)) {
    await stripe.subscriptions.update(sub.stripe_subscription_id, { cancel_at_period_end: true });
  }
  const { data, error } = await admin
    .from("stores")
    .update({
      lane: null,
      current_plan_name: planName,
      plan_source: "stripe",
      gifted_until: null,
      gifted_by: null,
    })
    .eq("id", store.id)
    .eq("lane", "stall")
    .select("id");
  if (error || !data || data.length === 0) throw new Error("Could not upgrade the stall");
  return { upgraded: true };
}
