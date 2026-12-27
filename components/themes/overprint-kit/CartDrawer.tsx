"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { CartDrawer, type CartDrawerLook } from "@/components/themes/shared/CartDrawer";
import { useStorefront, useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { str, useKitSection } from "@/components/themes/shop-kit/shared";
import Icon from "./icons";
import PromoPopup from "./PromoPopup";

export default function OverprintCartDrawer() {
  const { isPreview } = useStorefront();
  const t = useUIStrings();
  const getStoreLink = useStoreLink();
  const words = useKitSection("cart_words");
  const look = useMemo<CartDrawerLook>(
    () => ({
      modal: true,
      deliveryToggle: {
        label: str(words.deliveryLabel, "Delivery options"),
        icon: <Icon name="truck" />,
        openIcon: <Icon name="up" />,
        closedIcon: <Icon name="down" />,
      },
      chooseDeliveryButton: str(words.chooseDeliveryButton, "Choose delivery"),
      chooseDeliveryText: str(words.chooseDeliveryText, "Pick a delivery option to see your total."),
      deliveryBeforeDiscount: false,
      discountCollapsed: false,
      discountInFoot: true,
      actionIcon: <Icon name="right" className="op-btn-arrow" />,
      footNote: <span className="op-stripe-note">{str(words.secureLabel, "Secure checkout by Stripe")}</span>,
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
    [t, getStoreLink, words]
  );

  return (
    <>
      <div className="op-bag" data-editor-section={isPreview ? "cart_words" : undefined}>
        <CartDrawer look={look} />
      </div>
      <PromoPopup />
    </>
  );
}
