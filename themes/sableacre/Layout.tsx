"use client";

import React from "react";
import "./theme.css";
import { ThemeFrame, type ThemeLayoutProps } from "@/components/themes/shared/ThemeFrame";
import { SectionRenderer } from "@/components/themes/sections/SectionRenderer";
import { isSiteModeSkippedSection, isSiteModeStore } from "@/lib/themes/siteMode";
import { getSiteStarterLayout, hasUsableBodySections } from "@/lib/themes/siteStarterLayout";
import SableAcreHeader from "./Header";
import SableAcreFooter from "./Footer";

export function resolveSableAcreActiveSections(
  props: Pick<ThemeLayoutProps, "sections" | "store" | "isSiteMode">
) {
  const { store, sections = [] } = props;
  const isSiteMode = props.isSiteMode ?? isSiteModeStore(store);
  const rawSections =
    Array.isArray(sections) && sections.length > 0
      ? sections
      : isSiteMode
      ? getSiteStarterLayout(store)
      : [
          { type: "hero", enabled: true, variant: "flanked" },
          { type: "category_grid", enabled: true, variant: "circles" },
          { type: "featured_products", enabled: true, limit: 4, columns: "4", cardLayout: "left", carousel: true },
        ];
  const filteredSections = isSiteMode
    ? rawSections.filter((s: any) => !isSiteModeSkippedSection(s?.type))
    : rawSections;
  return isSiteMode && !hasUsableBodySections(filteredSections, true)
    ? [...filteredSections, ...getSiteStarterLayout(store)]
    : filteredSections;
}

export default function SableAcreThemeLayout(props: ThemeLayoutProps) {
  const { products = [], categories = [], store, children } = props;

  const currency = store?.currency;
  const subdomain = store?.subdomain || "";
  const isSiteMode = props.isSiteMode ?? isSiteModeStore(store);
  const activeSections = resolveSableAcreActiveSections(props);

  return (
    <ThemeFrame
      {...props}
      themeCode="sableacre"
      sections={activeSections}
      header={SableAcreHeader}
      footer={SableAcreFooter}
    >
      {children ??
        activeSections.map((section: any, idx: number) => (
          <div
            key={section.id || `${section.type}-${idx}`}
            data-pc-section={section.type}
            style={{ display: "contents" }}
          >
            <SectionRenderer
              section={section}
              products={isSiteMode ? [] : products}
              categories={isSiteMode ? [] : categories}
              currency={currency}
              subdomain={subdomain}
            />
          </div>
        ))}
    </ThemeFrame>
  );
}
