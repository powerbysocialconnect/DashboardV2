"use client";

import React from "react";
import ShopKitLayout from "@/components/themes/shop-kit/ShopKitLayout";
import LacelleHeader from "@/components/themes/lacelle-kit/Header";
import LacelleFooter from "@/components/themes/lacelle-kit/Footer";
import LacelleCartDrawer from "@/components/themes/lacelle-kit/CartDrawer";
import LacelleSearchPanel from "@/components/themes/lacelle-kit/SearchPanel";
import { renderLacelleSection } from "@/components/themes/lacelle-kit/sections";
import { LACELLE_VIEWS } from "@/components/themes/lacelle-kit/views";
import { useStorefront, type ThemeLayoutProps } from "@/components/themes/shared/ThemeFrame";
import { isValidCssColor } from "@/lib/themes/validateThemeConfig";
import "@/components/themes/lacelle-kit/lacelle.css";
import { lacelleTheme } from "./definition";

/** The theme's own fonts ship as tuned files; a font the owner picks always wins over them. */
const OWN_FONTS = [
  ["--lc-own-serif", "headingFont", "Bodoni Moda", "Lacelle Bodoni"],
  ["--lc-own-sans", "bodyFont", "Manrope", "Lacelle Manrope"],
  ["--lc-own-script", "labelFont", "Pinyon Script", "Lacelle Script"],
] as const;

/** Sits inside the theme frame, so changes made in the editor show straight away. */
function LacelleLook() {
  const { tokens, settings } = useStorefront();
  const rules: string[] = OWN_FONTS.filter(([, key, font]) => tokens[key] === font).map(
    ([name, , , own]) => `${name}:"${own}"`,
  );
  const softPink = (settings as Record<string, unknown> | undefined)?.lacelle_accentSoft;
  if (isValidCssColor(softPink) && !softPink.includes("<")) rules.push(`--lc-own-pink-soft:${softPink.trim()}`);
  if (!rules.length) return null;
  return <style dangerouslySetInnerHTML={{ __html: `.lc-root [data-pc-theme="lacelle"]{${rules.join(";")}}` }} />;
}

function LacelleTop() {
  return (
    <>
      <LacelleLook />
      <LacelleHeader />
    </>
  );
}

export default function LacelleThemeLayout(props: ThemeLayoutProps) {
  return (
    <div className="lc-root">
      <ShopKitLayout
        {...props}
        theme={lacelleTheme}
        header={LacelleTop}
        footer={LacelleFooter}
        cartDrawer={LacelleCartDrawer}
        searchPanel={LacelleSearchPanel}
        renderSection={renderLacelleSection}
        wordSections={["shop_page", "product_card", "search_overlay"]}
        views={LACELLE_VIEWS}
      />
    </div>
  );
}
