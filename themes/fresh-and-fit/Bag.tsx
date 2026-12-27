"use client";

/** The shared cart drawer in this theme's look. */
import React from "react";
import { CartDrawer } from "@/components/themes/shared/CartDrawer";
import { useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { str, useKitSection } from "@/components/themes/shop-kit/shared";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { PaymentCards } from "./Footer";

function Empty({ close }: { close: () => void }) {
  const t = useUIStrings();
  // The second line shows only when the owner writes one.
  const note = str(useKitSection("cart_words").emptyText);
  return (
    <div className="empty">
      <p>{t.cartEmptyTitle}</p>
      {note ? <p className="empty-note">{note}</p> : null}
      <button type="button" className="button" onClick={close}>
        {t.continueShopping}
      </button>
    </div>
  );
}

export default function Bag() {
  const { itemCount } = useCart();
  return (
    // The count sits after the drawer title, as "Cart (2)".
    <div className="ff-bag" data-count={itemCount || undefined} style={{ "--ff-count": `"(${itemCount})"` } as React.CSSProperties}>
      <CartDrawer
        look={{
          modal: true,
          deliveryBeforeDiscount: true,
          deliveryRow: true,
          footNote: <PaymentCards />,
          empty: (close) => <Empty close={close} />,
        }}
      />
    </div>
  );
}
