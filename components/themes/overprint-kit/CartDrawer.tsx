"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { CartDrawer, type CartDrawerLook } from "@/components/themes/shared/CartDrawer";
import { useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";

export default function OverprintCartDrawer() {
  const t = useUIStrings();
  const getStoreLink = useStoreLink();
  const look = useMemo<CartDrawerLook>(
    () => ({
      modal: true,
      deliveryRow: true,
      deliveryBeforeDiscount: false,
      discountCollapsed: false,
      actionIcon: <ArrowRight size={17} aria-hidden="true" />,
      footNote: <span className="op-stripe-note">Secure checkout by Stripe</span>,
      empty: (close) => (
        <div data-pc-bag="empty" className="op-cart-empty">
          <img src="/themes/overprint/empty/empty-cart.svg" alt="" width={174} height={152} className="op-cart-empty-art" />
          <h3 className="op-cart-empty-title">{t.cartEmptyTitle || "YOUR CART IS EMPTY"}</h3>
          <p className="op-cart-empty-copy">{t.cartEmptyDescription || "Find your next piece in New Drops."}</p>
          <Link href={getStoreLink("/collections/all")} onClick={close} className="op-btn">
            <span>{t.continueShopping || "Shop New Drops"}</span>
            <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </div>
      ),
    }),
    [t, getStoreLink]
  );

  return (
    <div className="op-bag">
      <CartDrawer look={look} />
    </div>
  );
}
