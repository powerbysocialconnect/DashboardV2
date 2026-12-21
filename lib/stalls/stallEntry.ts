/**
 * Stall entry links: the demo's "Start your free stall" button, the register page and the setup page
 * all pass the same plan and theme, so a signed-in seller lands on stall setup with that theme picked.
 */
import { resolvePostLoginPath } from "@/lib/auth/callbackNext";
import type { StallPlanTier } from "@/lib/stalls/plans";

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
