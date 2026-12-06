const entryPlans = new Set(["launch-store", "starter-store", "starter-site", "basic-site"]);
const teamPlans = new Set([
  "premium-store", "maintain-store", "pro-store", "custom-store",
  "maintain-site", "pro-site", "custom-site", "starter-complete", "pro-complete", "elite-complete",
]);
const aliases = new Map([
  ["launch", "launch-store"], ["launch-store-free-plan", "launch-store"],
  ["starter", "starter-store"], ["premium", "premium-store"], ["premuim-store", "premium-store"],
  ["maintain", "maintain-store"], ["maintenance", "maintain-store"], ["maintenance-store", "maintain-store"],
  ["maintain-store-maintenance-plan", "maintain-store"], ["store-maintenance", "maintain-store"],
  ["starter-free-trial", "starter-site"], ["starter-site-free-plan", "starter-site"],
  ["maintenance-site", "maintain-site"], ["maintain-site-maintenance-plan", "maintain-site"],
  ["pro", "pro-store"], ["custom", "custom-store"],
]);

type Billing = {
  subscription_plan?: string | null;
  stripe_subscription_id?: string | null;
  subscription_status?: string | null;
  subscription_current_period_end?: string | null;
  has_used_launch_store?: boolean | null;
  has_used_starter_site?: boolean | null;
  launch_store_payment_date?: string | null;
  starter_site_payment_date?: string | null;
};

type StorePlan = {
  current_plan_name?: string | null;
  billing_status?: string | null;
  grace_ends_at?: string | null;
};

export const choosePlan = "Choose a plan to go live.";
export const publicationPending = "Your store goes live when our team publishes it.";

function canonicalPlan(value?: string | null) {
  const slug = value?.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  if (!slug) return null;
  const plan = aliases.get(slug) ?? slug;
  return entryPlans.has(plan) || teamPlans.has(plan) ? plan : null;
}

export function getActivePublishPlan(
  store: StorePlan,
  billing: Billing | null,
  override: { plan_slug: string; expires_at: string } | null,
  now = Date.now(),
) {
  const stillActive = (value?: string | null) => Boolean(value && Date.parse(value) > now);
  const over = stillActive(override?.expires_at) ? canonicalPlan(override?.plan_slug) : null;
  if (over) return over;
  if (store.billing_status === "suspended") return null;

  const plan = canonicalPlan(billing?.subscription_plan);
  if (plan && billing?.stripe_subscription_id && ["active", "trialing"].includes(billing.subscription_status ?? "")
    && stillActive(billing.subscription_current_period_end)) return plan;

  if (["grace", "past_due", "canceled"].includes(store.billing_status ?? "") && stillActive(store.grace_ends_at)) {
    return canonicalPlan(store.current_plan_name) ?? plan;
  }

  const purchases = [
    { slug: "launch-store", used: billing?.has_used_launch_store, paid: billing?.launch_store_payment_date },
    { slug: "starter-site", used: billing?.has_used_starter_site, paid: billing?.starter_site_payment_date },
  ];
  const purchased = purchases.filter(({ used, paid }) => used && paid && Date.parse(paid) + 90 * 86400000 > now);
  return purchased.find(({ slug }) => slug === plan)?.slug ?? purchased[0]?.slug ?? null;
}

export function requiresPublishedVision(plan: string) {
  return teamPlans.has(plan);
}
