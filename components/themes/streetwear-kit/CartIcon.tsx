"use client";

/** The wheeled cart of the streetwear themes, its positive-only count badge and a header button. */
import React from "react";
import "./streetwear-kit.css";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";

export type CartIconVariant = "stillblock" | "kerbline";

export function WheeledCartIcon({ variant = "stillblock", className }: { variant?: CartIconVariant; className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      width="22"
      height="22"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      data-cart-icon={variant}
    >
      {variant === "kerbline" ? (
        <>
          <path d="M2 4h3l2.5 10h11.8l2.2-7H6" />
          <path d="M8 14l-1 3h12" />
          <circle cx="9" cy="20" r="1" />
          <circle cx="18" cy="20" r="1" />
        </>
      ) : (
        <>
          <path d="M2.5 4.5h2.8l2.1 10h11.3l2.8-7.6H6.1" />
          <circle cx="9" cy="19" r="1.35" />
          <circle cx="17.5" cy="19" r="1.35" />
        </>
      )}
    </svg>
  );
}

/** Nothing at all for zero or an unknown count. */
export function CartCountBadge({ count }: { count: number }) {
  if (!(count > 0)) return null;
  return (
    <span className="sw-badge" aria-hidden="true">
      {count > 99 ? "99+" : count}
    </span>
  );
}

/** For a theme that draws its own header: opens the drawer, 44px, count in its accessible name. */
export function CartButton({ variant, label = "Cart", className = "" }: { variant?: CartIconVariant; label?: string; className?: string }) {
  const { openCart } = useUI();
  const { itemCount } = useCart();
  return (
    <button
      type="button"
      className={`sw-cart-button ${className}`}
      onClick={openCart}
      aria-label={itemCount > 0 ? `${label} (${itemCount})` : label}
    >
      <WheeledCartIcon variant={variant} />
      <CartCountBadge count={itemCount} />
    </button>
  );
}
