"use client";

import React from "react";
import { ThemeFrame, type ThemeLayoutProps } from "@/components/themes/shared/ThemeFrame";
import { EditorSectionMarker } from "@/components/themes/shared/EditorSectionMarker";
import { SectionRenderer } from "@/components/themes/sections/SectionRenderer";
import { ThemePageViewsProvider, type ThemePageViews } from "@/components/themes/shared/pageViews";
import NorthformHeader from "./Header";
import NorthformFooter from "./Footer";
import NorthformSearchPanel from "./SearchPanel";
import HeroEditorial from "./sections/hero-editorial";
import FeaturedProductsEditorial from "./sections/featured_products-editorial";
import NorthformWishlist from "./WishlistPage";
import "./theme.css";

const NORTHFORM_VIEWS: ThemePageViews = { wishlist: NorthformWishlist };

/** Demo words for the demo and editor preview only. */
const DEMO_BRAND_STATEMENT = {
  heading: "A game of our own.",
  body: "Considered pieces for wherever the day takes you. Designed for daily uniform and lasting wear.",
};
const NEUTRAL_BRAND = { heading: "About our store", body: "Browse everything we have in one place." };

export default function NorthformLayout(props: ThemeLayoutProps) {
  const { products = [], categories = [], store, sections = [], children } = props;
  const currency = store?.currency;
  const subdomain = store?.subdomain || "";
  const activeSections =
    Array.isArray(sections) && sections.length > 0
      ? sections
      : [
          { id: "hero", type: "hero", enabled: true, variant: "editorial" },
          { id: "featured_products", type: "featured_products", enabled: true, variant: "editorial", limit: 4, columns: "4" },
          { id: "campaign_banner_2", type: "hero", enabled: true, variant: "editorial" },
          { id: "featured_products_2", type: "featured_products", enabled: true, variant: "editorial", limit: 4, columns: "4" },
          { id: "campaign_banner_3", type: "hero", enabled: true, variant: "editorial" },
        ];

  return (
    <ThemeFrame
      {...props}
      themeCode="northform"
      sections={activeSections}
      header={NorthformHeader}
      footer={NorthformFooter}
      searchPanel={NorthformSearchPanel}
    >
      {children ? (
        <ThemePageViewsProvider value={NORTHFORM_VIEWS}>{children}</ThemePageViewsProvider>
      ) : (
        activeSections.map((section: any, idx: number) => {
          if (!section || section.enabled === false) return null;
          const key = section.id || `${section.type}-${idx}`;

          if (section.type === "hero" && section.variant === "editorial") {
            return (
              <EditorSectionMarker
                key={key}
                sectionId={String(section.id || section.type)}
                label={typeof section.label === "string" ? section.label : undefined}
                isPreview={Boolean(props.isPreview)}
                section={section}
              >
                <HeroEditorial settings={section} />
              </EditorSectionMarker>
            );
          }

          if (section.type === "featured_products" && section.variant === "editorial") {
            return (
              <EditorSectionMarker
                key={key}
                sectionId={String(section.id || section.type)}
                label={typeof section.label === "string" ? section.label : undefined}
                isPreview={Boolean(props.isPreview)}
                section={section}
              >
                <FeaturedProductsEditorial
                  settings={section}
                  products={products}
                  currency={currency}
                />
              </EditorSectionMarker>
            );
          }

          if (section.type === "brand_statement") {
            const isDefault =
              (!section.heading && !section.body) ||
              (section.heading === NEUTRAL_BRAND.heading && section.body === NEUTRAL_BRAND.body);
            if (isDefault) {
              const text = props.isPreview
                ? DEMO_BRAND_STATEMENT
                : { heading: store?.name ? `About ${store.name}` : NEUTRAL_BRAND.heading, body: store?.footer_description || NEUTRAL_BRAND.body };
              return (
                <SectionRenderer
                  key={key}
                  section={{ ...section, ...text }}
                  products={products}
                  categories={categories}
                  currency={currency}
                  subdomain={subdomain}
                />
              );
            }
          }

          return (
            <SectionRenderer
              key={key}
              section={section}
              products={products}
              categories={categories}
              currency={currency}
              subdomain={subdomain}
            />
          );
        })
      )}
    </ThemeFrame>
  );
}
