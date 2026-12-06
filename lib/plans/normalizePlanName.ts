import { PLANS, type PlanSlug } from "../billing/plans";

const emoji = new RegExp("[\\p{Extended_Pictographic}\\uFE0F\\u200D]", "gu");

function cleanPlanName(name: string) {
  return name.replace(emoji, "").replace(/\(free plan\)/gi, "").replace(/\s+/g, " ").trim();
}

const plans = Object.keys(PLANS) as PlanSlug[];
const knownNames = new Map(
  plans.flatMap((slug) => [
    [slug, slug] as const,
    [cleanPlanName(PLANS[slug].displayName).toLowerCase(), slug] as const,
  ])
);

export function normalizePlanName(raw: string | null): { slug: PlanSlug | null; label: string } {
  const cleaned = cleanPlanName(raw ?? "");
  const slug = knownNames.get(cleaned.toLowerCase().replace(/\bpremuim\b/g, "premium")) ?? null;
  return { slug, label: slug ? PLANS[slug].displayName : cleaned || "—" };
}
