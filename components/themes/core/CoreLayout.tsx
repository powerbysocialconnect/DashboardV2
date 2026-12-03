"use client";

import React from "react";
import CoreHeader from "@/themes/core/Header";
import CoreFooter from "@/themes/core/Footer";
import { ThemeFrame, type NavPage } from "@/components/themes/shared/ThemeFrame";

export { CartDrawer } from "@/components/themes/shared/CartDrawer";
export { SearchOverlay } from "@/components/themes/shared/SearchOverlay";
export { NavSidebar, type NavPage } from "@/components/themes/shared/NavSidebar";
export { CoreHeader };

export function CoreLayout({
  children,
  store,
  products = [],
  categories = [],
  headerPages = [],
  footerPages = [],
  settings = {},
  sections = [],
  sectionOverrides = [],
}: {
  children?: React.ReactNode;
  store: any;
  currency?: string;
  products?: any[];
  categories?: any[];
  headerPages?: NavPage[];
  footerPages?: NavPage[];
  settings?: Record<string, unknown>;
  sections?: any[];
  sectionOverrides?: any[];
}) {
  return (
    <ThemeFrame
      themeCode="core"
      store={store}
      products={products}
      categories={categories}
      headerPages={headerPages}
      footerPages={footerPages}
      settings={settings}
      sections={sections}
      sectionOverrides={sectionOverrides}
      header={CoreHeader}
      footer={CoreFooter}
    >
      {children}
    </ThemeFrame>
  );
}
