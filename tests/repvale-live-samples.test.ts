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

test("a live REPVALE website shows the generic sample content", () => {
  const s = live();
  assert.deepEqual(s.collection_grid.tiles.map((t: any) => t.title), ["Leggings", "Training tops", "Shorts", "Layers"]);
  assert.equal(s.size_guide.rows.length, 5);
  assert.match(s.size_guide.fitNotes, /Close fit/);
  assert.ok(s.size_guide.intro && s.size_guide.note);
  assert.equal(s.product_specs.rows[0].label, "Care");
  assert.ok(s.split_hero.panels.length === 2 && s.split_hero.panels.every((p: any) => p.imageAlt.startsWith("Model")));
  assert.ok(s.editorial_pair.panels.every((p: any) => p.imageAlt && p.largeImageAlt));
});

test("campaign words and claims are still held back", () => {
  const s = live();
  assert.equal(s.announcement_bar.text, "Explore the collection");
  assert.notEqual(s.announcement_bar.enabled, false);
  assert.equal(s.split_hero.heading, "New collection");
  assert.ok(s.editorial_pair.panels.every((p: any) => p.linkLabel === "Shop all" && !p.caption));
  assert.doesNotMatch(JSON.stringify(s), /The studio drop|Shop the drop|Returns are accepted|"Sale"(?=,"link")/);
});

test("the editor says what a live website shows instead of the sample announcement", () => {
  const state = getLiveSampleFieldState("repvale", "announcement_bar", "announcement_bar", "text", "The studio drop is here");
  assert.equal(state?.kind, "sample");
  assert.match(state!.text, /shows "Explore the collection"/);
  assert.equal(getLiveSampleFieldState("repvale", "size_guide", "size_guide", "fitNotes", live().size_guide.fitNotes), null);
});
