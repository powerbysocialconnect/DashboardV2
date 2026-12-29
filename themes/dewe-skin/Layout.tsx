"use client";

import React from "react";
import ShopKitLayout from "@/components/themes/shop-kit/ShopKitLayout";
import DeweFooter from "@/components/themes/dewe-skin-kit/Footer";
import DeweHeader from "@/components/themes/dewe-skin-kit/Header";
import DeweSearchPanel from "@/components/themes/dewe-skin-kit/SearchPanel";
import { renderDeweSection } from "@/components/themes/dewe-skin-kit/sections";
import { EmbeddedFooterContext } from "@/components/themes/dewe-skin-kit/shared";
import { deweViews } from "@/components/themes/dewe-skin-kit/views";
import type { ThemeLayoutProps } from "@/components/themes/shared/ThemeFrame";
import "@/components/themes/dewe-skin-kit/dewe.css";
import { deweSkinTheme } from "./definition";

const WORD_SECTIONS = ["product_cards", "collection_page", "wishlist_words", "dewe_benefits", "dewe_product_routine"];
const NOT_A_BLOCK = new Set([...WORD_SECTIONS, "announcement_bar", "header", "footer", "product_page", "size_guide", "product_specs", "cart_words", "search_overlay"]);

export default function DeweSkinThemeLayout(props: ThemeLayoutProps) {
  // The footer sits beside the routine photo only while that block ends the home page.
  const saved: any[] = Array.isArray(props.sections) && props.sections.length > 0 ? props.sections : [];
  const blocks = saved.length
    ? saved.filter((s) => s && s.enabled !== false && !NOT_A_BLOCK.has(s.type)).map((s) => s.type)
    : deweSkinTheme.editableSections.filter((s) => s.defaultEnabled !== false && !NOT_A_BLOCK.has(s.type)).map((s) => s.type);
  const embedded = React.Children.toArray(props.children).length === 0 && blocks[blocks.length - 1] === "dewe_routine";

  return (
    <EmbeddedFooterContext.Provider value={embedded}>
      <ShopKitLayout
        {...props}
        theme={deweSkinTheme}
        header={DeweHeader}
        footer={DeweFooter}
        renderSection={renderDeweSection}
        wordSections={WORD_SECTIONS}
        views={deweViews}
        searchPanel={DeweSearchPanel}
      />
    </EmbeddedFooterContext.Provider>
  );
}
