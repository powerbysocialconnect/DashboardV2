/**
 * Owner dashboard sidebar model. One job per tab, flat, beginner first:
 * Home / Orders / Products / Customers / Discounts / Messages / Online Store / Settings.
 * Pure data and helpers so the rules can be unit tested without React.
 */

import { siteWords } from "@/lib/dashboard/siteWords";

export type NavIconName =
  | "home"
  | "box"
  | "grid"
  | "orders"
  | "truck"
  | "users"
  | "discount"
  | "theme"
  | "settings"
  | "message"
  | "mail"
  | "star"
  | "calendar";

export interface NavChild {
  label: string;
  href: string;
  /** Hidden for sites that have no shop (site mode). */
  commerceOnly?: boolean;
  /** Shown only for sites without a shop (website plans). */
  siteOnly?: boolean;
  /** Link only; never highlighted (used for hash links into a page). */
  noActive?: boolean;
}

export interface NavItem {
  label: string;
  href: string;
  icon: NavIconName;
  commerceOnly?: boolean;
  /** Shown only for sites without a shop (website plans). */
  siteOnly?: boolean;
  children?: NavChild[];
}

export const DASHBOARD_NAV: NavItem[] = [
  { label: "Home", href: "/dashboard", icon: "home" },
  { label: "Bookings", href: "/dashboard/bookings", icon: "calendar", siteOnly: true },
  { label: "Orders", href: "/dashboard/orders", icon: "orders", commerceOnly: true },
  {
    label: "Products",
    href: "/dashboard/products",
    icon: "box",
    commerceOnly: true,
    children: [
      { label: "All products", href: "/dashboard/products" },
      { label: "Categories", href: "/dashboard/categories" },
    ],
  },
  { label: "Customers", href: "/dashboard/customers", icon: "users", commerceOnly: true },
  { label: "Reviews", href: "/dashboard/reviews", icon: "star", commerceOnly: true },
  { label: "Discounts", href: "/dashboard/discounts", icon: "discount", commerceOnly: true },
  { label: "Subscribers", href: "/dashboard/subscribers", icon: "mail" },
  { label: "Messages", href: "/dashboard/messages", icon: "message" },
  {
    label: "Online Store",
    href: "/dashboard/theme",
    icon: "theme",
    children: [
      { label: "Themes", href: "/dashboard/theme" },
      { label: "Pages", href: "/dashboard/pages" },
      { label: "Projects", href: "/dashboard/projects", siteOnly: true },
      { label: "Blog", href: "/dashboard/blog" },
      { label: "Menus", href: "/dashboard/navigation" },
    ],
  },
  {
    label: "Settings",
    href: "/dashboard/settings",
    icon: "settings",
    children: [
      { label: "Store details", href: "/dashboard/settings" },
      { label: "Brand and logo", href: "/dashboard/settings/brand" },
      { label: "Payments", href: "/dashboard/settings#payments", noActive: true, commerceOnly: true },
      { label: "Shipping", href: "/dashboard/shipping", commerceOnly: true },
      { label: "Domains", href: "/dashboard/domain" },
      { label: "Plan and billing", href: "/dashboard/billing" },
    ],
  },
];

/** Labels a website shows instead of the shop wording (WEBSITE_STANDARD.md section 2). */
const SITE_MODE_LABELS: Record<string, string> = {
  "Online Store": siteWords(true).navGroup,
  "Store details": `${siteWords(true).Site} details`,
};

const siteLabel = (label: string, isSiteMode: boolean) =>
  (isSiteMode && SITE_MODE_LABELS[label]) || label;

export function getNavTree(isSiteMode = false): NavItem[] {
  return DASHBOARD_NAV.filter(
    (item) => !(isSiteMode && item.commerceOnly) && !(!isSiteMode && item.siteOnly)
  ).map((item) => ({
    ...item,
    label: siteLabel(item.label, isSiteMode),
    children: item.children
      ?.filter((c) => !(isSiteMode && c.commerceOnly) && !(!isSiteMode && c.siteOnly))
      .map((c) => ({ ...c, label: siteLabel(c.label, isSiteMode) })),
  }));
}

/** Flat list of every reachable link (top level plus children), without hash links. */
export function flattenNav(isSiteMode = false): { label: string; href: string }[] {
  const seen = new Set<string>();
  const out: { label: string; href: string }[] = [];
  for (const item of getNavTree(isSiteMode)) {
    for (const entry of [item, ...(item.children ?? [])]) {
      const href = entry.href.split("#")[0];
      if (seen.has(href)) continue;
      seen.add(href);
      out.push({ label: entry.label, href });
    }
  }
  return out;
}

export function isPathActive(pathname: string, href: string): boolean {
  const base = href.split("#")[0];
  if (base === "/dashboard") return pathname === "/dashboard";
  return pathname === base || pathname.startsWith(`${base}/`);
}

/**
 * Child link highlight: the most specific child wins, so "Store details"
 * (/dashboard/settings) does not light up while on /dashboard/settings/brand.
 */
export function activeChildHref(pathname: string, children: NavChild[]): string | null {
  let best: string | null = null;
  for (const c of children) {
    if (c.noActive) continue;
    if (!isPathActive(pathname, c.href)) continue;
    if (best === null || c.href.length > best.length) best = c.href;
  }
  return best;
}

/** A top-level entry is "open" (shows its children) when the path is inside it. */
export function isGroupOpen(pathname: string, item: NavItem): boolean {
  if (isPathActive(pathname, item.href)) return true;
  return (item.children ?? []).some((c) => !c.noActive && isPathActive(pathname, c.href));
}
