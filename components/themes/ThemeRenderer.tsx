"use client";

import React from "react";
import { THEME_LAYOUTS } from "./layouts.generated";
import { applyLiveHonestWords } from "@/lib/themes/liveHonestWords";
import { resolveThemeCode } from "@/lib/themes/registry";

function resolveLayout(themeCode?: string): React.ComponentType<any> {
  const code = resolveThemeCode(String(themeCode || "core").toLowerCase());
  const Layout = THEME_LAYOUTS[code];
  if (!Layout) {
    if (code && code !== "core") {
      console.warn(`[ThemeRenderer] Unknown theme code "${code}", falling back to "core".`);
    }
    return THEME_LAYOUTS.core;
  }
  return Layout;
}

export function ThemeShell({
  themeCode = "core",
  store,
  products = [],
  categories = [],
  headerPages = [],
  footerPages = [],
  settings = {},
  sections = [],
  sectionOverrides = [],
  isPreview = false,
  isSiteMode = false,
  projects,
  posts,
  acceptedOffer,
  children,
}: any) {
  const Layout = resolveLayout(themeCode);
  const honest = applyLiveHonestWords({
    themeCode,
    sections,
    settings,
    isPreview: Boolean(isPreview),
  });

  return (
    <Layout
      themeCode={themeCode}
      store={store}
      products={products}
      categories={categories}
      headerPages={headerPages}
      footerPages={footerPages}
      settings={honest.settings}
      sections={honest.sections}
      sectionOverrides={sectionOverrides}
      isPreview={isPreview}
      isSiteMode={isSiteMode}
      projects={projects}
      posts={posts}
      {...(acceptedOffer !== undefined ? { acceptedOffer } : {})}
    >
      {children}
    </Layout>
  );
}

export default function ThemeRenderer(props: any) {
  const Layout = resolveLayout(props?.themeCode);
  const honest = applyLiveHonestWords({
    themeCode: props?.themeCode,
    sections: props?.sections,
    settings: props?.settings,
    isPreview: Boolean(props?.isPreview),
  });
  return <Layout {...props} sections={honest.sections} settings={honest.settings} />;
}
