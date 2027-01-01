"use client";

import React from "react";
import ShopKitLayout from "@/components/themes/shop-kit/ShopKitLayout";
import CrownFooter from "@/components/themes/crown-and-satin-kit/Footer";
import CrownHeader from "@/components/themes/crown-and-satin-kit/Header";
import CrownSearchPanel from "@/components/themes/crown-and-satin-kit/SearchPanel";
import { renderCrownSection } from "@/components/themes/crown-and-satin-kit/sections";
import { crownViews } from "@/components/themes/crown-and-satin-kit/views";
import type { ThemeLayoutProps } from "@/components/themes/shared/ThemeFrame";
import "@/components/themes/crown-and-satin-kit/crown.css";
import { crownAndSatinTheme } from "./definition";

/** Sections that only hold words or belong to another page: they draw no block of their own on the home page. */
const WORD_SECTIONS = ["crown_points", "crown_goodtoknow", "crown_added", "product_cards", "collection_page", "wishlist_words"];

export default function CrownAndSatinThemeLayout(props: ThemeLayoutProps) {
  return (
    <ShopKitLayout
      {...props}
      theme={crownAndSatinTheme}
      header={CrownHeader}
      footer={CrownFooter}
      renderSection={renderCrownSection}
      wordSections={WORD_SECTIONS}
      views={crownViews}
      searchPanel={CrownSearchPanel}
    />
  );
}
