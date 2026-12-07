/**
 * Readable product URLs: /product/<handle>. Handles are unique per store and are
 * generated in the database on insert (public.product_handle_base). This mirrors it.
 */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

function slug(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100)
    .replace(/-+$/g, "");
}

/** Same rule as the SQL function product_handle_base. */
export function handleFromName(name: string | null | undefined): string {
  return slug(name || "") || "product";
}

/** Merchant-typed handle → valid handle, or null when nothing usable is left. */
export function normalizeHandleInput(value: string | null | undefined): string | null {
  const h = slug(value || "");
  if (!h || isUuid(h)) return null;
  return h;
}

export function productPath(product: { id: string; handle?: string | null }): string {
  return `/product/${product.handle ? product.handle : product.id}`;
}
