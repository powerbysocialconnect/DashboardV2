/**
 * A theme's preset footer links point at pages the owner may never publish ("/about",
 * "/size-guide"). On a live website such a link would be a 404, so it is left out.
 */

/** First address segments that are routes of the storefront, not owner pages. */
const ROUTES = new Set(["blog", "cart", "checkout", "collections", "orders", "product", "success", "wishlist"]);

/**
 * True for an internal link to an owner page that is not published. Unknown lists (theme preview,
 * a failed read) hide nothing, and other links (home, routes, anchors, external) always stay.
 */
export function isUnpublishedPageLink(link: unknown, publishedSlugs: unknown): boolean {
  if (!Array.isArray(publishedSlugs) || typeof link !== "string") return false;
  const raw = link.trim();
  if (!raw.startsWith("/") || raw.startsWith("//")) return false;
  const [first = "", second, ...rest] = raw.split(/[?#]/)[0].split("/").filter(Boolean);
  const slug = first === "pages" && second ? second : first;
  const nested = first === "pages" ? rest.length > 0 : second !== undefined;
  if (!slug || nested || ROUTES.has(slug)) return false;
  return !publishedSlugs.includes(slug);
}
