import test from "node:test";
import assert from "node:assert/strict";
import { repvaleTheme } from "@/themes/repvale/definition";
import { buildDefaultThemeConfig } from "@/lib/themes/resolveThemeConfig";
import { applyLiveHonestWords, getLiveSampleFieldState } from "@/lib/themes/liveHonestWords";

const fresh = () => {
  const { sections } = buildDefaultThemeConfig(repvaleTheme);
  return Object.entries(sections).map(([id, data]) => ({ ...(data as Record<string, unknown>), id, type: id }));
};
const live = () => {
  const { sections } = applyLiveHonestWords({ themeCode: "repvale", sections: fresh(), settings: {}, isPreview: false });
  return Object.fromEntries(sections.map((s: any) => [s.id, s]));
};

test("a live REPVALE store shows its demo sections and sample content out of the box", () => {
  const s = live();
  assert.equal(s.announcement_bar.text, "The studio drop is here");
  assert.notEqual(s.announcement_bar.enabled, false);
  assert.equal(s.header.logoText, "", "untouched brand name blanks for store.name fallback");
  assert.deepEqual(s.collection_grid.tiles.map((t: any) => t.title), ["Leggings", "Training tops", "Shorts", "Layers"]);
  assert.equal(s.size_guide.rows.length, 5);
  assert.match(s.size_guide.fitNotes, /Close fit/);
  assert.equal(s.product_specs.rows[0].label, "Care");
  assert.doesNotMatch(JSON.stringify(s.product_page.deliveryLines), /Returns are accepted within 30 days/i);
});

test("editor no longer flags the REPVALE announcement bar as hidden sample words", () => {
  assert.equal(
    getLiveSampleFieldState("repvale", "announcement_bar", "announcement_bar", "text", "The studio drop is here"),
    null
  );
});
