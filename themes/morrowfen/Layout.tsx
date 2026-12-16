"use client";

import React from "react";
import "./theme.css";
import { ThemeFrame, type ThemeLayoutProps } from "@/components/themes/shared/ThemeFrame";
import { SectionRenderer } from "@/components/themes/sections/SectionRenderer";
import { ThemePageViewsProvider, type ThemePageViews } from "@/components/themes/shared/pageViews";
import { isSiteModeSkippedSection, isSiteModeStore } from "@/lib/themes/siteMode";
import { getSiteStarterLayout, hasUsableBodySections } from "@/lib/themes/siteStarterLayout";
import MorrowFenHeader from "./Header";
import MorrowFenFooter from "./Footer";
import MorrowfenSearchPanel from "./SearchPanel";
import MorrowfenWishlist from "./WishlistPage";
import { applyLiveSections, applyLiveSettings, liveReadyCategories } from "./liveStandard";
import { MORROWFEN_SAMPLE } from "./sample";

const MORROWFEN_VIEWS: ThemePageViews = { wishlist: MorrowfenWishlist };

export function resolveMorrowFenActiveSections(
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
          { type: "hero", enabled: true, variant: "framed-split" },
          { type: "category_grid", enabled: true, variant: "captions" },
          { type: "featured_products", enabled: true, limit: 4, columns: "4", cardLayout: "left" },
        ];
  const filteredSections = isSiteMode
    ? rawSections.filter((s: any) => !isSiteModeSkippedSection(s?.type))
    : rawSections;
  return isSiteMode && !hasUsableBodySections(filteredSections, true)
    ? [...filteredSections, ...getSiteStarterLayout(store)]
    : filteredSections;
}

export default function MorrowFenThemeLayout(props: ThemeLayoutProps) {
  const { products = [], categories = [], store, children } = props;

  const currency = store?.currency;
  const subdomain = store?.subdomain || "";
  const isSiteMode = props.isSiteMode ?? isSiteModeStore(store);
  const isPreview = Boolean(props.isPreview);
  // Live stores drop the demo's sample claims; the demo and editor preview keep them.
  const activeSections = applyLiveSections(resolveMorrowFenActiveSections(props), MORROWFEN_SAMPLE, isPreview);
  const settings = applyLiveSettings(props.settings, isPreview);

  return (
    <ThemeFrame
      {...props}
      themeCode="morrowfen"
      settings={settings}
      sections={activeSections}
      header={MorrowFenHeader}
      footer={MorrowFenFooter}
      searchPanel={MorrowfenSearchPanel}
    >
      {children ? (
        <ThemePageViewsProvider value={MORROWFEN_VIEWS}>{children}</ThemePageViewsProvider>
      ) : (
        activeSections.map((section: any, idx: number) => (
          <div
            key={section.id || `${section.type}-${idx}`}
            data-pc-section={section.type}
            style={{ display: "contents" }}
          >
            <SectionRenderer
              section={section}
              products={isSiteMode ? [] : products}
              categories={isSiteMode ? [] : liveReadyCategories(categories, products, isPreview)}
              currency={currency}
              subdomain={subdomain}
            />
          </div>
        ))
      )}
    </ThemeFrame>
  );
}
