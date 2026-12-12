import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import { THEME_EDITOR_HELP } from "@/lib/theme-editor/helpContent";
import { THEME_HELP_VIDEOS, getThemeHelpVideo } from "@/lib/theme-editor/helpVideos";

const PUBLIC_DIR = path.join(process.cwd(), "public");

test("every help video entry uses a real tip key", () => {
  for (const key of Object.keys(THEME_HELP_VIDEOS)) {
    assert.ok(
      Object.prototype.hasOwnProperty.call(THEME_EDITOR_HELP, key),
      `Help video key "${key}" is not a tip in helpContent.ts`,
    );
  }
});

test("every help video clip and poster exists under public/", () => {
  for (const [key, entry] of Object.entries(THEME_HELP_VIDEOS)) {
    assert.ok(entry, `Entry ${key} is empty`);
    for (const publicPath of [entry.src, entry.poster]) {
      assert.ok(publicPath.startsWith("/help-videos/"), `${key}: ${publicPath} is outside /help-videos/`);
      assert.ok(
        existsSync(path.join(PUBLIC_DIR, publicPath)),
        `${key}: missing file public${publicPath}`,
      );
    }
    assert.match(entry.src, /\.mp4$/, `${key}: clip must be an MP4`);
  }
});

test("every help video has three to five non-empty steps", () => {
  for (const [key, entry] of Object.entries(THEME_HELP_VIDEOS)) {
    assert.ok(entry, `Entry ${key} is empty`);
    assert.ok(entry.steps.length >= 3 && entry.steps.length <= 5, `${key}: ${entry.steps.length} steps`);
    for (const step of entry.steps) {
      assert.ok(step.trim().length > 0, `${key}: empty step`);
    }
  }
});

test("getThemeHelpVideo returns entries only for mapped keys", () => {
  assert.ok(getThemeHelpVideo("section.hero"));
  assert.equal(getThemeHelpVideo("section.announcement_bar"), undefined);
  assert.equal(getThemeHelpVideo("constructor"), undefined);
  assert.equal(getThemeHelpVideo("__proto__"), undefined);
});
