"use client";

import React from "react";
import { useStorefront, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { useWishlist } from "@/lib/wishlist/useWishlist";
import Icon from "./icons";

/** Heart button; shows nothing when the owner turns the wishlist off. */
export default function WishButton({ product, className, children }: { product: any; className: string; children?: (saved: boolean) => React.ReactNode }) {
  const { store, wishlistEnabled } = useStorefront();
  const wishlist = useWishlist(store?.id ?? null);
  const t = useUIStrings();
  if (!wishlistEnabled || !product?.id) return null;
  const saved = wishlist.has(product.id);
  const label = saved ? t.removeFromWishlist : t.addToWishlist;
  return (
    <button
      type="button"
      className={className}
      aria-pressed={saved}
      aria-label={children ? undefined : `${label}: ${product.name}`}
      data-pc-wishlist-button=""
      data-saved={saved ? "true" : "false"}
      onClick={() => wishlist.toggle(product.id)}
    >
      <Icon name="heart" />
      {children ? children(saved) : null}
    </button>
  );
}
