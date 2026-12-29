"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { CartDrawer, type CartDrawerLook } from "@/components/themes/shared/CartDrawer";
import { useStorefront, useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { str, useKitSection } from "@/components/themes/shop-kit/shared";
import Icon from "./icons";

export default function ZureaCartDrawer() {
  const { isPreview } = useStorefront();
  const t = useUIStrings();
  const getStoreLink = useStoreLink();
  const words = useKitSection("cart_words");

  const look = useMemo<CartDrawerLook>(
    () => ({
      modal: true,
      // No line at all for a product without choices.
      variantText: (item) => item.variant_name ?? "",
      deliveryToggle: {
        label: str(words.deliveryLabel, "Delivery options"),
        icon: <Icon name="truck" size={16} />,
        openIcon: <Icon name="up" size={14} />,
        closedIcon: <Icon name="down" size={14} />,
      },
      chooseDeliveryButton: str(words.chooseDeliveryButton, "Choose delivery"),
      chooseDeliveryText: str(words.chooseDeliveryText, "Pick a delivery option to see your total."),
      deliveryBeforeDiscount: false,
      discountCollapsed: false,
      discountInFoot: true,
      footNote: <span className="zu-stripe-note">{str(words.secureLabel, "Secure checkout by Stripe")}</span>,
      empty: (close) => (
        <div data-pc-bag="empty" className="zu-drawer-empty">
          <h3 className="zu-drawer-empty-title">{str(words.emptyTitle, t.cartEmptyTitle)}</h3>
          <p className="zu-drawer-empty-copy">{t.cartEmptyDescription}</p>
          <Link href={getStoreLink("/collections/all")} onClick={close} className="zu-btn-primary">
            {str(words.emptyButton, t.continueShopping)}
          </Link>
        </div>
      ),
    }),
    [t, getStoreLink, words]
  );

  return (
    <div className="zu-bag" data-editor-section={isPreview ? "cart_words" : undefined}>
      <CartDrawer look={look} />
    </div>
  );
}
