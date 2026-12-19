"use client";

import React from "react";
import "./theme.css";
import { ThemeFrame, type ThemeLayoutProps } from "@/components/themes/shared/ThemeFrame";
import { SectionRenderer } from "@/components/themes/sections/SectionRenderer";
import { isSiteModeSkippedSection, isSiteModeStore } from "@/lib/themes/siteMode";
import { getSiteStarterLayout, hasUsableBodySections } from "@/lib/themes/siteStarterLayout";
import RosethimbleHeader from "./Header";
import RosethimbleFooter from "./Footer";
import RosethimbleSearchPanel from "./SearchPanel";
import RosethimbleWishlist from "./WishlistPage";
import { ThemePageViewsProvider, type ThemePageViews } from "@/components/themes/shared/pageViews";

export function resolveRosethimbleActiveSections(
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
          { type: "hero", enabled: true, variant: "split" },
          { type: "brand_statement", enabled: true },
          { type: "featured_products", enabled: true, limit: 12, columns: "4" },
        ];
  const filteredSections = isSiteMode
    ? rawSections.filter((s: any) => !isSiteModeSkippedSection(s?.type))
    : rawSections;
  return isSiteMode && !hasUsableBodySections(filteredSections, true)
    ? [...filteredSections, ...getSiteStarterLayout(store)]
    : filteredSections;
}

const VIEWS: ThemePageViews = { wishlist: RosethimbleWishlist };

export default function RosethimbleThemeLayout(props: ThemeLayoutProps) {
  const {
    products = [],
    categories = [],
    store,
    children,
  } = props;

  const currency = store?.currency;
  const subdomain = store?.subdomain || "";
  const isSiteMode = props.isSiteMode ?? isSiteModeStore(store);
  const activeSections = resolveRosethimbleActiveSections(props);

  return (
    <ThemeFrame
      {...props}
      themeCode="rosethimble"
      sections={activeSections}
      header={RosethimbleHeader}
      footer={RosethimbleFooter}
      searchPanel={RosethimbleSearchPanel}
    >
      <ThemePageViewsProvider value={VIEWS}>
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
      </ThemePageViewsProvider>
    </ThemeFrame>
  );
}
