"use client";

/** The bag: the shared drawer (same cart, delivery and checkout), dressed in pegandgable.css. */
import React from "react";
import { ArrowRight } from "lucide-react";
import { CartDrawer } from "@/components/themes/shared/CartDrawer";
import { useKitSection, str } from "@/components/themes/shop-kit/shared";

export default function Bag() {
  const words = useKitSection("cart_words");
  return (
    <CartDrawer
      look={{
        discountCollapsed: true,
        deliveryBeforeDiscount: true,
        actionIcon: <ArrowRight className="pg-bag-arrow" aria-hidden />,
        footNote: str(words.secureLabel),
        chooseDeliveryText: str(words.chooseDeliveryText),
        chooseDeliveryButton: str(words.chooseDeliveryButton),
      }}
    />
  );
}
