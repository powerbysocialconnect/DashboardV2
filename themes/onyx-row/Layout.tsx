"use client";

import React from "react";
import "./theme.css";
import { ThemeFrame, type ThemeLayoutProps } from "@/components/themes/shared/ThemeFrame";
import { EditorSectionMarker } from "@/components/themes/shared/EditorSectionMarker";
import { SectionRenderer } from "@/components/themes/sections/SectionRenderer";
import { ThemePageViewsProvider, type ThemePageViews } from "@/components/themes/shared/pageViews";
import PostView from "@/components/blog/PostView";
import OnyxHeader from "./Header";
import OnyxFooter from "./Footer";
import OnyxCartDrawer from "./Bag";
import OnyxSearchPanel from "./SearchPanel";
import OnyxProductView from "./ProductView";
import { CollectionView, JournalView, WishlistView } from "./Views";
import { Hero, LatestPosts, Mailing, ProductRow, Social, Strip, Tiles, Triptych } from "./Sections";

const DEFAULT_HOME_SECTIONS = [
  "onyx_hero",
  "onyx_strip",
  "onyx_tiles",
  "onyx_triptych",
  "onyx_products",
  "onyx_social",
  "latest_posts",
  "onyx_mailing",
].map((type) => ({ id: type, type, enabled: true }));

const VIEWS: ThemePageViews = {
  collection: CollectionView,
  product: OnyxProductView,
  journal: JournalView,
  // The shared post page, named here so the theme preview shows it too.
  post: PostView,
  wishlist: WishlistView,
};

export default function OnyxRowThemeLayout(props: ThemeLayoutProps) {
  const { products = [], categories = [], store, sections = [], isPreview, children } = props;
  const activeSections = Array.isArray(sections) && sections.length > 0 ? sections : DEFAULT_HOME_SECTIONS;

  const renderSection = (section: any, idx: number) => {
    if (!section || section.enabled === false) return null;
    const sectionId = section.id || `${section.type}-${idx}`;
    let custom: React.ReactNode = null;

    switch (section.type) {
      case "header":
      case "footer":
      case "announcement_bar":
        return null;
      // Drawn by their own page, panel or drawer, not in the home page's run.
      case "onyx_product":
      case "onyx_details":
      case "onyx_sticky":
      case "onyx_finish":
      case "onyx_pairings":
      case "onyx_collection":
      case "onyx_card":
      case "onyx_search":
      case "onyx_bag":
      case "onyx_wishlist":
      case "onyx_journal":
        return null;
      case "onyx_hero":
        custom = <Hero section={section} />;
        break;
      case "onyx_strip":
        custom = <Strip section={section} />;
        break;
      case "onyx_tiles":
        custom = <Tiles section={section} />;
        break;
      case "onyx_triptych":
        custom = <Triptych section={section} />;
        break;
      case "onyx_products":
        custom = <ProductRow section={section} />;
        break;
      case "onyx_social":
        custom = <Social section={section} />;
        break;
      case "latest_posts":
        custom = <LatestPosts section={section} />;
        break;
      case "onyx_mailing":
        custom = <Mailing section={section} />;
        break;
      default:
        return (
          <div key={sectionId} data-pc-section={section.type} style={{ display: "contents" }}>
            <SectionRenderer
              section={section}
              products={products}
              categories={categories}
              currency={store?.currency}
              subdomain={store?.subdomain || ""}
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
    <ThemeFrame
      {...props}
      themeCode="onyx-row"
      header={OnyxHeader}
      footer={OnyxFooter}
      cartDrawer={OnyxCartDrawer}
      searchPanel={OnyxSearchPanel}
    >
      <ThemePageViewsProvider value={VIEWS}>{children ?? activeSections.map(renderSection)}</ThemePageViewsProvider>
    </ThemeFrame>
  );
}
