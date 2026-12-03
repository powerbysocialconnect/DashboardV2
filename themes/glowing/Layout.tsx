"use client";

import React from "react";
import { ThemeFrame, type ThemeLayoutProps } from "@/components/themes/shared/ThemeFrame";
import { SectionRenderer } from "@/components/themes/sections/SectionRenderer";
import GlowingHeader from "./Header";
import GlowingFooter from "./Footer";

export default function GlowingThemeLayout(props: ThemeLayoutProps) {
  const {
    products = [],
    categories = [],
    store,
    sections = [],
    children,
  } = props;

  const currency = store?.currency;
  const subdomain = store?.subdomain || "";
  const activeSections =
    Array.isArray(sections) && sections.length > 0
      ? sections
      : [
          { type: "hero", enabled: true, variant: "split" },
          { type: "brand_statement", enabled: true },
          { type: "featured_products", enabled: true, limit: 12, columns: "4" },
        ];

  return (
    <ThemeFrame
      {...props}
      themeCode="glowing"
      sections={activeSections}
      header={GlowingHeader}
      footer={GlowingFooter}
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
