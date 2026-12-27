"use client";

import React, { useMemo } from "react";
import ShopKitLayout from "@/components/themes/shop-kit/ShopKitLayout";
import OverprintHeader from "@/components/themes/overprint-kit/Header";
import OverprintFooter from "@/components/themes/overprint-kit/Footer";
import OverprintCartDrawer from "@/components/themes/overprint-kit/CartDrawer";
import OverprintSearch from "@/components/themes/overprint-kit/InstantSearch";
import PromoPopup from "@/components/themes/overprint-kit/PromoPopup";
import { renderOverprintSection } from "@/components/themes/overprint-kit/sections";
import { overprintViews } from "@/components/themes/overprint-kit/views";
import type { ThemeLayoutProps } from "@/components/themes/shared/ThemeFrame";
import "@/components/themes/overprint-kit/overprint.css";
import { overprintTheme } from "./definition";

export default function OverprintThemeLayout(props: ThemeLayoutProps) {
  const customStyle = useMemo<React.CSSProperties>(() => {
    const sections = Array.isArray(props.sections) ? props.sections : [];
    const colours = sections.find((s: any) => s?.type === "overprint_colours" || s?.id === "overprint_colours") as Record<string, any> | undefined;
    const vars: Record<string, string> = {};
    const set = (cssVar: string, val: unknown) => {
      if (typeof val === "string" && val.trim()) vars[cssVar] = val.trim();
    };
    if (colours) {
      set("--op-ann-bg", colours.annBg);
      set("--op-ann-text", colours.annText);
      set("--op-nav-bg", colours.navBg);
      set("--op-nav-text", colours.navText);
      set("--op-nav-border", colours.navBorder);
      set("--op-btn-bg", colours.btnBg);
      set("--op-btn-text", colours.btnText);
      set("--op-btn-edge", colours.btnEdge);
      set("--op-badge-bg", colours.badgeBg);
      set("--op-badge-text", colours.badgeText);
      set("--op-heading-outline", colours.headingOutline);
      set("--op-drawer-bg", colours.drawerBg);
      set("--op-drawer-text", colours.drawerText);
      set("--op-popup-bg", colours.popupBg);
      set("--op-popup-text", colours.popupText);
      set("--op-popup-btn-bg", colours.popupBtnBg);
      set("--op-popup-btn-text", colours.popupBtnText);
      set("--op-footer-bg", colours.footerBg);
      set("--op-footer-text", colours.footerText);
      set("--op-error-ink", colours.errorInk);
      if (vars["--op-heading-outline"]) {
        vars["--op-heading-offset"] = vars["--op-heading-outline"];
      }
    }
    return vars as React.CSSProperties;
  }, [props.sections]);

  return (
    <div className="op-root" style={customStyle}>
      <ShopKitLayout
        {...props}
        theme={overprintTheme}
        header={OverprintHeader}
        footer={OverprintFooter}
        renderSection={renderOverprintSection}
        wordSections={[
          "overprint_promo_popup",
          "overprint_lookbook",
          "overprint_colours",
          "product_cards",
          "collection_page",
          "search_overlay",
        ]}
        views={overprintViews}
        cartDrawer={OverprintCartDrawer}
        searchPanel={OverprintSearch}
      >
        {props.children}
        <PromoPopup />
      </ShopKitLayout>
    </div>
  );
}
