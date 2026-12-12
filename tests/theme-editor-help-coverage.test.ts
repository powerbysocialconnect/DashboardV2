import test from "node:test";
import assert from "node:assert/strict";
import { getAllThemes } from "@/lib/themes/registry";
import { getThemeEditorHelp } from "@/lib/theme-editor/helpContent";

/**
 * Every section id in every theme should either have a help tip (looked up by its id,
 * then by the id without a trailing _N, so repeated parts reuse their base tip) or be
 * listed below on purpose. A new section with no tip fails this test until it is added
 * to helpContent or to SKIPPED_ON_PURPOSE with a reason.
 */
const SKIPPED_ON_PURPOSE = new Set<string>([
  // No glossary entry yet (Nexus owns helpContent). Remove an id once its tip exists.
  "shelf_new",
  "shelf_serums",
  "shelf_hair",
  "shelf_body",
  "wordmark_divider",
  "collection_promo",
  "image_text",
  "campaign_banner_2",
  "campaign_banner_3",
]);

function hasTip(sectionId: string): boolean {
  return [sectionId, sectionId.replace(/_\d+$/, "")].some((id) =>
    Boolean(getThemeEditorHelp(`section.${id}`))
  );
}

test("every theme section id has a help tip or is skipped on purpose", () => {
  const missing: string[] = [];
  for (const theme of getAllThemes()) {
    for (const section of theme.editableSections ?? []) {
      if (hasTip(section.id) || SKIPPED_ON_PURPOSE.has(section.id)) continue;
      missing.push(`${theme.code}:${section.id}`);
    }
  }
  assert.deepEqual(missing, [], `Sections with no help tip: ${missing.join(", ")}`);
});
