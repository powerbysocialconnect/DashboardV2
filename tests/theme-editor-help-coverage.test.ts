import test from "node:test";
import assert from "node:assert/strict";
import { getAllThemes } from "@/lib/themes/registry";
import { getThemeEditorHelp } from "@/lib/theme-editor/helpContent";

/**
 * Every editable part needs a tip. Repeated parts can reuse the tip for their base ID.
 */
function hasTip(sectionId: string): boolean {
  return [sectionId, sectionId.replace(/_\d+$/, "")].some((id) =>
    Boolean(getThemeEditorHelp(`section.${id}`))
  );
}

test("repeated main banners can reuse the same help tip", () => {
  assert.ok(hasTip("campaign_banner_2"));
  assert.ok(hasTip("campaign_banner_3"));
});

test("every editable theme section has a help tip", () => {
  const missing: string[] = [];
  for (const theme of getAllThemes()) {
    for (const section of theme.editableSections ?? []) {
      if (hasTip(section.id)) continue;
      missing.push(`${theme.code}:${section.id}`);
    }
  }
  assert.deepEqual(missing, [], `Sections with no help tip: ${missing.join(", ")}`);
});
