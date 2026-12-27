"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { CartDrawer, type CartDrawerLook } from "@/components/themes/shared/CartDrawer";
import { useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import Icon from "./icons";
import PromoPopup from "./PromoPopup";

export default function OverprintCartDrawer() {
  const t = useUIStrings();
  const getStoreLink = useStoreLink();
  const look = useMemo<CartDrawerLook>(
    () => ({
      modal: true,
      deliveryToggle: {
        label: "Delivery options",
        icon: <Icon name="truck" />,
        openIcon: <Icon name="up" />,
        closedIcon: <Icon name="down" />,
      },
      chooseDeliveryButton: "Choose delivery",
      chooseDeliveryText: "Pick a delivery option to see your total.",
      deliveryBeforeDiscount: false,
      discountCollapsed: false,
      discountInFoot: true,
      actionIcon: <Icon name="right" className="op-btn-arrow" />,
      footNote: <span className="op-stripe-note">Secure checkout by Stripe</span>,
      empty: (close) => (
        <div data-pc-bag="empty" className="op-cart-empty">
          <img src="/themes/overprint/empty/empty-cart.svg" alt="" width={174} height={152} className="op-cart-empty__art" />
          <h3 className="op-cart-empty__title">{t.cartEmptyTitle}</h3>
          <p className="op-cart-empty__copy">{t.cartEmptyDescription}</p>
          <Link href={getStoreLink("/collections/all")} onClick={close} className="op-btn-stamp">
            <span>{t.continueShopping}</span>
            <Icon name="right" className="op-btn-arrow" />
          </Link>
        </div>
      ),
    }),
    [t, getStoreLink]
  );

  return (
    <>
      <div className="op-bag">
        <CartDrawer look={look} />
      </div>
      <PromoPopup />
    </>
  );
}
