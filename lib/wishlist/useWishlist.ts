"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { parseWishlist, toggleWishlistId, wishlistStorageKey } from "./core";

/**
 * Device-only wishlist for one store (localStorage), shared by every
 * component on the page and kept in sync across tabs.
 */

const CHANGE_EVENT = "pc-wishlist-change";
const EMPTY: string[] = [];
const snapshots = new Map<string, { raw: string | null; ids: string[] }>();

function readIds(key: string): string[] {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(key);
  } catch {
    return EMPTY;
  }
  const cached = snapshots.get(key);
  if (cached && cached.raw === raw) return cached.ids;
  const ids = parseWishlist(raw);
  snapshots.set(key, { raw, ids });
  return ids;
}

function writeIds(key: string, ids: string[]) {
  try {
    window.localStorage.setItem(key, JSON.stringify(ids));
  } catch {
    // Storage full or blocked (private mode): keep working for this page view only.
    snapshots.set(key, { raw: JSON.stringify(ids), ids });
  }
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: key }));
}

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(CHANGE_EVENT, callback);
  };
}

export interface WishlistApi {
  ids: string[];
  count: number;
  has: (productId: string) => boolean;
  toggle: (productId: string) => void;
  remove: (productId: string) => void;
  clear: () => void;
}

export function useWishlist(storeId: string | null | undefined): WishlistApi {
  const key = storeId ? wishlistStorageKey(storeId) : "";
  const ids = useSyncExternalStore(
    subscribe,
    () => (key ? readIds(key) : EMPTY),
    () => EMPTY
  );

  const toggle = useCallback(
    (productId: string) => {
      if (!key) return;
      writeIds(key, toggleWishlistId(readIds(key), productId));
    },
    [key]
  );
  const remove = useCallback(
    (productId: string) => {
      if (!key) return;
      writeIds(key, readIds(key).filter((id) => id !== productId));
    },
    [key]
  );
  const clear = useCallback(() => {
    if (key) writeIds(key, []);
  }, [key]);

  return useMemo(() => {
    const set = new Set(ids);
    return { ids, count: ids.length, has: (id: string) => set.has(id), toggle, remove, clear };
  }, [ids, toggle, remove, clear]);
}
