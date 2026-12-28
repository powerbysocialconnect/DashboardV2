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
const PAID_STATUSES = new Set(["active", "trialing"]);

/**
 * Every name a plan that sells goes by: the website's store plans and the bundles with a store in them.
 * Keep in step with isStorePlan in the website's lib/billing/stallUpgrade.ts (lib/plans.ts names).
 */
const STORE_PLAN_NAMES = new Set(
  [
    "launch-store", "launch", "Launch Store", "🚀 Launch Store", "🚀 Launch Store (Free Plan)",
    "starter-store", "starter", "Starter Store", "⚡ Starter Store", "🌱 Starter Store", "Entry Online Store",
    "growth-store", "Growth Store",
    "premium-store", "premium", "Premium Store", "💎 Premium Store",
    "maintain-store", "maintain", "maintenance", "Maintenance Store", "🛡️ Maintenance Store",
    "pro-store", "pro", "Pro Store", "👑 Pro Store", "🏆 Pro Store",
    "custom-store", "custom", "Custom Store", "🏛️ Custom Store", "✨ Custom Store",
    "website-store-blog", "Website + Store + Blog", "Website, Store and Blog",
    "custom-site", "Custom Site",
  ].map((name) => name.toLowerCase())
);

export function isStorePlan(name: string | null | undefined): boolean {
  return STORE_PLAN_NAMES.has((name ?? "").trim().toLowerCase().replace(/premuim/g, "premium"));
}

type LatestInvoice = { status?: string | null; amount_remaining?: number | null } | string | null | undefined;

/** Stripe can call a subscription active while its first or latest invoice is still unpaid. Same rule as the website. */
export function isReallyPaid(status: string, latestInvoice: LatestInvoice): boolean {
  if (!PAID_STATUSES.has(status)) return false;
  if (!latestInvoice) return true;
  if (typeof latestInvoice === "string") return false;
  return latestInvoice.status === "paid" || latestInvoice.amount_remaining === 0;
}

type SubscriptionReader = {
  subscriptions: {
    retrieve: (id: string, params: { expand: string[] }) => Promise<{ status: string; latest_invoice?: unknown }>;
  };
};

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
  if (!isStorePlan(sub.plan)) return { eligible: false, reason: "NO_STORE_PLAN", url };
  if (!PAID_STATUSES.has(sub.status ?? "")) return { eligible: false, reason: "PAYMENT_PROBLEM", url };
  return { eligible: true, planName: sub.plan };
}

export async function loadUpgradeEligibility(
  admin: SupabaseClient,
  store: { id: string; owner_id: string; current_plan_name?: string | null },
  stripe: SubscriptionReader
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
  const input = {
    sitePlan: store.current_plan_name,
    billing: billing.data as SubscriptionFields | null,
    account: profile.data as SubscriptionFields | null,
    ownerSiteCount: sites.data?.length ?? 1,
  };
  const result = stallUpgradeEligibility(input);
  if (!result.eligible) return result;
  // The stored status can say active before the money arrives, so Stripe is asked about the invoice.
  const live = await stripe.subscriptions.retrieve(siteSubscription(input).subscriptionId!, {
    expand: ["latest_invoice"],
  });
  return isReallyPaid(live.status, live.latest_invoice as LatestInvoice)
    ? result
    : { eligible: false, reason: "PAYMENT_PROBLEM", url: STORE_PRICING_URL };
}

/**
 * Turns the stall into a Store in one all-or-nothing database move (upgrade_stall_to_store). Items,
 * orders and reviews stay, postage and codes are copied to the store side, and the stall keeps its design.
 * The stall plan subscription (if any) is first set to end with its paid period, so the seller is not
 * charged twice. Safe to call again: a site that already moved is left as it is.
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
  const { error } = await admin.rpc("upgrade_stall_to_store", { p_store_id: store.id, p_plan: planName });
  if (error) throw new Error("Could not upgrade the stall");
  return { upgraded: true };
}
