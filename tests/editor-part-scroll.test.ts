import test from "node:test";
import assert from "node:assert/strict";
import { planPartScrollDelta } from "../lib/themes/editorPreviewBridge";

const VIEW = 800;

test("a part that fits in the preview is centred", () => {
  // Part sits below the fold: top 1000, bottom 1200, centre 1100. Band centre is 400.
  assert.equal(planPartScrollDelta({ top: 1000, bottom: 1200 }, VIEW, 0), 700);
});

test("a part taller than the preview lines up its top, so the heading is not skipped", () => {
  // Tall hero: top 1000, bottom 2400. Centring would hide the headline.
  assert.equal(planPartScrollDelta({ top: 1000, bottom: 2400 }, VIEW, 0), 1000);
});

test("a tall part whose top is already visible is not moved", () => {
  assert.equal(planPartScrollDelta({ top: 200, bottom: 1600 }, VIEW, 0), 0);
});

test("a tall part that starts above the preview scrolls back up to its top", () => {
  assert.equal(planPartScrollDelta({ top: -500, bottom: 900 }, VIEW, 0), -500);
});

test("a part already fully visible is not moved", () => {
  assert.equal(planPartScrollDelta({ top: 300, bottom: 500 }, VIEW, 0), 0);
});

test("a sticky header covering the top is respected when lining up a tall part", () => {
  // Header bottom at 80, so the visible band starts at 80 and the part top should land there.
  assert.equal(planPartScrollDelta({ top: 1000, bottom: 2400 }, VIEW, 80), 920);
});

test("a sticky header is respected when centring a short part", () => {
  // Band 80..800 (centre 440). Part 900..1000 has centre 950.
  assert.equal(planPartScrollDelta({ top: 900, bottom: 1000 }, VIEW, 80), 510);
});

test("a part whose top sits under the sticky header is not treated as visible", () => {
  // Top at 50 is hidden behind an 80px header, so the tall part should line up at 80.
  assert.equal(planPartScrollDelta({ top: 50, bottom: 1500 }, VIEW, 80), -30);
});
