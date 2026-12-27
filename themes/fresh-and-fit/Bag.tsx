"use client";

/** The shared cart drawer in this theme's look. */
import React, { useEffect } from "react";
import { CartDrawer } from "@/components/themes/shared/CartDrawer";
import { useStorefront, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { str, useKitSection } from "@/components/themes/shop-kit/shared";
import { useCart, type CartItem } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { PaymentCards } from "./Footer";
import { useCurrency } from "./shared";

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

/** "Size M", so a bare letter is never left unexplained. Nothing for a product without choices. */
const choiceText = (item: CartItem): string => {
  const picked = item.variant_selections;
  const plain = /^(one size|default)(\s*\/\s*default)?$/i.test((item.variant_name || "").trim()) ? "" : item.variant_name || "";
  if (!picked || typeof picked !== "object" || Array.isArray(picked)) return plain;
  const words = Object.entries(picked)
    .filter(([name, value]) => name && typeof value === "string" && value)
    .map(([name, value]) => `${name} ${value}`)
    .join(", ");
  return words || plain;
};

export default function Bag() {
  const { itemCount } = useCart();
  const currency = useCurrency();
  const words = useKitSection("cart_words");
  const { isPreview } = useStorefront();

  // The shared panel stays on the page, so in the editor it is marked once: a click opens its words.
  useEffect(() => {
    if (!isPreview) return;
    document.querySelector('.ff-bag [data-pc-bag="panel"]')?.setAttribute("data-editor-section", "cart_words");
  }, [isPreview]);

  return (
    // The count sits after the drawer title, as "Cart (2)".
    <div className="ff-bag" data-count={itemCount || undefined} style={{ "--ff-count": `"(${itemCount})"` } as React.CSSProperties}>
      <CartDrawer
        look={{
          modal: true,
          deliveryBeforeDiscount: true,
          deliveryRow: true,
          deliveryHeading: str(words.deliveryHeading),
          notePlaceholder: str(words.notePlaceholder),
          variantText: choiceText,
          minOne: true,
          totalNote: <small>{currency}</small>,
          footNote: <PaymentCards />,
          empty: (close) => <Empty close={close} />,
        }}
      />
    </div>
  );
}
