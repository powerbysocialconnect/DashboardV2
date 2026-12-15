/**
 * The subscription that pays for one site. `store_billing_settings` names it. The owner's profile
 * holds the account's own subscription, so it only counts when the owner has one site.
 */
export interface SubscriptionFields {
  stripe_subscription_id: string | null;
  subscription_plan: string | null;
  subscription_status: string | null;
  subscription_frequency: string | null;
}

export interface SiteSubscription {
  plan: string | null;
  status: string | null;
  frequency: string | null;
  subscriptionId: string | null;
}

const ENDED = new Set(["canceled", "cancelled", "incomplete_expired"]);

export function siteSubscription({
  sitePlan,
  billing,
  account,
  ownerSiteCount,
}: {
  /** stores.current_plan_name */
  sitePlan: string | null | undefined;
  billing: SubscriptionFields | null | undefined;
  account: SubscriptionFields | null | undefined;
  ownerSiteCount: number;
}): SiteSubscription {
  const source = billing?.stripe_subscription_id ? billing : ownerSiteCount <= 1 ? account : null;
  const ended = ENDED.has(source?.subscription_status ?? "");
  if (source?.stripe_subscription_id && (!ended || !sitePlan)) {
    return {
      plan: source.subscription_plan ?? sitePlan ?? null,
      status: source.subscription_status,
      frequency: source.subscription_frequency,
      subscriptionId: source.stripe_subscription_id,
    };
  }
  // A plan without a running subscription: the £1 trial, or a plan that our team gave.
  if (sitePlan) return { plan: sitePlan, status: "active", frequency: null, subscriptionId: null };
  const own = ownerSiteCount <= 1 ? account : null;
  return {
    plan: own?.subscription_plan ?? null,
    status: own?.subscription_status ?? null,
    frequency: own?.subscription_frequency ?? null,
    subscriptionId: null,
  };
}
