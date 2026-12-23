"use client";

import React, { useEffect } from "react";
import { ArrowIcon, BagIcon } from "./icons";
import { CartDrawer } from "@/components/themes/shared/CartDrawer";
import { useStorefront, useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { str, useKitSection } from "@/components/themes/shop-kit/shared";
import Link from "next/link";

/** Lacelle restyle of the shared CartDrawer (uses shared cart, delivery, discount & Stripe checkout). */
export default function LacelleCartDrawer() {
  const t = useUIStrings();
  const { isPreview } = useStorefront();

  // The shared panel stays on the page, so in the editor it is marked once: a click opens its words.
  useEffect(() => {
    if (!isPreview) return;
    document
      .querySelector('.lc-root [data-pc-bag="panel"]')
      ?.setAttribute("data-editor-section", "cart_words");
  }, [isPreview]);

  const getStoreLink = useStoreLink();
  const emptyText = str(useKitSection("cart_words").emptyText).trim();

  return (
    <CartDrawer
      look={{
        modal: true,
        deliveryBeforeDiscount: true,
        deliveryRow: true,
        actionIcon: <ArrowIcon size={17} />,
        empty: (close) => (
          <div className="lc-empty">
            <BagIcon size={54} />
            <h2>{t.cartEmptyTitle}</h2>
            {emptyText ? <p>{emptyText}</p> : null}
            <Link href={getStoreLink("/collections/all")} className="lc-btn lc-btn-dark lc-btn-lg" onClick={close}>
              {t.continueShopping}
            </Link>
          </div>
        ),
      }}
    />
  );
}
