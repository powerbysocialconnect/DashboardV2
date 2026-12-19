import type { StoreMenuItem } from "./types";
import { isSafeLinkUrl } from "../themes/linkValue";

export interface NavPage {
  id?: string;
  title: string;
  /** Legacy page slug (kept for backward compatibility; empty for external URLs) */
  slug: string;
  /** Resolved storefront path or external URL (e.g. "/about", "/collections/skincare", "https://...") */
  href?: string;
  openInNewTab?: boolean;
  /** Added by the platform (for example the website Work link), not chosen by the owner in Menus. */
  auto?: boolean;
  children?: NavPage[];
}

/**
 * Normalizes a resolved menu href for the storefront router:
 * - Store pages are routed at `/<slug>` (so `/pages/<slug>` -> `/<slug>`)
 * - Categories (`/collections/<slug>`), products (`/product/<handle>`), and safe
 *   custom/external URLs are preserved as-is.
 */
export function normalizeStorefrontMenuHref(rawHref: string | undefined): string {
  const trimmed = (rawHref || "").trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("/pages/")) {
    const slug = trimmed.slice("/pages/".length).replace(/^\/+/, "");
    return slug ? `/${slug}` : "/";
  }
  return trimmed;
}

/**
 * Converts resolved `StoreMenuItem[]` (from `loadResolvedStoreMenus`) into `NavPage[]`
 * consumed by `ThemeFrame`, `NavSidebar`, and all theme headers/footers.
 * Preserves item order, `openInNewTab`, and one level of dropdown `children`.
 */
export function menuItemsToNavPages(items: StoreMenuItem[]): NavPage[] {
  const mapItem = (item: StoreMenuItem, allowChildren: boolean): NavPage | null => {
    if (item.targetMissing) return null;
    const href = normalizeStorefrontMenuHref(item.resolvedHref);
    const children =
      allowChildren && Array.isArray(item.children) && item.children.length > 0
        ? item.children
            .map((child) => mapItem(child, false))
            .filter((c): c is NavPage => c !== null)
        : undefined;

    if (!href && (!children || children.length === 0)) return null;

    const effectiveHref = href || children?.[0]?.href || "";
    const slug =
      effectiveHref.startsWith("/") && !effectiveHref.startsWith("//")
        ? effectiveHref.replace(/^\/+/, "")
        : "";

    return {
      id: item.id,
      title: item.label,
      slug,
      href: effectiveHref,
      openInNewTab: Boolean(item.openInNewTab),
      ...(children && children.length > 0 ? { children } : {}),
    };
  };

  return items
    .map((item) => mapItem(item, true))
    .filter((p): p is NavPage => p !== null);
}

/**
 * Resolves the final anchor href & external/new-tab flags for a `NavPage`.
 */
export function resolveNavPageLink(
  page: NavPage,
  getStoreLink: (path: string) => string
): { href: string; external: boolean; openInNewTab: boolean } {
  const raw = (page.href || (page.slug ? `/${page.slug.replace(/^\/+/, "")}` : "")).trim();
  const openInNewTab = Boolean(page.openInNewTab);

  if (!raw) {
    return { href: getStoreLink("/"), external: false, openInNewTab };
  }

  // In-page hash anchors stay as raw "#..." links without store prefixing
  if (raw.startsWith("#")) {
    return {
      href: isSafeLinkUrl(raw) ? raw : getStoreLink("/"),
      external: false,
      openInNewTab,
    };
  }

  // Internal store paths ("/about", "/collections/skincare", etc.)
  if (raw.startsWith("/") && !raw.startsWith("//")) {
    return {
      href: getStoreLink(raw),
      external: false,
      openInNewTab,
    };
  }

  // External & protocol anchors (https:, http:, mailto:, tel:, etc.)
  if (isSafeLinkUrl(raw)) {
    return {
      href: raw,
      external: true,
      openInNewTab,
    };
  }

  return { href: getStoreLink("/"), external: false, openInNewTab };
}
