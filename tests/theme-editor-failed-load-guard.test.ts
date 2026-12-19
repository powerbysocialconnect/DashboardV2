import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

// Guard: after a failed load the editor shows only the error panel and cannot publish,
// so a default draft can never overwrite a store's saved theme.
const src = readFileSync(
  path.join(process.cwd(), "components/theme-editor/ThemeEditor.tsx"),
  "utf8"
).replace(/\r\n/g, "\n");

test("handleSaveClick and persistSave refuse to run after a failed load", () => {
  assert.match(src, /function handleSaveClick\(\) \{\s*\/\/[^\n]*\n\s*if \(loadFailed \|\| loading\) return;/);
  assert.match(src, /async function persistSave\(\) \{\s*if \(loadFailed \|\| loading\) return;/);
});

test("failed load renders only the error panel before the editor body", () => {
  const failedIdx = src.indexOf("// Failed load: show only the top bar");
  const editorIdx = src.indexOf('if (layout === "studio" && !embedded && themeDef)');
  assert.ok(failedIdx > 0 && editorIdx > failedIdx, "failed-load early return must come before the editor");
  const block = src.slice(failedIdx, editorIdx);
  assert.match(block, /if \(loadFailed\) \{/);
  assert.doesNotMatch(block, /theme-editor-save|Publish changes|ThemeSelect|Select/);
});

test("the error copy is the plain server-failure message and no raw server text is toasted", () => {
  assert.match(src, /We couldn&apos;t load your \{w\.site\}\. Please try again\./);
  assert.doesNotMatch(src, /toast\.error\(errData\.error/);
  assert.doesNotMatch(src, /Check your connection, then try again/);
});
