"use client";

import React from "react";
import ShopKitLayout from "@/components/themes/shop-kit/ShopKitLayout";
import PegBag from "@/components/themes/pegandgable-kit/Bag";
import PegSearch from "@/components/themes/pegandgable-kit/Search";
import PegFooter from "@/components/themes/pegandgable-kit/Footer";
import PegHeader from "@/components/themes/pegandgable-kit/Header";
import { renderPegSection } from "@/components/themes/pegandgable-kit/sections";
import { PEGANDGABLE_VIEWS } from "@/components/themes/pegandgable-kit/views";
import type { ThemeLayoutProps } from "@/components/themes/shared/ThemeFrame";
import "@/components/themes/pegandgable-kit/pegandgable.css";
import { pegandgableTheme } from "./definition";

export default function PegAndGableThemeLayout(props: ThemeLayoutProps) {
  return <ShopKitLayout {...props} theme={pegandgableTheme} header={PegHeader} footer={PegFooter} cartDrawer={PegBag} searchPanel={PegSearch} renderSection={renderPegSection} wordSections={["product_cards", "collection_page", "journal_page", "story_page", "contact_words"]} views={PEGANDGABLE_VIEWS} />;
}
