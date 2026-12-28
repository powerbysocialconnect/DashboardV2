import { getPlan, type PlanDefinition } from "./plans";

export type CanonicalPlanSlug =
  | "launch-store"
  | "starter-store"
  | "growth-store"
  | "premium-store"
  | "maintain-store"
  | "pro-store"
  | "custom-store"
  | "starter-site"
  | "basic-site"
  | "growth-site"
  | "maintain-site"
  | "premium-site"
  | "pro-site"
  | "custom-site"
  | "website-blog"
  | "website-store-blog"
  | "website-bookings-blog"
  | "stall-basic"
  | "stall-plus"
  | "stall-pro";

export const SLUG_ALIASES: Record<string, CanonicalPlanSlug> = {
  launch: "launch-store",
  "launch-store": "launch-store",
  "launch-store-free-plan": "launch-store",
  starter: "starter-store",
  "starter-store": "starter-store",
  "entry-online-store": "starter-store",
  growth: "growth-store",
  "growth-store": "growth-store",
  premium: "premium-store",
  "premium-store": "premium-store",
  maintain: "maintain-store",
  maintenance: "maintain-store",
  "maintain-store": "maintain-store",
  "maintenance-store": "maintain-store",
  "maintain-store-maintenance-plan": "maintain-store",
  pro: "pro-store",
  "pro-store": "pro-store",
  custom: "custom-store",
  "custom-store": "custom-store",
  "starter-site": "starter-site",
  "starter-free-trial": "starter-site",
  "starter-site-free-plan": "starter-site",
  "basic-site": "basic-site",
  "entry-website": "basic-site",
  "growth-site": "growth-site",
  "growth-website": "growth-site",
  "maintain-site": "maintain-site",
  "maintenance-site": "maintain-site",
  "maintain-site-maintenance-plan": "maintain-site",
  "premium-site": "premium-site",
  "premium-website": "premium-site",
  "pro-site": "pro-site",
  "pro-website": "pro-site",
  "custom-site": "custom-site",
  "website-blog": "website-blog",
  "website-and-blog": "website-blog",
  "website-store-blog": "website-store-blog",
  "website-and-store-and-blog": "website-store-blog",
  "website-bookings-blog": "website-bookings-blog",
  stall: "stall-basic",
  "stall-basic": "stall-basic",
  "stall-plus": "stall-plus",
  "stall-pro": "stall-pro",
};

/**
 * Normalizes any raw plan string (canonical slug, legacy display name, or known typo like "Premuim Store")
 * to a canonical plan slug, or null if unrecognized. Mirrors SQL `normalize_entitlement_plan`.
 */
export function normalizePlanSlug(
  planName: string | null | undefined
): CanonicalPlanSlug | null {
  if (!planName) return null;
  const cleaned = planName
    .toLowerCase()
    .replace(/premuim/g, "premium")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (!cleaned) return null;
  return SLUG_ALIASES[cleaned] ?? null;
}

/**
 * Single source of truth resolver for a store's plan from `stores.current_plan_name`.
 * Returns `{ slug: null, plan: null }` when no valid plan is set (never silently defaults).
 */
export function resolveStorePlan(
  store: { current_plan_name?: string | null } | null | undefined
): { slug: CanonicalPlanSlug | null; plan: PlanDefinition | null } {
  const slug = normalizePlanSlug(store?.current_plan_name);
  if (!slug) {
    return { slug: null, plan: null };
  }
  return {
    slug,
    plan: getPlan(slug),
  };
}
