"use client";

import React from "react";
import ShopKitLayout from "@/components/themes/shop-kit/ShopKitLayout";
import RepvaleBag from "@/components/themes/repvale-kit/Bag";
import RepvaleSearch from "@/components/themes/repvale-kit/Search";
import RepvaleFooter from "@/components/themes/repvale-kit/Footer";
import RepvaleHeader from "@/components/themes/repvale-kit/Header";
import { renderRepvaleSection } from "@/components/themes/repvale-kit/sections";
import type { ThemeLayoutProps } from "@/components/themes/shared/ThemeFrame";
import "@/components/themes/repvale-kit/repvale.css";
import { repvaleTheme } from "./definition";
import { REPVALE_VIEWS } from "@/components/themes/repvale-kit/views";

export default function RepvaleThemeLayout(props: ThemeLayoutProps) {
  return <ShopKitLayout {...props} theme={repvaleTheme} header={RepvaleHeader} footer={RepvaleFooter} cartDrawer={RepvaleBag} searchPanel={RepvaleSearch} renderSection={renderRepvaleSection} wordSections={["product_cards", "collection_page", "journal_page", "story_page", "contact_words"]} views={REPVALE_VIEWS} />;
}
