"use client";

import React from "react";
import ShopKitLayout from "@/components/themes/shop-kit/ShopKitLayout";
import StreetCartDrawer from "@/components/themes/streetwear-kit/CartDrawer";
import InstantSearch from "@/components/themes/streetwear-kit/InstantSearch";
import KerblineFooter from "@/components/themes/kerbline-kit/Footer";
import KerblineHeader from "@/components/themes/kerbline-kit/Header";
import { renderKerblineSection } from "@/components/themes/kerbline-kit/sections";
import { kerblineViews } from "@/components/themes/kerbline-kit/views";
import type { ThemeLayoutProps } from "@/components/themes/shared/ThemeFrame";
import "@/components/themes/kerbline-kit/kerbline.css";
import { kerblineTheme } from "./definition";

const Bag = () => <StreetCartDrawer icon="kerbline" />;

export default function KerblineThemeLayout(props: ThemeLayoutProps) {
  return (
    <div className="kl-root">
      <ShopKitLayout
        {...props}
        theme={kerblineTheme}
        header={KerblineHeader}
        footer={KerblineFooter}
        renderSection={renderKerblineSection}
        wordSections={["newsletter", "product_cards", "collection_page", "journal_page", "search_overlay"]}
        views={kerblineViews}
        cartDrawer={Bag}
        searchPanel={InstantSearch}
      />
    </div>
  );
}
