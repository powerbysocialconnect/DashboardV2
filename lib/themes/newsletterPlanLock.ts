import type { CanonicalPlanSlug } from "../billing/resolveStorePlan";

/**
 * Newsletter sign-up is included on all plans (stores, websites, and stalls).
 * Exports are kept so existing imports continue to resolve cleanly.
 */
export const NEWSLETTER_INCLUDED_PLAN_SLUGS: ReadonlyArray<CanonicalPlanSlug> = [
  "launch-store",
  "starter-store",
  "growth-store",
  "premium-store",
  "maintain-store",
  "pro-store",
  "custom-store",
  "starter-site",
  "basic-site",
  "growth-site",
  "maintain-site",
  "premium-site",
  "pro-site",
  "custom-site",
  "website-blog",
  "website-store-blog",
  "website-bookings-blog",
  "stall-basic",
  "stall-plus",
  "stall-pro",
];

export type NewsletterAddonCheck = (storeId: string) => boolean | Promise<boolean>;

export const storeOwnsNewsletterAddon: NewsletterAddonCheck = () => true;

export interface NewsletterAccessInput {
  planName: string | null | undefined;
  hasAddon: boolean;
}

export function isNewsletterAllowed(_input: NewsletterAccessInput): boolean {
  return true;
}

export async function resolveNewsletterAllowed(
  _store: { id: string; current_plan_name?: string | null },
  _addonCheck: NewsletterAddonCheck = storeOwnsNewsletterAddon
): Promise<boolean> {
  return true;
}

type Json = unknown;

export function stripNewsletterLink<T extends Json>(value: T): T {
  return value;
}

export function withoutNewsletterSections<T extends { type?: unknown }>(sections: T[] | null | undefined): T[] {
  return Array.isArray(sections) ? sections : [];
}

export interface LockableStorefrontConfig {
  effectiveHomepageLayout: Array<{ type?: unknown }>;
  effectiveThemeSettings: unknown;
  themeConfig?: unknown;
  sectionOverrides?: unknown;
}

export function applyNewsletterLock<C extends LockableStorefrontConfig>(config: C, _allowed: boolean): C {
  return config;
}

export async function applyStorefrontAccessNewsletterLock<
  C extends LockableStorefrontConfig,
  R extends { config: C },
>(
  _accessStore: { id: string; current_plan_name?: string | null },
  resolved: R | null,
  _addonCheck: NewsletterAddonCheck = storeOwnsNewsletterAddon
): Promise<R | null> {
  return resolved;
}
