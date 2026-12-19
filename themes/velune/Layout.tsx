"use client";

import React from "react";
import "./theme.css";
import { ThemeFrame, type ThemeLayoutProps } from "@/components/themes/shared/ThemeFrame";
import { SectionRenderer } from "@/components/themes/sections/SectionRenderer";
import { isSiteModeSkippedSection, isSiteModeStore } from "@/lib/themes/siteMode";
import { getSiteStarterLayout, hasUsableBodySections } from "@/lib/themes/siteStarterLayout";
import VeluneHeader from "./Header";
import VeluneFooter from "./Footer";
import VeluneSearchPanel from "./SearchPanel";
import VeluneWishlist from "./WishlistPage";
import { ThemePageViewsProvider, type ThemePageViews } from "@/components/themes/shared/pageViews";
import { resolveVeluneRenderSection } from "./liveStandard";

/**
 * Velune typography. Scoped to this theme; all colours and fonts come from
 * the --pc-* tokens so the dashboard editor controls them.
 */
const VELUNE_CSS = `
[data-pc-theme="velune"] .pc-heading{font-weight:400;text-transform:none;letter-spacing:0}
[data-pc-theme="velune"] .pc-wordmark{font-size:27px;font-weight:400}
[data-pc-theme="velune"] main h1.pc-heading{font-size:clamp(44px,5.7vw,82px);line-height:.95;font-weight:400}
[data-pc-theme="velune"] main h2.pc-heading{font-size:clamp(30px,3.5vw,50px);line-height:1.1}
[data-pc-theme="velune"] main h3.pc-heading{font-family:var(--pc-font-body);font-size:16px;font-weight:400;text-transform:none;letter-spacing:0}
[data-pc-theme="velune"][data-pc-button="pill"] :is(a,button)[class*="bg-[var(--pc-accent)]"]{border-radius:999px}
@media (min-width:768px){[data-pc-theme="velune"] .pc-wordmark{font-size:38px}}
`;

export function resolveVeluneActiveSections(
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
          { type: "featured_products", enabled: true, limit: 3, columns: "3" },
        ];
  const filteredSections = isSiteMode
    ? rawSections.filter((s: any) => !isSiteModeSkippedSection(s?.type))
    : rawSections;
  return isSiteMode && !hasUsableBodySections(filteredSections, true)
    ? [...filteredSections, ...getSiteStarterLayout(store)]
    : filteredSections;
}

const VIEWS: ThemePageViews = { wishlist: VeluneWishlist };

export default function VeluneThemeLayout(props: ThemeLayoutProps) {
  const { products = [], categories = [], store, children } = props;

  const currency = store?.currency;
  const subdomain = store?.subdomain || "";
  const isPreview = Boolean(props.isPreview);
  const isSiteMode = props.isSiteMode ?? isSiteModeStore(store);
  const activeSections = resolveVeluneActiveSections(props);

  return (
    <ThemeFrame
      {...props}
      themeCode="velune"
      sections={activeSections}
      header={VeluneHeader}
      footer={VeluneFooter}
      searchPanel={VeluneSearchPanel}
    >
      <style dangerouslySetInnerHTML={{ __html: VELUNE_CSS }} />
      <ThemePageViewsProvider value={VIEWS}>
        {children ??
          activeSections.map((section: any, idx: number) => {
            const resolved = resolveVeluneRenderSection(section, { isPreview, isSiteMode });
            if (!resolved) return null;
            return (
              <div
                key={resolved.id || `${resolved.type}-${idx}`}
                data-pc-section={resolved.type}
                style={{ display: "contents" }}
              >
                <SectionRenderer
                  section={resolved}
                  products={isSiteMode ? [] : products}
                  categories={isSiteMode ? [] : categories}
                  currency={currency}
                  subdomain={subdomain}
                />
              </div>
            );
          })}
      </ThemePageViewsProvider>
    </ThemeFrame>
  );
}
