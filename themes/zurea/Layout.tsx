"use client";

import React, { useMemo } from "react";
import ShopKitLayout from "@/components/themes/shop-kit/ShopKitLayout";
import ZureaHeader from "@/components/themes/zurea-kit/Header";
import ZureaFooter from "@/components/themes/zurea-kit/Footer";
import ZureaCartDrawer from "@/components/themes/zurea-kit/CartDrawer";
import ZureaSearchPanel from "@/components/themes/zurea-kit/SearchPanel";
import { renderZureaSection } from "@/components/themes/zurea-kit/sections";
import { zureaViews } from "@/components/themes/zurea-kit/views";
import type { ThemeLayoutProps } from "@/components/themes/shared/ThemeFrame";
import "@/components/themes/zurea-kit/zurea.css";
import { isHex, luminance } from "@/lib/stalls/colour";
import { zureaTheme } from "./definition";

export default function ZureaThemeLayout(props: ThemeLayoutProps) {
  const customStyle = useMemo<React.CSSProperties>(() => {
    const sections = Array.isArray(props.sections) ? props.sections : [];
    const colours = sections.find((s: any) => s?.type === "zurea_colours" || s?.id === "zurea_colours") as Record<string, any> | undefined;
    const vars: Record<string, string> = {};
    const set = (cssVar: string, val: unknown) => {
      if (typeof val === "string" && val.trim()) vars[cssVar] = val.trim();
    };
    if (colours) {
      set("--zu-bg", colours.bg);
      set("--zu-ink", colours.ink);
      set("--zu-ink-deep", colours.inkDeep);
      set("--zu-surface", colours.surface);
      set("--zu-promo-bg", colours.promoBg);
      // Blending photos into the card only works on a light card.
      if (isHex(colours.promoBg) && luminance(colours.promoBg) < 0.6) vars["--zu-promo-blend"] = "normal";
      set("--zu-summary-bg", colours.summaryBg);
      set("--zu-body", colours.body);
      set("--zu-muted", colours.muted);
      set("--zu-border", colours.border);
      set("--zu-border-strong", colours.borderStrong);
    }
    return vars as React.CSSProperties;
  }, [props.sections]);

  return (
    <div className="zu-root" style={customStyle}>
      <ShopKitLayout
        {...props}
        theme={zureaTheme}
        header={ZureaHeader}
        footer={ZureaFooter}
        renderSection={renderZureaSection}
        wordSections={[
          "zurea_colours",
          "related_products",
          "complete_the_look",
          "collection_page",
          "wishlist_page",
          "search_overlay",
        ]}
        views={zureaViews}
        cartDrawer={ZureaCartDrawer}
        searchPanel={ZureaSearchPanel}
      >
        {props.children}
      </ShopKitLayout>
    </div>
  );
}
