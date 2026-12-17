"use client";

import React from "react";
import ShopKitLayout from "@/components/themes/shop-kit/ShopKitLayout";
import StreetCartDrawer from "@/components/themes/streetwear-kit/CartDrawer";
import InstantSearch from "@/components/themes/streetwear-kit/InstantSearch";
import Header from "@/components/themes/stillblock-kit/Header";
import Footer from "@/components/themes/stillblock-kit/Footer";
import { renderStillblockSection } from "@/components/themes/stillblock-kit/sections";
import { STILLBLOCK_VIEWS } from "@/components/themes/stillblock-kit/views";
import type { ThemeLayoutProps } from "@/components/themes/shared/ThemeFrame";
import "@/components/themes/stillblock-kit/stillblock.css";
import { stillblockTheme } from "./definition";

const Bag = () => <StreetCartDrawer icon="stillblock" />;

export default function StillblockThemeLayout(props: ThemeLayoutProps) {
  return (
    <ShopKitLayout
      {...props}
      theme={stillblockTheme}
      header={Header}
      footer={Footer}
      cartDrawer={Bag}
      searchPanel={InstantSearch}
      renderSection={renderStillblockSection}
      wordSections={["newsletter"]}
      views={STILLBLOCK_VIEWS}
    />
  );
}
