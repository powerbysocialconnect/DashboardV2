/** Which dashboard addresses a stall uses. Stores and websites keep the normal dashboard. */

export const STALL_HOME = "/dashboard/stall";
export const STALL_SETUP = "/dashboard/stall/setup";

export const isStallPath = (pathname: string) => pathname === STALL_HOME || pathname.startsWith(`${STALL_HOME}/`);

/** Normal dashboard pages and the stall screen that replaces each one. */
const STALL_PAGE_FOR: Array<[string, string]> = [
  ["/dashboard/products", "/dashboard/stall/items"],
  ["/dashboard/orders", "/dashboard/stall/orders"],
  ["/dashboard/messages", "/dashboard/stall/messages"],
  ["/dashboard/subscribers", "/dashboard/stall/subscribers"],
  ["/dashboard/theme", "/dashboard/stall/theme"],
  ["/dashboard/billing", "/dashboard/stall/plan"],
  ["/dashboard/settings", "/dashboard/stall/settings"],
];

/** Where to send the owner instead, or null when the address is fine. */
export function stallDashboardRedirect(pathname: string, site: "stall" | "other" | "none"): string | null {
  if (pathname === STALL_SETUP || site === "other") return null;
  if (site === "none") return isStallPath(pathname) ? STALL_SETUP : null;
  if (isStallPath(pathname) || pathname === "/dashboard/theme/editor") return null;
  return STALL_PAGE_FOR.find(([from]) => pathname === from || pathname.startsWith(`${from}/`))?.[1] ?? STALL_HOME;
}

/**
 * Screens only the stall owner uses: billing, domains, payouts and the setup service.
 * A co-owner never sees them in the menu, and an address typed by hand goes back to the overview.
 */
export const CO_OWNER_BLOCKED_PATHS = [
  "/dashboard/stall/plan",
  "/dashboard/stall/domain",
  "/dashboard/stall/payouts",
  "/dashboard/stall/discounts",
  "/dashboard/stall/sales",
  "/dashboard/stall/custom-request",
  STALL_SETUP,
] as const;

export const isCoOwnerBlockedPath = (pathname: string) =>
  CO_OWNER_BLOCKED_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
