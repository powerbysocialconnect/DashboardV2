"use client";

/**
 * Cart drawer of the streetwear themes. The money, delivery, discount and Stripe logic is the
 * shared drawer's own; this gives it the new layout, empty state and dialog behaviour.
 */
import React, { useMemo } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import "./streetwear-kit.css";
import { CartDrawer, type CartDrawerLook } from "@/components/themes/shared/CartDrawer";
import { useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { WheeledCartIcon, type CartIconVariant } from "./CartIcon";

export interface StreetCartDrawerProps {
  icon?: CartIconVariant;
  shopAllLabel?: string;
}

export default function StreetCartDrawer({ icon = "stillblock", shopAllLabel = "Shop all" }: StreetCartDrawerProps) {
  const t = useUIStrings();
  const getStoreLink = useStoreLink();
  const look = useMemo<CartDrawerLook>(
    () => ({
      modal: true,
      deliveryRow: true,
      deliveryBeforeDiscount: true,
      discountCollapsed: true,
      actionIcon: <ArrowRight aria-hidden />,
      empty: (close) => (
        <div data-pc-bag="empty" className="sw-empty">
          <WheeledCartIcon variant={icon} />
          <h3 className="pc-heading">{t.cartEmptyTitle}</h3>
          <p>{t.cartEmptyDescription}</p>
          <Link href={getStoreLink("/collections/all")} onClick={close} className="sw-primary">
            <span>{shopAllLabel}</span>
            <ArrowRight aria-hidden />
          </Link>
          <button type="button" className="sw-quiet" onClick={close}>
            {t.continueShopping}
          </button>
        </div>
      ),
    }),
    [icon, shopAllLabel, t, getStoreLink]
  );
  return (
    <div className="sw-bag">
      <CartDrawer look={look} />
    </div>
  );
}
