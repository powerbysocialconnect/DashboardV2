"use client";

import React from "react";
import { CoreLayout } from "./core/CoreLayout";
import GlowingLayout from "./glowing/GlowingLayout";
import { SectionRenderer } from "./sections/SectionRenderer";

function CoreThemeRenderer({
  store,
  products = [],
  categories = [],
  headerPages = [],
  footerPages = [],
  settings = {},
  sections = [],
  sectionOverrides = [],
}: any) {
  const currency = store?.currency || "GBP";
  const subdomain = store?.subdomain || "";
  const activeSections =
    Array.isArray(sections) && sections.length > 0
      ? sections
      : [{ type: "featured_products", enabled: true, limit: 12, columns: "4" }];

  return (
    <CoreLayout
      store={store}
      products={products}
      categories={categories}
      headerPages={headerPages}
      footerPages={footerPages}
      settings={settings}
      sections={activeSections}
      sectionOverrides={sectionOverrides}
    >
      {activeSections.map((section: any, idx: number) => (
        <SectionRenderer
          key={section.id || `${section.type}-${idx}`}
          section={section}
          products={products}
          categories={categories}
          currency={currency}
          subdomain={subdomain}
        />
      ))}
    </CoreLayout>
  );
}

const THEME_COMPONENTS: Record<string, React.ComponentType<any>> = {
  core: CoreThemeRenderer,
  glowing: GlowingLayout,
};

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
  children,
}: any) {
  const code = String(themeCode || "core").toLowerCase();

  if (code === "glowing") {
    return (
      <GlowingLayout
        store={store}
        products={products}
        categories={categories}
        headerPages={headerPages}
        footerPages={footerPages}
        settings={settings}
        sections={sections}
      >
        {children}
      </GlowingLayout>
    );
  }

  return (
    <CoreLayout
      store={store}
      products={products}
      categories={categories}
      headerPages={headerPages}
      footerPages={footerPages}
      settings={settings}
      sections={sections}
      sectionOverrides={sectionOverrides}
    >
      {children}
    </CoreLayout>
  );
}

export default function ThemeRenderer(props: any) {
  const code = String(props?.themeCode || "core").toLowerCase();
  const Component = THEME_COMPONENTS[code] || CoreThemeRenderer;

  return <Component {...props} />;
}
