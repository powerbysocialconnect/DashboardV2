"use client";

import React from "react";
import type { KitSection } from "@/components/themes/shop-kit/shared";
import RepvaleHero from "./Hero";
import StudioEdit from "./StudioEdit";

/** REPVALE's own page blocks; null leaves the block to the shop kit. */
export function renderRepvaleSection(s: KitSection): React.ReactNode {
  switch (s.type) {
    case "split_hero":
      return <RepvaleHero s={s} />;
    case "product_slider":
      return <StudioEdit s={s} />;
    // Words for the product cards; it has no block of its own.
    case "product_cards":
      return null;
    default:
      return null;
  }
}
