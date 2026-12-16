"use client";

import React from "react";
import type { KitSection } from "@/components/themes/shop-kit/shared";
import RepvaleHero from "./Hero";

/** REPVALE's own page blocks; null leaves the block to the shop kit. */
export function renderRepvaleSection(s: KitSection): React.ReactNode {
  switch (s.type) {
    case "split_hero":
      return <RepvaleHero s={s} />;
    default:
      return null;
  }
}
