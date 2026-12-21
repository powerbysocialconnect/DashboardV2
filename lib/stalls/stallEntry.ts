/**
 * Stall entry links: the demo's "Start your free stall" button, the register page and the setup page
 * all pass the same plan and theme, so a signed-in seller lands on stall setup with that theme picked.
 */
import { resolvePostLoginPath } from "@/lib/auth/callbackNext";
import { getStallPlanLimits, type StallPlanTier } from "@/lib/stalls/plans";

const THEME_CODE = /^[a-z0-9][a-z0-9-]{0,63}$/;
const DEFAULT_DASHBOARD_ORIGIN = "https://dashboard.pixeocommerce.com";
/** Public marketing website origin (client-safe; mirrors PIXEO_SITE_URL in lib/email/render.ts). */
export const PIXEO_SITE_URL = "https://www.pixeocommerce.com";
export const PIXEO_STALLS_PLANS_URL = `${PIXEO_SITE_URL}/stalls#plans`;

/** The dashboard's public origin, from NEXT_PUBLIC_APP_URL, the same source the emails use. */
export function stallDashboardOrigin(): string {
  return (process.env.NEXT_PUBLIC_APP_URL || DEFAULT_DASHBOARD_ORIGIN).replace(/\/+$/, "");
}

/** A theme code from a URL, or null. Only lowercase letters, digits and dashes are kept. */
export function parseStallThemeParam(raw: string | null | undefined): string | null {
  const value = (raw || "").trim().toLowerCase();
  return THEME_CODE.test(value) ? value : null;
}

/** The theme is only preselected when it is a theme this plan can select in setup. */
export function pickSetupTheme(
  raw: string | null | undefined,
  themes: readonly { code: string; selectable: boolean }[]
): string | null {
  const code = parseStallThemeParam(raw);
  if (!code) return null;
  return themes.some((t) => t.code === code && t.selectable) ? code : null;
}

export function buildStallSetupPath(plan: StallPlanTier, theme?: string | null): string {
  const safeTheme = parseStallThemeParam(theme);
  return `/dashboard/stall/setup?plan=${plan}${safeTheme ? `&theme=${encodeURIComponent(safeTheme)}` : ""}`;
}

export function buildStallPlanPath(plan: Exclude<StallPlanTier, "basic">, theme?: string | null): string {
  const safeTheme = parseStallThemeParam(theme);
  return `/dashboard/stall/plan?plan=${plan}${safeTheme ? `&theme=${encodeURIComponent(safeTheme)}` : ""}`;
}

/** Server-side Stripe Checkout return URLs carrying the chosen plan and optional validated theme code. */
export function buildStallPlanCheckoutUrls(
  origin: string,
  tier: Exclude<StallPlanTier, "basic">,
  theme?: string | null
): { successUrl: string; cancelUrl: string } {
  const safeOrigin = origin.replace(/\/+$/, "");
  const safeTheme = parseStallThemeParam(theme);
  const themeQuery = safeTheme ? `&theme=${encodeURIComponent(safeTheme)}` : "";
  const base = `${safeOrigin}/dashboard/stall/plan`;
  return {
    successUrl: `${base}?subscribed=${tier}${themeQuery}`,
    cancelUrl: `${base}?cancelled=1&plan=${tier}${themeQuery}`,
  };
}

const PLAN_RANK: Record<StallPlanTier, number> = { basic: 0, plus: 1, pro: 2 };

/**
 * Where stall setup lands after creating the stall.
 * When a non-admin seller asked for Plus/Pro and the new stall is still on a lower plan,
 * send them straight to /dashboard/stall/plan so they can review and confirm the plan.
 * Basic and admin setups keep going directly to /dashboard/stall/items/new.
 */
export function resolvePostSetupPath(input: {
  wantedPlan: StallPlanTier | null | undefined;
  createdPlanName?: string | null;
  theme?: string | null;
  isAdmin?: boolean;
}): string {
  const wanted = input.wantedPlan;
  if (!input.isAdmin && (wanted === "plus" || wanted === "pro")) {
    const createdTier = getStallPlanLimits(input.createdPlanName).tier;
    if (PLAN_RANK[createdTier] < PLAN_RANK[wanted]) {
      return buildStallPlanPath(wanted, input.theme);
    }
  }
  return "/dashboard/stall/items/new";
}

/** Register link. An empty origin gives a relative link, for when the page is already on the dashboard. */
export function stallRegisterHref(opts: { plan: StallPlanTier; theme?: string | null; origin?: string }): string {
  const safeTheme = parseStallThemeParam(opts.theme);
  const query = `stall=${opts.plan}${safeTheme ? `&theme=${encodeURIComponent(safeTheme)}` : ""}`;
  return `${(opts.origin ?? "").replace(/\/+$/, "")}/register?${query}`;
}

/**
 * Where the register page sends a user who is already signed in. Null means stay on the form.
 * With stall intent, everyone (admins included) goes straight to stall setup. Without it, the login rules apply;
 * an admin with no destination goes to /login for the Merchant/Admin picker.
 */
export function resolveRegisterRedirect(input: {
  signedIn: boolean;
  isAdmin: boolean;
  plan: StallPlanTier | null;
  theme?: string | null;
  next?: string | null;
}): string | null {
  if (!input.signedIn) return null;
  if (input.plan) return buildStallSetupPath(input.plan, input.theme);
  return resolvePostLoginPath(input.next, { isAdmin: input.isAdmin }) ?? "/login";
}
