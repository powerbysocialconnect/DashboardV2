"use client";

import React from "react";
import ShopKitLayout from "@/components/themes/shop-kit/ShopKitLayout";
import SheLikeFooter from "@/components/themes/shelike-kit/Footer";
import SheLikeHeader from "@/components/themes/shelike-kit/Header";
import { renderSheLikeSection } from "@/components/themes/shelike-kit/sections";
import Bag from "@/components/themes/shelike-kit/Bag";
import SearchPanel from "@/components/themes/shelike-kit/SearchPanel";
import { sheLikeViews } from "@/components/themes/shelike-kit/views";
import type { ThemeLayoutProps } from "@/components/themes/shared/ThemeFrame";
import "@/components/themes/shelike-kit/shelike.css";
import { sheLikeTheme } from "./definition";

export default function SheLikeThemeLayout(props: ThemeLayoutProps) {
  return (
    <ShopKitLayout
      {...props}
      theme={sheLikeTheme}
      header={SheLikeHeader}
      footer={SheLikeFooter}
      renderSection={renderSheLikeSection}
      wordSections={["product_cards", "collection_page", "wishlist_words"]}
      views={sheLikeViews}
      cartDrawer={Bag}
      searchPanel={SearchPanel}
    />
  );
}
