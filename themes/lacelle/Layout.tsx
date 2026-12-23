"use client";

import React from "react";
import ShopKitLayout from "@/components/themes/shop-kit/ShopKitLayout";
import LacelleHeader from "@/components/themes/lacelle-kit/Header";
import LacelleFooter from "@/components/themes/lacelle-kit/Footer";
import LacelleCartDrawer from "@/components/themes/lacelle-kit/CartDrawer";
import LacelleSearchPanel from "@/components/themes/lacelle-kit/SearchPanel";
import { renderLacelleSection } from "@/components/themes/lacelle-kit/sections";
import { LACELLE_VIEWS } from "@/components/themes/lacelle-kit/views";
import type { ThemeLayoutProps } from "@/components/themes/shared/ThemeFrame";
import "@/components/themes/lacelle-kit/lacelle.css";
import { lacelleTheme } from "./definition";

export default function LacelleThemeLayout(props: ThemeLayoutProps) {
  return (
    <div className="lc-root">
      <ShopKitLayout
        {...props}
        theme={lacelleTheme}
        header={LacelleHeader}
        footer={LacelleFooter}
        cartDrawer={LacelleCartDrawer}
        searchPanel={LacelleSearchPanel}
        renderSection={renderLacelleSection}
        wordSections={["shop_page", "product_card", "search_overlay"]}
        views={LACELLE_VIEWS}
      />
    </div>
  );
}
