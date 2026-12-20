"use client";

import React from "react";
import ThemeRenderer from "@/components/themes/ThemeRenderer";

/** The theme's own sample stall, rendered in preview mode: no cart is kept and nothing is sent. */
export function DemoStallClient({
  themeCode,
  store,
  settings,
  sections,
}: {
  themeCode: string;
  store: Record<string, unknown>;
  settings: Record<string, unknown>;
  sections: Record<string, unknown>[];
}) {
  return (
    <ThemeRenderer
      themeCode={themeCode}
      store={store as never}
      products={[]}
      categories={[]}
      headerPages={[]}
      footerPages={[]}
      settings={settings}
      sections={sections as never}
      isPreview
    />
  );
}
