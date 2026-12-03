"use client";

import React from "react";
import { ThemeFrame, type ThemeLayoutProps } from "@/components/themes/shared/ThemeFrame";
import { SectionRenderer } from "@/components/themes/sections/SectionRenderer";
import CoreHeader from "./Header";
import CoreFooter from "./Footer";

export default function CoreThemeLayout(props: ThemeLayoutProps) {
  const {
    products = [],
    categories = [],
    store,
    sections = [],
    children,
  } = props;

  const currency = store?.currency || "GBP";
  const subdomain = store?.subdomain || "";
  const activeSections =
    Array.isArray(sections) && sections.length > 0
      ? sections
      : [{ type: "featured_products", enabled: true, limit: 12, columns: "4" }];

  return (
    <ThemeFrame
      {...props}
      themeCode="core"
      sections={activeSections}
      header={CoreHeader}
      footer={CoreFooter}
    >
      {children ??
        activeSections.map((section: any, idx: number) => (
          <SectionRenderer
            key={section.id || `${section.type}-${idx}`}
            section={section}
            products={products}
            categories={categories}
            currency={currency}
            subdomain={subdomain}
          />
        ))}
    </ThemeFrame>
  );
}
