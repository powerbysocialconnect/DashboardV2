"use client";

/** The "Added to bag" panel: the line just added, then View bag and Checkout. Closes itself after a few seconds. */
import React, { useEffect, useRef } from "react";
import Link from "next/link";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { str, useKitSection } from "@/components/themes/shop-kit/shared";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { isSiteModeStore } from "@/lib/themes/siteMode";
import { formatPrice } from "@/lib/currency";
import { Icon } from "./icons";
import { useShellClass } from "./shell";

const AUTO_CLOSE_MS = 7000;

export default function Bag() {
  const { isCartOpen, closeCart } = useUI();
  const ctx = useStorefront();
  const w = useKitSection("cart_words");
  const cart = useCart();
  const getStoreLink = useStoreLink();
  const panel = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const before = useRef<HTMLElement | null>(null);
  useShellClass("panel-open", isCartOpen);

  const arm = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(closeCart, AUTO_CLOSE_MS);
  };

  useEffect(() => {
    if (!isCartOpen) return;
    before.current = document.activeElement as HTMLElement | null;
    const frame = requestAnimationFrame(() => panel.current?.querySelector<HTMLElement>(".btn")?.focus({ preventScroll: true }));
    arm();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeCart();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer.current);
      window.removeEventListener("keydown", onKey);
      if (panel.current?.contains(document.activeElement)) before.current?.focus?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isCartOpen]);

  if (ctx.isSiteMode || isSiteModeStore(ctx.store) || ctx.cartDrawerConfig?.cartType === "page") return null;

  // pc-allow: platform GBP currency fallback
  const money = (n: number) => formatPrice(n, ctx.currency ?? "GBP");
  const last: any = cart.items[cart.items.length - 1];
  const title = str(w.addedTitle, "Added to bag");

  return (
    <>
      <div className={isCartOpen ? "atb__ov open" : "atb__ov"} onClick={closeCart} />
      <div
        ref={panel}
        className={isCartOpen ? "atb open" : "atb"}
        role="dialog"
        aria-label={title}
        aria-live="polite"
        inert={!isCartOpen}
        onMouseEnter={() => clearTimeout(timer.current)}
        onMouseLeave={() => isCartOpen && arm()}
        onFocus={() => clearTimeout(timer.current)}
        onBlur={() => isCartOpen && arm()}
      >
        <div className="atb__h">
          <b>
            <Icon name="check" />
            {title}
          </b>
          <button className="atb__x" type="button" aria-label={str(w.closeLabel, "Close")} onClick={closeCart}>
            <Icon name="close" />
          </button>
        </div>
        {last ? (
          <div className="atb__r">
            <div className="im">{last.image ? <img src={last.image} alt="" /> : null}</div>
            <div>
              <b>{last.name}</b>
              {last.variant_name ? <span>{String(last.variant_name).replaceAll(" / ", " · ")}</span> : null}
              <em>{money(last.price)}</em>
            </div>
          </div>
        ) : null}
        <div className="atb__btn">
          <Link className="btn btn--out" href={getStoreLink("/cart")} onClick={closeCart}>
            {str(w.viewBagLabel, "VIEW BAG")}
          </Link>
          <Link className="btn" href={getStoreLink("/cart")} onClick={closeCart}>
            {str(w.checkoutShortLabel, "CHECKOUT")}
          </Link>
        </div>
      </div>
    </>
  );
}
