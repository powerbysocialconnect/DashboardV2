import test from "node:test";
import assert from "node:assert/strict";
import { showSampleCirclesNotice } from "@/lib/theme-editor/sampleCirclesNotice";

const section: any = {
  id: "category_circles",
  type: "bk_category_circles",
  fields: [{ key: "source", defaultValue: "categories" }],
};

test("shows when categories loaded, there are none, and the source is My categories", () => {
  assert.equal(showSampleCirclesNotice(section, {}, "source", true, 0), true);
  assert.equal(showSampleCirclesNotice(section, { source: "categories" }, "source", true, 0), true);
});

test("hidden while categories are still loading", () => {
  assert.equal(showSampleCirclesNotice(section, {}, "source", false, 0), false);
});

test("hidden once the store has categories", () => {
  assert.equal(showSampleCirclesNotice(section, {}, "source", true, 3), false);
});

test("hidden for My own list, other fields, other sections, or a hidden part", () => {
  assert.equal(showSampleCirclesNotice(section, { source: "custom" }, "source", true, 0), false);
  assert.equal(showSampleCirclesNotice(section, {}, "title", true, 0), false);
  assert.equal(showSampleCirclesNotice({ ...section, id: "hero", type: "bk_hero" }, {}, "source", true, 0), false);
  assert.equal(showSampleCirclesNotice(section, { enabled: false }, "source", true, 0), false);
});
