import { PLANS, UNIQUE_PLANS, type PlanSlug } from "../billing/plans";

const emoji = new RegExp("[\\p{Extended_Pictographic}\\uFE0F\\u200D]", "gu");

function cleanPlanName(name: string) {
  return name.replace(emoji, "").replace(/\(free plan\)/gi, "").replace(/\s+/g, " ").trim();
}

// PLANS also holds alias keys ("launch-store" for "launch"); every key and name resolves to the plan's own name.
const knownNames = new Map(
  Object.entries(PLANS).flatMap(([key, plan]) => [
    [key, plan.name as PlanSlug] as const,
    [cleanPlanName(plan.displayName).toLowerCase(), plan.name as PlanSlug] as const,
  ])
);
// The name saved on records from before the plan was called Pro Website.
knownNames.set("pro site", "pro-site");

/** One filter entry per plan, with the same slugs normalizePlanName returns. */
export const PLAN_FILTER_OPTIONS = UNIQUE_PLANS.map((plan) => ({ value: plan.name, label: plan.displayName }));

export function normalizePlanName(raw: string | null): { slug: PlanSlug | null; label: string } {
  const cleaned = cleanPlanName(raw ?? "");
  const slug = knownNames.get(cleaned.toLowerCase().replace(/\bpremuim\b/g, "premium")) ?? null;
  return { slug, label: slug ? PLANS[slug].displayName : cleaned || "—" };
}
