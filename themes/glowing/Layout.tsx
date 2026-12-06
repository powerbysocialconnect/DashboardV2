"use client";

import React from "react";
import { ThemeFrame, type ThemeLayoutProps } from "@/components/themes/shared/ThemeFrame";
import { SectionRenderer } from "@/components/themes/sections/SectionRenderer";
import { isSiteModeSkippedSection, isSiteModeStore } from "@/lib/themes/siteMode";
import { getSiteStarterLayout, hasUsableBodySections } from "@/lib/themes/siteStarterLayout";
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
  const isSiteMode = props.isSiteMode ?? isSiteModeStore(store);
  const rawSections =
    Array.isArray(sections) && sections.length > 0
      ? sections
      : isSiteMode
      ? getSiteStarterLayout(store)
      : [
          { type: "hero", enabled: true, variant: "split" },
          { type: "brand_statement", enabled: true },
          { type: "featured_products", enabled: true, limit: 12, columns: "4" },
        ];
  const filteredSections = isSiteMode
    ? rawSections.filter((s: any) => !isSiteModeSkippedSection(s?.type))
    : rawSections;
  const activeSections =
    isSiteMode && !hasUsableBodySections(filteredSections, true)
      ? [...filteredSections, ...getSiteStarterLayout(store)]
      : filteredSections;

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
            products={isSiteMode ? [] : products}
            categories={isSiteMode ? [] : categories}
            currency={currency}
            subdomain={subdomain}
          />
        ))}
    </ThemeFrame>
  );
}
