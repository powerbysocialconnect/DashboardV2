"use client";

import React from "react";
import ShopKitLayout from "@/components/themes/shop-kit/ShopKitLayout";
import LucintricFooter from "@/components/themes/lucintric-kit/Footer";
import LucintricHeader from "@/components/themes/lucintric-kit/Header";
import { renderLucintricSection } from "@/components/themes/lucintric-kit/sections";
import Bag from "@/components/themes/lucintric-kit/Bag";
import { lucintricViews } from "@/components/themes/lucintric-kit/views";
import type { ThemeLayoutProps } from "@/components/themes/shared/ThemeFrame";
import "@/components/themes/lucintric-kit/lucintric.css";
import { lucintricTheme } from "./definition";

export default function LucintricThemeLayout(props: ThemeLayoutProps) {
  return (
    <ShopKitLayout
      {...props}
      theme={lucintricTheme}
      header={LucintricHeader}
      footer={LucintricFooter}
      renderSection={renderLucintricSection}
      wordSections={["product_cards", "collection_page", "contact_words", "journal_page"]}
      views={lucintricViews}
      cartDrawer={Bag}
    />
  );
}
