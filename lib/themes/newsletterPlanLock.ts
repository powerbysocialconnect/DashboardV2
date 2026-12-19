import { normalizePlanSlug, type CanonicalPlanSlug } from "../billing/resolveStorePlan";

/**
 * Newsletter sign-up is included with these plans. Every other plan is locked
 * unless the store owns the newsletter add-on.
 */
export const NEWSLETTER_INCLUDED_PLAN_SLUGS: ReadonlyArray<CanonicalPlanSlug> = [
  "pro-store",
  "custom-store",
  "pro-site",
  "custom-site",
];

/** Says whether a store owns the newsletter add-on. Injectable so tests can cover both answers. */
export type NewsletterAddonCheck = (storeId: string) => boolean | Promise<boolean>;

/**
 * No add-on can be bought yet (no table, Stripe product or price), so no store owns one.
 * Replace this once the founder approves the add-on.
 */
export const storeOwnsNewsletterAddon: NewsletterAddonCheck = () => false;

export interface NewsletterAccessInput {
  planName: string | null | undefined;
  hasAddon: boolean;
}

/**
 * Pure rule. A plan that is set but not recognised is locked, even with the add-on.
 * An empty plan is locked unless the add-on is owned. Included plans are always allowed.
 */
export function isNewsletterAllowed({ planName, hasAddon }: NewsletterAccessInput): boolean {
  const raw = typeof planName === "string" ? planName.trim() : "";
  if (!raw) return hasAddon;
  const slug = normalizePlanSlug(raw);
  if (!slug) return false;
  if (NEWSLETTER_INCLUDED_PLAN_SLUGS.includes(slug)) return true;
  return hasAddon;
}

/**
 * Server-side decision for one store. A failed add-on lookup counts as locked.
 */
export async function resolveNewsletterAllowed(
  store: { id: string; current_plan_name?: string | null },
  addonCheck: NewsletterAddonCheck = storeOwnsNewsletterAddon
): Promise<boolean> {
  let hasAddon = false;
  try {
    hasAddon = await addonCheck(store.id);
  } catch {
    return false;
  }
  return isNewsletterAllowed({ planName: store.current_plan_name, hasAddon });
}

type Json = unknown;

/**
 * Recursively removes the form link (`newsletterAction`) from any object and turns the
 * newsletter switch off on that object, so the link never reaches the page or client props.
 * Returns new objects; the input is not changed, so saved settings stay as they are.
 */
export function stripNewsletterLink<T extends Json>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripNewsletterLink(item)) as unknown as T;
  }
  if (value && typeof value === "object") {
    const source = value as Record<string, Json>;
    const hasLink = Object.prototype.hasOwnProperty.call(source, "newsletterAction");
    const hasSwitch = Object.prototype.hasOwnProperty.call(source, "showNewsletter");
    const copy: Record<string, Json> = {};
    for (const [key, child] of Object.entries(source)) {
      if (key === "newsletterAction") continue;
      copy[key] = stripNewsletterLink(child);
    }
    if (hasLink || hasSwitch) copy.showNewsletter = false;
    return copy as T;
  }
  return value;
}

/** Drops newsletter sections, so the layout leaves no gap. The saved sections are not touched. */
export function withoutNewsletterSections<T extends { type?: unknown }>(sections: T[] | null | undefined): T[] {
  if (!Array.isArray(sections)) return [];
  return sections.filter((section) => section?.type !== "newsletter");
}

export interface LockableStorefrontConfig {
  effectiveHomepageLayout: Array<{ type?: unknown }>;
  effectiveThemeSettings: unknown;
  themeConfig?: unknown;
  sectionOverrides?: unknown;
}

/**
 * Applies the plan lock to a live storefront config. When the newsletter is allowed the config is
 * returned as it is. When it is locked: newsletter sections are removed, the form link is stripped from
 * every settings object, and the newsletter switch is off.
 */
export function applyNewsletterLock<C extends LockableStorefrontConfig>(config: C, allowed: boolean): C {
  if (allowed) return config;
  return {
    ...config,
    effectiveHomepageLayout: stripNewsletterLink(withoutNewsletterSections(config.effectiveHomepageLayout)),
    effectiveThemeSettings: stripNewsletterLink(config.effectiveThemeSettings),
    themeConfig: stripNewsletterLink(config.themeConfig),
    sectionOverrides: stripNewsletterLink(config.sectionOverrides),
  };
}

/**
 * Decides newsletter access from the admin-loaded `access.store` (which includes `current_plan_name`,
 * unlike `config.store` loaded via `PUBLIC_STORE_SELECT`) and applies the lock to `resolved.config`.
 */
export async function applyStorefrontAccessNewsletterLock<
  C extends LockableStorefrontConfig,
  R extends { config: C },
>(
  accessStore: { id: string; current_plan_name?: string | null },
  resolved: R | null,
  addonCheck: NewsletterAddonCheck = storeOwnsNewsletterAddon
): Promise<R | null> {
  if (!resolved) return null;
  const allowed = await resolveNewsletterAllowed(accessStore, addonCheck);
  resolved.config = applyNewsletterLock(resolved.config, allowed);
  return resolved;
}
