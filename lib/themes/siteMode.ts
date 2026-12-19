import { getPlan, isRecognizedPlanName } from "@/lib/billing/plans";

export interface SiteModeStoreLike {
  branding?: Record<string, unknown> | null;
  current_plan_name?: string | null;
  isSiteMode?: boolean;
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
  if (!isRecognizedPlanName(planName)) return false;
  return getPlan(planName).maxProducts === 0;
}

export function isSiteModeStore(
  store?: SiteModeStoreLike | null,
  options?: SiteModeOptions | null
): boolean {
  if (typeof options?.maxProducts === "number") {
    return options.maxProducts === 0;
  }

  const planName = options?.planName ?? store?.current_plan_name;
  if (isRecognizedPlanName(planName)) {
    return getPlan(planName).maxProducts === 0;
  }

  if (typeof store?.isSiteMode === "boolean") {
    return store.isSiteMode;
  }

  return Boolean(
    store?.branding &&
      typeof store.branding === "object" &&
      (store.branding as Record<string, unknown>).kind === "site"
  );
}

export function shouldRedirectSiteModeCommercePage(
  store?: SiteModeStoreLike | null,
  entitlements?: { planSlug?: string | null; maxProducts?: number | null } | null
): boolean {
  // The effective plan (admin override first). Only a real plan may send an owner away.
  const plan = entitlements?.planSlug ?? store?.current_plan_name;
  if (!isRecognizedPlanName(plan)) return false;
  return entitlements?.maxProducts === 0 || isSitePlanName(plan);
}

/** No plan at all: the owner stays on the products pages and is told why they can't add one. */
export function hasNoProductPlan(
  entitlements?: { planSlug?: string | null; maxProducts?: number | null } | null
): boolean {
  return Boolean(entitlements) && !entitlements!.planSlug && entitlements!.maxProducts === 0;
}

export function isSiteModeSkippedSection(sectionType: string | null | undefined): boolean {
  if (!sectionType) return false;
  return SITE_MODE_SKIPPED_SECTIONS.has(sectionType);
}

export function isCommerceHref(href: string | null | undefined): boolean {
  if (!href) return false;
  const trimmed = href.trim();
  if (!trimmed) return false;

  let path = trimmed;
  if (/^https?:\/\//i.test(path)) {
    try {
      path = new URL(path).pathname;
    } catch {
      return false;
    }
  }

  const normalized = path.replace(/^\/store\/[^/]+/, "");
  return /^\/(collections|product|cart|checkout)(?:\/|$|\?|#)/i.test(normalized);
}

export const SITE_MODE_HIDDEN_ONBOARDING_TASKS = new Set([
  "add_products",
  "set_shipping",
  "connect_payments",
]);

export function filterOnboardingTasks<T extends { task_key: string }>(
  tasks: T[],
  isSiteMode = false
): T[] {
  if (!isSiteMode) return tasks;
  return tasks.filter((task) => !SITE_MODE_HIDDEN_ONBOARDING_TASKS.has(task.task_key));
}

/** Human plan name for a site-mode store, e.g. "Starter Site". Falls back to "Website". */
export function getSitePlanLabel(store?: SiteModeStoreLike | null): string {
  const planName = store?.current_plan_name;
  if (isRecognizedPlanName(planName)) {
    return getPlan(planName).displayName;
  }
  return "Website";
}

/**
 * Whether the frame must leave out the shop overlays (cart drawer, search panel, store menu): a website
 * plan store, a stall (it has its own cart drawer), or a website-only theme in the editor preview. A website-only theme on a selling store
 * keeps them, so the cart still works.
 */
export function hidesShopOverlays(
  isSiteMode: boolean,
  themeDef?: { websiteOnly?: boolean; stallOnly?: boolean } | null,
  isPreview = false
): boolean {
  return isSiteMode || Boolean(themeDef?.stallOnly) || (Boolean(themeDef?.websiteOnly) && isPreview);
}
