/**
 * Storefront wishlist — pure helpers (no React, no window).
 * The wishlist is device-only: a list of product ids in localStorage, per store.
 * Order is oldest → newest; when full, the oldest id is dropped.
 */

export const WISHLIST_MAX = 100;

export function wishlistStorageKey(storeId: string): string {
  return `pc_wishlist_${storeId}`;
}

export function parseWishlist(raw: string | null | undefined): string[] {
  if (!raw) return [];
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const item of value) {
    if (typeof item !== "string" || item.length === 0 || item.length > 200) continue;
    if (seen.has(item)) continue;
    seen.add(item);
    ids.push(item);
  }
  return ids.length > WISHLIST_MAX ? ids.slice(ids.length - WISHLIST_MAX) : ids;
}

export function toggleWishlistId(ids: readonly string[], id: string): string[] {
  if (!id) return [...ids];
  if (ids.includes(id)) return ids.filter((x) => x !== id);
  const next = [...ids, id];
  return next.length > WISHLIST_MAX ? next.slice(next.length - WISHLIST_MAX) : next;
}
