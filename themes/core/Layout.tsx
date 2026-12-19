"use client";

import React from "react";
import { ThemeFrame, type ThemeLayoutProps } from "@/components/themes/shared/ThemeFrame";
import { SectionRenderer } from "@/components/themes/sections/SectionRenderer";
import { isSiteModeSkippedSection, isSiteModeStore } from "@/lib/themes/siteMode";
import { getSiteStarterLayout, hasUsableBodySections } from "@/lib/themes/siteStarterLayout";
import CoreHeader from "./Header";
import CoreFooter from "./Footer";
import CoreSearchPanel from "./SearchPanel";

export function resolveCoreActiveSections(
  props: Pick<ThemeLayoutProps, "sections" | "store" | "isSiteMode">
) {
  const { store, sections = [] } = props;
  const isSiteMode = props.isSiteMode ?? isSiteModeStore(store);
  const baseSections =
    Array.isArray(sections) && sections.length > 0
      ? sections
      : isSiteMode
      ? []
      : [{ type: "featured_products", enabled: true, limit: 12, columns: "4" }];
  const rawSections = baseSections.filter((s: any) => s?.type !== "hero");
  const filteredSections = isSiteMode
    ? rawSections.filter((s: any) => !isSiteModeSkippedSection(s?.type))
    : rawSections;
  return (
    isSiteMode && !hasUsableBodySections(filteredSections, true)
      ? [...filteredSections, ...getSiteStarterLayout(store)]
      : filteredSections
  ).filter((s: any) => s?.type !== "hero");
}

export default function CoreThemeLayout(props: ThemeLayoutProps) {
  const {
    products = [],
    categories = [],
    store,
    children,
  } = props;

  const currency = store?.currency;
  const subdomain = store?.subdomain || "";
  const isSiteMode = props.isSiteMode ?? isSiteModeStore(store);
  const activeSections = resolveCoreActiveSections(props);

  return (
    <ThemeFrame
      {...props}
      themeCode="core"
      sections={activeSections}
      header={CoreHeader}
      footer={CoreFooter}
      searchPanel={CoreSearchPanel}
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
