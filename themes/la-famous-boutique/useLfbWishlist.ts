"use client";

import { useCallback, useMemo } from "react";
import { useStorefrontOptional } from "@/components/themes/shared/ThemeFrame";
import { useStall } from "@/components/themes/stall-kit/StallContext";
import { useWishlist, type WishlistApi } from "@/lib/wishlist/useWishlist";

/** Sent when a heart is filled, so the layout can say where the item went. */
export const LFB_WISH_SAVED_EVENT = "lfb-wish-saved";

/**
 * Saved items on this device, the same list the shared /wishlist route reads.
 * Example items (previews and stalls without their first item) keep a list of their own,
 * so they never land in a real buyer's wishlist.
 * `enabled` is false when the /wishlist route is closed: hide the hearts then.
 */
export function useLfbWishlist(): WishlistApi & { enabled: boolean } {
  const { storeId, isSample } = useStall();
  const enabled = useStorefrontOptional()?.wishlistEnabled !== false;
  const list = useWishlist(isSample || !storeId ? "la-famous-boutique-example" : storeId);
  const { has, toggle: flip } = list;
  const toggle = useCallback(
    (id: string) => {
      const saving = !has(id);
      flip(id);
      if (saving) window.dispatchEvent(new Event(LFB_WISH_SAVED_EVENT));
    },
    [has, flip]
  );
  return useMemo(() => ({ ...list, toggle, enabled }), [list, toggle, enabled]);
}
