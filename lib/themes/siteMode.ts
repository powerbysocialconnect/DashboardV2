import { getPlan } from "@/lib/billing/plans";

export interface SiteModeStoreLike {
  branding?: Record<string, unknown> | null;
  current_plan_name?: string | null;
}

export interface SiteModeOptions {
  maxProducts?: number | null;
  planName?: string | null;
}

const SITE_MODE_SKIPPED_SECTIONS = new Set([
  "featured_products",
  "category_grid",
]);

export function isSitePlanName(planName: string | null | undefined): boolean {
  if (!planName) return false;
  return getPlan(planName).maxProducts === 0;
}

export function isSiteModeStore(
  store?: SiteModeStoreLike | null,
  options?: SiteModeOptions | null
): boolean {
  if (
    store?.branding &&
    typeof store.branding === "object" &&
    (store.branding as Record<string, unknown>).kind === "site"
  ) {
    return true;
  }

  if (options?.maxProducts === 0) {
    return true;
  }

  const planName = options?.planName ?? store?.current_plan_name;
  return isSitePlanName(planName);
}

export function isSiteModeSkippedSection(sectionType: string | null | undefined): boolean {
  if (!sectionType) return false;
  return SITE_MODE_SKIPPED_SECTIONS.has(sectionType);
}
