import React from "react";
import { notFound } from "next/navigation";
import { resolvePreviewDraft } from "@/lib/themes/previewDraft";
import { buildDemoStore, listDemoThemes, resolveDemoTheme } from "@/lib/stalls/demoStall";
import { DemoStallClient } from "./DemoStallClient";
import { DemoStallShell } from "./DemoStallShell";

/** One demo stall page: the theme's own sample content, read only, in a safe frame. No login, no database. */
export function DemoStallView({ code }: { code?: string }) {
  const def = resolveDemoTheme(code);
  if (!def) notFound();
  const { settings, sections } = resolvePreviewDraft(def, { tokens: {}, sections: {}, order: [] }, false);
  // "Made with PixeoCommerce" always shows in the demo.
  const shown = sections.map((s) => (s.id === "footer" ? { ...s, hideBranding: false } : s));
  return (
    <DemoStallShell themes={listDemoThemes()} current={def.code}>
      <DemoStallClient themeCode={def.code} store={buildDemoStore(def.code)} settings={settings} sections={shown} />
    </DemoStallShell>
  );
}
