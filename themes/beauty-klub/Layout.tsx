"use client";

import React, { useMemo } from "react";
import "./theme.css";
import { ThemeFrame, type ThemeLayoutProps } from "@/components/themes/shared/ThemeFrame";
import { EditorSectionMarker } from "@/components/themes/shared/EditorSectionMarker";
import { SectionRenderer } from "@/components/themes/sections/SectionRenderer";
import { ThemePageViewsProvider, type ThemePageViews } from "@/components/themes/shared/pageViews";
import { isSiteModeSkippedSection, isSiteModeStore } from "@/lib/themes/siteMode";
import { getSiteStarterLayout, hasUsableBodySections } from "@/lib/themes/siteStarterLayout";
import BeautyKlubHeader from "./Header";
import BeautyKlubFooter from "./Footer";
import BeautyKlubCartDrawer from "./CartDrawer";
import BeautyKlubProductPage from "./ProductPage";
import BeautyKlubWishlist from "./WishlistPage";

const BK_VIEWS: ThemePageViews = { wishlist: BeautyKlubWishlist };
import { renderBkSection } from "./sections";
import { BkProvider, isOnSale, renderedAnchors, useBkCatalog, useBkHasSale } from "./shared";
import { beautyKlubTheme } from "./definition";
import { applyLiveHonestWords } from "@/lib/themes/liveHonestWords";

/** Default layout when a store has no saved sections: the definition's own defaults. */
function defaultSections(): any[] {
  return beautyKlubTheme.editableSections.map((section) => {
    const out: Record<string, any> = { id: section.id, type: section.type, enabled: section.defaultEnabled !== false };
    for (const field of section.fields) {
      if (field.defaultValue !== undefined) out[field.key] = field.defaultValue;
    }
    return out;
  });
}

function resolveSections(props: ThemeLayoutProps): any[] {
  const { store, sections = [] } = props;
  const isSiteMode = props.isSiteMode ?? isSiteModeStore(store);
  const raw = Array.isArray(sections) && sections.length > 0 ? sections : isSiteMode ? getSiteStarterLayout(store) : defaultSections();
  const filtered = isSiteMode ? raw.filter((s: any) => !isSiteModeSkippedSection(s?.type)) : raw;
  return isSiteMode && !hasUsableBodySections(filtered, true) ? [...filtered, ...getSiteStarterLayout(store)] : filtered;
}

export default function BeautyKlubThemeLayout(props: ThemeLayoutProps) {
  const { products = [], categories = [], store, children } = props;
  const isSiteMode = props.isSiteMode ?? isSiteModeStore(store);
  const sections = useMemo(
    () =>
      applyLiveHonestWords({
        themeCode: "beauty-klub",
        sections: resolveSections(props),
        settings: props.settings,
        isPreview: Boolean(props.isPreview),
      }).sections,
    [props]
  );
  // The theme header draws the announcement under the menu, so the frame must not add it on top.
  const frameSections = useMemo(
    () => sections.filter((s: any) => s && s.type !== "announcement_bar" && s.id !== "announcement_bar"),
    [sections]
  );

  // Pages pass their content as children; the product page child carries `product`.
  const childList = React.Children.toArray(children);
  const productElement = childList.find(
    (child) => React.isValidElement(child) && (child.props as any)?.product
  ) as React.ReactElement<any> | undefined;
  const productChild = productElement ? productElement.props.product : null;
  const page: "home" | "product" | "other" = productChild ? "product" : childList.length > 0 ? "other" : "home";
  // Live-store link rules need the store's products: home and product pages pass them,
  // other pages read them once per visit. Site-mode stores have no shop (shelves empty, no sale).
  const known = useMemo(
    () => (isSiteMode ? [] : page === "home" || products.length > 0 ? products : null),
    [isSiteMode, page, products]
  );
  const catalog = useBkCatalog(String(store?.id ?? ""), known, Boolean(props.isPreview) || isSiteMode);
  // Home sections that really render: on a live store "/#anchor" links to hidden or empty ones are hidden.
  const anchors = useMemo(() => (catalog ? renderedAnchors(sections, catalog) : null), [sections, catalog]);
  // "Is a product on sale" is asked of the server across the whole catalogue; the product list
  // above only holds the newest 200, so it is a stand-in until the answer arrives (or if it fails).
  const askedSale = useBkHasSale(String(store?.subdomain ?? ""), Boolean(props.isPreview) || isSiteMode);
  const listSale = catalog ? catalog.some((p) => isOnSale(p)) : null;
  // The demo's old prices are samples and a new store runs no sale, so the demo has no Sale tab.
  const hasSale = store?.isShowcase === true ? false : askedSale === undefined ? (listSale === true ? true : null) : askedSale ?? listSale;
  const header = sections.find((s: any) => s?.type === "header") || {};
  // Secondary accent for the whole page (header, footer, bag); only colour-safe characters pass.
  const strong = /^[#\w\s(),.%-]+$/.test(String(header.highlightColor ?? "")) ? String(header.highlightColor) : "";

  let body: React.ReactNode;
  if (productChild) {
    body = <BeautyKlubProductPage product={productChild} />;
  } else if (childList.length > 0) {
    body = children;
  } else {
    body = sections
      .filter((s: any) => s && s.enabled !== false)
      .map((section: any, idx: number) => {
        const own = renderBkSection(section);
        const key = section.id || `${section.type}-${idx}`;
        if (own !== undefined) {
          if (own === null) return null;
          return (
            <EditorSectionMarker
              key={key}
              sectionId={String(section.id || section.type)}
              label={typeof section.label === "string" ? section.label : undefined}
              isPreview={Boolean(props.isPreview)}
              section={section}
            >
              {own}
            </EditorSectionMarker>
          );
        }
        return (
          <SectionRenderer
            key={key}
            section={section}
            products={isSiteMode ? [] : products}
            categories={isSiteMode ? [] : categories}
            currency={store?.currency}
            subdomain={store?.subdomain || ""}
          />
        );
      });
  }

  return (
    <BkProvider value={{ sections, page, anchors, hasSale }}>
      <ThemeFrame
        {...props}
        themeCode="beauty-klub"
        sections={frameSections}
        header={BeautyKlubHeader}
        footer={BeautyKlubFooter}
        cartDrawer={BeautyKlubCartDrawer}
      >
        {strong ? <style>{`[data-pc-theme="beauty-klub"]{--bk-strong:${strong}}`}</style> : null}
        <div className="bk-root" data-bk-page={page}>
          <ThemePageViewsProvider value={BK_VIEWS}>{body}</ThemePageViewsProvider>
        </div>
      </ThemeFrame>
    </BkProvider>
  );
}
