"use client";

import React from "react";
import type { KitSection } from "@/components/themes/shop-kit/shared";
import RepvaleHero from "./Hero";
import StudioEdit from "./StudioEdit";
import EditorialPair from "./EditorialPair";
import CategoryTiles from "./CategoryTiles";
import LatestPosts from "./LatestPosts";

/** REPVALE's own page blocks; null leaves the block to the shop kit. */
export function renderRepvaleSection(s: KitSection): React.ReactNode {
  switch (s.type) {
    case "split_hero":
      return <RepvaleHero s={s} />;
    case "product_slider":
      return <StudioEdit s={s} />;
    case "editorial_pair":
      return <EditorialPair s={s} />;
    case "collection_grid":
      return <CategoryTiles s={s} />;
    case "latest_posts":
      return <LatestPosts s={s} />;
    // Words for the product cards and the collection page; neither is a block of its own.
    case "product_cards":
    case "collection_page":
    case "journal_page":
    case "story_page":
    case "contact_words":
      return null;
    default:
      return null;
  }
}
