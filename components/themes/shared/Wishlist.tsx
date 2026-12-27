"use client";

import React from "react";
import Link from "next/link";
import { Heart } from "lucide-react";
import { cn } from "@/lib/utils";
import { useWishlist } from "@/lib/wishlist/useWishlist";
import { useStorefrontOptional, useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";

/**
 * Universal wishlist UI shared by every theme that sets `supportsWishlist`.
 * Renders nothing when the theme or the header's "Show wishlist" toggle is off.
 * Colours come from theme tokens; themes restyle via [data-pc-wishlist-*] hooks.
 */

function useWishlistContext() {
  const ctx = useStorefrontOptional();
  const enabled = Boolean(ctx?.wishlistEnabled);
  const storeId: string | null = ctx?.store?.id ?? null;
  return { enabled, storeId };
}

export function WishlistButton({
  productId,
  variant = "overlay",
  className,
}: {
  productId: string;
  /** "overlay": round icon over a product image. "inline": icon + label, for product pages. */
  variant?: "overlay" | "inline";
  className?: string;
}) {
  const { enabled, storeId } = useWishlistContext();
  const wishlist = useWishlist(storeId);
  const t = useUIStrings();
  if (!enabled || !productId) return null;

  const saved = wishlist.has(productId);
  const label = saved ? t.savedToWishlist : t.addToWishlist;
  // A saved button shows its state; screen readers and tooltips also hear what a click does.
  const action = saved ? `${t.savedToWishlist}, ${t.removeFromWishlist.toLowerCase()}` : t.addToWishlist;

  return (
    <button
      type="button"
      data-pc-wishlist-button={variant}
      data-saved={saved ? "true" : "false"}
      aria-pressed={saved}
      aria-label={action}
      title={action}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        wishlist.toggle(productId);
      }}
      className={cn(
        "inline-flex items-center justify-center text-[var(--pc-text)] transition-opacity [@media(hover:hover)]:hover:opacity-70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--pc-accent)]",
        variant === "overlay"
          ? "h-11 w-11 rounded-full bg-[color-mix(in_srgb,var(--pc-bg)_85%,transparent)] backdrop-blur-sm"
          : "min-h-11 gap-2 px-1 text-[14px]",
        className
      )}
    >
      <Heart
        aria-hidden="true"
        className="h-[18px] w-[18px]"
        fill={saved ? "currentColor" : "none"}
        strokeWidth={1.75}
      />
      {variant === "inline" ? <span>{label}</span> : null}
    </button>
  );
}

/** Header link to /wishlist with a live count. `display` lets text-label headers match their style. */
export function WishlistLink({
  display = "icon",
  className,
  icon,
  countClassName,
  onClick,
}: {
  display?: "icon" | "text";
  className?: string;
  /** The theme's own heart, in place of the standard one. */
  icon?: React.ReactNode;
  /** The theme's own look for the saved count. */
  countClassName?: string;
  onClick?: () => void;
}) {
  const { enabled, storeId } = useWishlistContext();
  const wishlist = useWishlist(storeId);
  const getStoreLink = useStoreLink();
  const t = useUIStrings();
  if (!enabled) return null;

  const label = `${t.wishlist} (${wishlist.count})`;

  return (
    <Link
      href={getStoreLink("/wishlist")}
      data-pc-wishlist-link={display}
      aria-label={label}
      onClick={onClick}
      className={cn(
        "relative inline-flex min-h-11 shrink-0 items-center justify-center text-[var(--pc-text)] transition-opacity [@media(hover:hover)]:hover:opacity-60",
        display === "icon" ? "w-11" : "whitespace-nowrap text-[15px]",
        className
      )}
    >
      {display === "text" ? (
        <span className="inline-flex items-center gap-1.5">
          <Heart aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
          {label}
        </span>
      ) : (
        <>
          {icon ?? <Heart aria-hidden="true" className="h-5 w-5" strokeWidth={1.75} />}
          {wishlist.count > 0 ? (
            <span
              data-pc-wishlist-count
              className={
                countClassName ??
                "absolute right-0.5 top-1 min-w-[18px] rounded-full bg-[var(--pc-accent)] px-1 text-center text-[10px] font-bold leading-[18px] text-[var(--pc-accent-text)] tabular-nums"
              }
            >
              {wishlist.count}
            </span>
          ) : null}
        </>
      )}
    </Link>
  );
}
