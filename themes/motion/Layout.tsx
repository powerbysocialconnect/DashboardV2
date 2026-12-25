"use client";

import React from "react";
import "./theme.css";
import { ThemeFrame, type ThemeLayoutProps } from "@/components/themes/shared/ThemeFrame";
import { SectionRenderer } from "@/components/themes/sections/SectionRenderer";
import { isSiteModeSkippedSection, isSiteModeStore } from "@/lib/themes/siteMode";
import { getSiteStarterLayout, hasUsableBodySections } from "@/lib/themes/siteStarterLayout";
import MotionHeader from "./Header";
import MotionFooter from "./Footer";
import MotionSearchPanel from "./SearchPanel";
import MotionWishlist from "./WishlistPage";
import MotionContact from "./ContactPage";
import { ThemePageViewsProvider, type ThemePageViews } from "@/components/themes/shared/pageViews";

/**
 * Motion typography. Scoped to this theme; all colours and fonts come from
 * the --pc-* tokens so the dashboard editor controls them.
 */
const MOTION_CSS = `
[data-pc-theme="motion"] .pc-heading{font-weight:500;text-transform:none;letter-spacing:.01em}
[data-pc-theme="motion"] .pc-wordmark{font-size:27px;letter-spacing:.03em;font-weight:500}
[data-pc-theme="motion"] main h1.pc-heading{font-size:clamp(40px,4.9vw,70px);line-height:1.09;font-weight:500}
[data-pc-theme="motion"] main h2.pc-heading{font-size:clamp(29px,3.35vw,48px);line-height:1.1}
[data-pc-theme="motion"] main h3.pc-heading{font-family:var(--pc-font-body);font-size:16px;font-weight:400;text-transform:none;letter-spacing:0}
[data-pc-theme="motion"][data-pc-button="pill"] :is(a,button)[class*="bg-[var(--pc-accent)]"]{border-radius:999px}
@media (max-width:767px){[data-pc-theme="motion"] .pc-wordmark{font-size:20px}}
@media (min-width:768px){[data-pc-theme="motion"] .pc-wordmark{font-size:38px}}
`;

/** Sections that only hold a page's words and photo, never a block on the home page. */
function isPageWords(type: unknown): boolean {
  switch (type) {
    case "contact_words":
      return true;
    default:
      return false;
  }
}

export function resolveMotionActiveSections(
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
          { type: "hero", enabled: true, variant: "overlay-card" },
          { type: "featured_products", enabled: true, limit: 3, columns: "3" },
        ];
  const filteredSections = isSiteMode
    ? rawSections.filter((s: any) => !isSiteModeSkippedSection(s?.type))
    : rawSections;
  return isSiteMode && !hasUsableBodySections(filteredSections.filter((s: any) => !isPageWords(s?.type)), true)
    ? [...filteredSections, ...getSiteStarterLayout(store)]
    : filteredSections;
}

const VIEWS: ThemePageViews = { wishlist: MotionWishlist, contact: MotionContact };

export default function MotionThemeLayout(props: ThemeLayoutProps) {
  const { products = [], categories = [], store, children } = props;

  const currency = store?.currency;
  const subdomain = store?.subdomain || "";
  const isSiteMode = props.isSiteMode ?? isSiteModeStore(store);
  const activeSections = resolveMotionActiveSections(props);

  return (
    <ThemeFrame
      {...props}
      themeCode="motion"
      sections={activeSections}
      header={MotionHeader}
      footer={MotionFooter}
      searchPanel={MotionSearchPanel}
    >
      <style dangerouslySetInnerHTML={{ __html: MOTION_CSS }} />
      <ThemePageViewsProvider value={VIEWS}>
        {children ??
          activeSections.filter((s: any) => !isPageWords(s?.type)).map((section: any, idx: number) => (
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
