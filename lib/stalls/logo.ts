/**
 * Shared stall logo resolver used by both the storefront (StallLayout) and
 * transactional order emails so the two can never drift.
 *
 * Precedence:
 * 1. Seller's own theme profile avatarImage (ignoring the theme's sample image)
 * 2. stores.logo_url
 * 3. Theme sample avatarImage only when isSample is true (demo/preview)
 */
export function resolveStallLogoUrl(input: {
  profileAvatar?: string | null;
  sampleAvatar?: string | null;
  storeLogoUrl?: string | null;
  isSample?: boolean;
}): string {
  const own = String(input.profileAvatar || "").trim();
  const sample = String(input.sampleAvatar || "").trim();
  if (own && own !== sample) return own;
  const fallback = String(input.storeLogoUrl || "").trim();
  if (fallback) return fallback;
  return input.isSample ? sample : "";
}

/**
 * Turns a relative path logo into an absolute URL using the stall origin.
 * Already-absolute URLs are returned unchanged.
 */
export function absolutizeLogoUrl(raw: string | null | undefined, origin: string | null | undefined): string | null {
  const value = String(raw || "").trim();
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return value;
  if (value.startsWith("/") && !value.startsWith("//") && origin) {
    const base = origin.trim().replace(/\/+$/, "");
    return `${base}${value}`;
  }
  return null;
}
