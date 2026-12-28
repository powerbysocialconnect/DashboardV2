import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("dashboard text fields only darken their own border on focus", () => {
  const shell = readFileSync("components/dashboard/dashboard-shell.tsx", "utf8");
  const input = shell.match(/\n  input:\r?\n\s+"([^"]+)"/)?.[1] ?? "";
  assert.match(input, /focus:border-\[#141312\]/);
  assert.doesNotMatch(input, /focus:ring/);
});

test("stall Add item uses our own dropdown, not the browser's", () => {
  const form = readFileSync("components/stalls/StallAddItemForm.tsx", "utf8");
  assert.doesNotMatch(form, /<select[\s>]/);
  for (const id of ["stall-item-condition", "stall-item-category", "stall-item-subcategory"]) {
    assert.match(form, new RegExp(`id="${id}"`));
    assert.match(form, new RegExp(`htmlFor="${id}"`));
  }
});
