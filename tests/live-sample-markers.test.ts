import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  getLiveSampleFieldHint,
  getLiveSampleFieldState,
  isLiveSampleListItem,
} from "../lib/themes/liveHonestWords";

test("Ready out of the box: editor no longer shows 'Use these words' or 'Your live store hides this' hints", () => {
  assert.equal(getLiveSampleFieldState("motion", "announcement_bar", "announcement_bar", "text", "Welcome to the studio"), null);
  assert.equal(getLiveSampleFieldHint("glowing", "service_features", "service_features", "items", [{ title: "New arrivals" }]), null);
  assert.equal(isLiveSampleListItem("glowing", "service_features", "service_features", "items", { title: "New arrivals" }), false);

  const editorSrc = readFileSync("components/theme-editor/ThemeFieldEditor.tsx", "utf8");
  assert.doesNotMatch(editorSrc, /Use these words/);
  assert.doesNotMatch(editorSrc, /Your live store hides this/);
  assert.doesNotMatch(editorSrc, /confirm-sample-/);
});
