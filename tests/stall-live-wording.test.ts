/** Owner-facing hints say "live stall" on stall themes only; real stores keep "live store". */
import test from "node:test";
import assert from "node:assert/strict";
import { liveSiteNoun, liveSiteWords } from "@/lib/themes/liveSiteWord";
import { CLAIM_HINT } from "@/lib/themes/sampleClaims";
import { getThemeEditorHelp } from "@/lib/theme-editor/helpContent";

test("stall themes are called stalls, other themes stay stores", () => {
  assert.equal(liveSiteNoun("replay-rack"), "stall");
  assert.equal(liveSiteNoun("rose-reverie"), "stall");
  assert.equal(liveSiteNoun("foil-pop"), "stall");
  assert.equal(liveSiteNoun("core"), "store");
  assert.equal(liveSiteNoun(""), "store");
  assert.equal(liveSiteNoun(undefined), "store");
});

test("live store becomes live stall only on stall themes", () => {
  assert.equal(liveSiteWords(CLAIM_HINT, "noir-editorial"), "Sample words. Your live stall hides this until you write your own.");
  assert.equal(liveSiteWords(CLAIM_HINT, "core"), CLAIM_HINT);
  assert.equal(
    liveSiteWords("Your live store will show these words after you publish.", "still-kiln"),
    "Your live stall will show these words after you publish."
  );
});

test("the review help tip reads the right noun for each kind of theme", () => {
  const text = getThemeEditorHelp("section.home_reviews")?.text ?? "";
  assert.ok(text.includes("live store"), "source keeps the store wording");
  assert.ok(liveSiteWords(text, "bubblegum-pop").includes("live stall"));
  assert.ok(!liveSiteWords(text, "bubblegum-pop").includes("live store"));
  assert.ok(liveSiteWords(text, "core").includes("live store"));
});
