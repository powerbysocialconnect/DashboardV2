"use client";

import React from "react";
import ShopKitLayout from "@/components/themes/shop-kit/ShopKitLayout";
import type { ThemeLayoutProps } from "@/components/themes/shared/ThemeFrame";
import { shopBaseTheme } from "./definition";

export default function ShopBaseThemeLayout(props: ThemeLayoutProps) {
  return <ShopKitLayout {...props} theme={shopBaseTheme} />;
}
