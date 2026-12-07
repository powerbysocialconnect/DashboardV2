/** Whether the storefront wishlist is on: theme supports it and the header's "Show wishlist" isn't off. */
export function isWishlistEnabled(
  themeDef: { supportsWishlist?: boolean } | null | undefined,
  sections: unknown[] | null | undefined,
  isSiteMode = false
): boolean {
  if (isSiteMode || !themeDef?.supportsWishlist) return false;
  const header = (sections || []).find(
    (s: any) => s && (s.type === "header" || s.id === "header")
  ) as { showWishlist?: unknown } | undefined;
  return header?.showWishlist !== false;
}
