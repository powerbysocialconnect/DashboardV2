"use client";

import React from "react";
import type { KitSection } from "@/components/themes/shop-kit/shared";
import { renderHomeSection } from "./Home";
import LatestPosts from "./LatestPosts";

/** Peg & Gable's own page blocks; null leaves the block to the shop kit. */
export function renderPegSection(s: KitSection): React.ReactNode {
  switch (s.type) {
    case "latest_posts":
      return <LatestPosts s={s} />;
    // Words for the product cards, the collection page and so on; none is a block of its own.
    case "product_cards":
    case "collection_page":
    case "journal_page":
    case "story_page":
    case "contact_words":
      return null;
    default:
      return renderHomeSection(s);
  }
}
