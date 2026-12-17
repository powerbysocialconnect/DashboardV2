/**
 * Builds a storefront path.
 * - When `shortUrls` is true (visitor is on the store's own host: <sub>.pixeocommerce.com,
 *   <sub>.localhost, or a custom domain), returns the clean short path ("/", "/collections/all", etc.).
 * - When `shortUrls` is false (dashboard/platform preview path or /theme-preview/[code]),
 *   prefixes with `/store/${subdomain}`.
 */
export function formatStoreLink(
  path: string,
  subdomain: string,
  shortUrls: boolean
): string {
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  if (shortUrls || !subdomain) {
    return cleanPath;
  }
  // pc-allow: single getStoreLink implementation
  return `/store/${subdomain}${cleanPath}`;
}
