"use client";

import React from "react";
import { ThemeFrame, type ThemeLayoutProps } from "@/components/themes/shared/ThemeFrame";
import { SectionRenderer } from "@/components/themes/sections/SectionRenderer";
import { isSiteModeSkippedSection, isSiteModeStore } from "@/lib/themes/siteMode";
import { getSiteStarterLayout, hasUsableBodySections } from "@/lib/themes/siteStarterLayout";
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

  const currency = store?.currency;
  const subdomain = store?.subdomain || "";
  const isSiteMode = props.isSiteMode ?? isSiteModeStore(store);
  const rawSections =
    Array.isArray(sections) && sections.length > 0
      ? sections
      : isSiteMode
      ? []
      : [{ type: "featured_products", enabled: true, limit: 12, columns: "4" }];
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
            products={isSiteMode ? [] : products}
            categories={isSiteMode ? [] : categories}
            currency={currency}
            subdomain={subdomain}
          />
        ))}
    </ThemeFrame>
  );
}
