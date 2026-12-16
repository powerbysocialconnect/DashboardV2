"use client";

import React from "react";
import "./theme.css";
import { ThemeFrame, type ThemeLayoutProps } from "@/components/themes/shared/ThemeFrame";
import { SectionRenderer } from "@/components/themes/sections/SectionRenderer";
import { ThemePageViewsProvider, type ThemePageViews } from "@/components/themes/shared/pageViews";
import { isSiteModeSkippedSection, isSiteModeStore } from "@/lib/themes/siteMode";
import { getSiteStarterLayout, hasUsableBodySections } from "@/lib/themes/siteStarterLayout";
import GlowingHeader from "./Header";
import GlowingFooter from "./Footer";
import GlowingSearchPanel from "./SearchPanel";
import GlowingWishlist from "./WishlistPage";
import { applyLiveSections, applyLiveSettings } from "./liveStandard";
import { GLOWING_SAMPLE } from "./sample";

const GLOWING_VIEWS: ThemePageViews = { wishlist: GlowingWishlist };

export function resolveGlowingActiveSections(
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

export default function GlowingThemeLayout(props: ThemeLayoutProps) {
  const {
    products = [],
    categories = [],
    store,
    children,
  } = props;

  const currency = store?.currency;
  const subdomain = store?.subdomain || "";
  const isSiteMode = props.isSiteMode ?? isSiteModeStore(store);
  const isPreview = Boolean(props.isPreview);
  // Live stores drop the demo's sample claims; the demo and editor preview keep them.
  const activeSections = applyLiveSections(resolveGlowingActiveSections(props), GLOWING_SAMPLE, isPreview);
  const settings = applyLiveSettings(props.settings, isPreview, GLOWING_SAMPLE);

  return (
    <ThemeFrame
      {...props}
      settings={settings}
      themeCode="glowing"
      sections={activeSections}
      header={GlowingHeader}
      footer={GlowingFooter}
      searchPanel={GlowingSearchPanel}
    >
      {children ? (
        <ThemePageViewsProvider value={GLOWING_VIEWS}>{children}</ThemePageViewsProvider>
      ) : (
        activeSections.map((section: any, idx: number) => (
          <SectionRenderer
            key={section.id || `${section.type}-${idx}`}
            section={section}
            products={isSiteMode ? [] : products}
            categories={isSiteMode ? [] : categories}
            currency={currency}
            subdomain={subdomain}
          />
        ))
      )}
    </ThemeFrame>
  );
}
