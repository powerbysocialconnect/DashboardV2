"use client";

import React from "react";
import "./theme.css";
import { ThemeFrame, type ThemeLayoutProps } from "@/components/themes/shared/ThemeFrame";
import { EditorSectionMarker } from "@/components/themes/shared/EditorSectionMarker";
import { SectionRenderer } from "@/components/themes/sections/SectionRenderer";
import { ThemePageViewsProvider, type ThemePageViews } from "@/components/themes/shared/pageViews";
import ItGirlHeader, { ItGirlAnnouncementContext } from "./Header";
import ItGirlFooter from "./Footer";
import ItGirlWishlist from "./WishlistPage";
import ItGirlProductView from "./ProductView";
import ItGirlCartDrawer from "./CartDrawer";
import ItGirlSearchPanel from "./SearchPanel";
import {
  ItGirlCategoriesSection,
  ItGirlFeatureBannerSection,
  ItGirlHeroSection,
  ItGirlProductRowSection,
  ItGirlShopTheLookSection,
  ItGirlStorySection,
} from "./Sections";

const DEFAULT_HOME_SECTIONS = [
  { id: "announcement_bar", type: "announcement_bar", enabled: true, text: "Explore the occasion edit", showSocialLinks: true },
  { id: "it_girl_hero", type: "it_girl_hero", enabled: true },
  { id: "it_girl_categories", type: "it_girl_categories", enabled: true },
  { id: "it_girl_new_arrivals", type: "it_girl_new_arrivals", enabled: true, headline: "NEW ARRIVALS", limit: 4 },
  { id: "it_girl_feature_banner", type: "it_girl_feature_banner", enabled: true },
  { id: "it_girl_best_sellers", type: "it_girl_best_sellers", enabled: true, headline: "BEST SELLERS", limit: 4 },
  { id: "it_girl_shop_the_look", type: "it_girl_shop_the_look", enabled: true },
  { id: "it_girl_story", type: "it_girl_story", enabled: true },
  { id: "newsletter", type: "newsletter", enabled: true, heading: "JOIN THE LIST", subheading: "New arrivals and styling notes by email.", buttonLabel: "SIGN UP" },
];

const VIEWS: ThemePageViews = {
  wishlist: ItGirlWishlist,
  product: ItGirlProductView,
};

export default function ItGirlThemeLayout(props: ThemeLayoutProps) {
  const { products = [], categories = [], store, sections = [], isPreview, children } = props;
  const currency = store?.currency;
  const subdomain = store?.subdomain || "";
  const activeSections = Array.isArray(sections) && sections.length > 0 ? sections : DEFAULT_HOME_SECTIONS;
  const announcementSection = activeSections.find(
    (s: any) => s && (s.type === "announcement_bar" || s.id === "announcement_bar")
  ) || null;
  const frameSections = announcementSection
    ? activeSections.filter((s: any) => s !== announcementSection)
    : activeSections;

  const renderSection = (section: any, idx: number) => {
    if (!section || section.enabled === false) return null;
    if (section.type === "announcement_bar" || section.type === "header" || section.type === "footer") {
      return null;
    }

    const sectionId = section.id || `${section.type}-${idx}`;
    let custom: React.ReactNode = null;

    switch (section.type) {
      case "it_girl_hero":
        custom = <ItGirlHeroSection section={section} />;
        break;
      case "it_girl_categories":
        custom = <ItGirlCategoriesSection section={section} />;
        break;
      case "it_girl_new_arrivals":
      case "it_girl_best_sellers":
        custom = <ItGirlProductRowSection section={section} products={products} currency={currency} />;
        break;
      case "it_girl_feature_banner":
        custom = <ItGirlFeatureBannerSection section={section} />;
        break;
      case "it_girl_shop_the_look":
        custom = <ItGirlShopTheLookSection section={section} />;
        break;
      case "it_girl_story":
        custom = <ItGirlStorySection section={section} />;
        break;
      default:
        return (
          <div key={sectionId} data-pc-section={section.type} style={{ display: "contents" }}>
            <SectionRenderer
              section={section}
              products={products}
              categories={categories}
              currency={currency}
              subdomain={subdomain}
            />
          </div>
        );
    }

    return (
      <EditorSectionMarker
        key={sectionId}
        sectionId={sectionId}
        label={typeof section.label === "string" ? section.label : undefined}
        isPreview={isPreview}
        section={section}
      >
        {custom}
      </EditorSectionMarker>
    );
  };

  return (
    <ItGirlAnnouncementContext.Provider value={announcementSection}>
      <ThemeFrame
        {...props}
        themeCode="it-girl"
        sections={frameSections}
        header={ItGirlHeader}
        footer={ItGirlFooter}
        cartDrawer={ItGirlCartDrawer}
        searchPanel={ItGirlSearchPanel}
      >
        <ThemePageViewsProvider value={VIEWS}>
          {children ?? activeSections.map(renderSection)}
        </ThemePageViewsProvider>
      </ThemeFrame>
    </ItGirlAnnouncementContext.Provider>
  );
}
