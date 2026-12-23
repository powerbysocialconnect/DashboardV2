"use client";

import React from "react";
import { ArrowRight, ShoppingBag } from "lucide-react";
import { CartDrawer } from "@/components/themes/shared/CartDrawer";
import { useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import Link from "next/link";

/** Lacelle restyle of the shared CartDrawer (uses shared cart, delivery, discount & Stripe checkout). */
export default function LacelleCartDrawer() {
  const t = useUIStrings();
  const getStoreLink = useStoreLink();

  return (
    <CartDrawer
      look={{
        modal: true,
        deliveryBeforeDiscount: true,
        deliveryRow: true,
        actionIcon: <ArrowRight size={17} strokeWidth={1.6} aria-hidden="true" />,
        empty: (close) => (
          <div className="lc-empty" style={{ justifyItems: "center", textAlign: "center", padding: "64px 20px" }}>
            <ShoppingBag size={48} strokeWidth={1.3} aria-hidden="true" />
            <h2>{t.cartEmptyTitle}</h2>
            <p>{t.cartEmptyDescription}</p>
            <Link href={getStoreLink("/collections/all")} className="lc-btn lc-btn-dark lc-btn-lg" onClick={close}>
              {t.continueShopping}
            </Link>
          </div>
        ),
      }}
    />
  );
}
