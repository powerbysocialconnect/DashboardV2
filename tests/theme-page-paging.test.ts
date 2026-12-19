import test from "node:test";
import assert from "node:assert/strict";
import {
  THEMES_PER_PAGE,
  clampPage,
  getPageCount,
  pageForCode,
  pageOfIndex,
  pageSlice,
} from "@/lib/themes/themePaging";

const codes = ["a", "b", "c", "d", "e", "f", "g", "h", "i"];

test("shows 5 themes per page", () => {
  assert.equal(THEMES_PER_PAGE, 5);
  assert.deepEqual(pageSlice(codes, 1), ["a", "b", "c", "d", "e"]);
  assert.deepEqual(pageSlice(codes, 2), ["f", "g", "h", "i"]);
});

test("page count rounds up and is at least 1", () => {
  assert.equal(getPageCount(0), 1);
  assert.equal(getPageCount(5), 1);
  assert.equal(getPageCount(6), 2);
  assert.equal(getPageCount(9), 2);
  assert.equal(getPageCount(10), 2);
  assert.equal(getPageCount(11), 3);
});

test("the active theme is on the page that holds it", () => {
  assert.equal(pageForCode(codes, "a"), 1);
  assert.equal(pageForCode(codes, "e"), 1);
  assert.equal(pageForCode(codes, "f"), 2);
  assert.equal(pageForCode(codes, "i"), 2);
  assert.equal(pageOfIndex(5), 2);
  assert.equal(pageForCode(codes, "missing"), 1);
});

test("requested pages are clamped into range", () => {
  assert.equal(clampPage(0, 9), 1);
  assert.equal(clampPage(-3, 9), 1);
  assert.equal(clampPage(NaN, 9), 1);
  assert.equal(clampPage(2.7, 9), 2);
  assert.equal(clampPage(99, 9), 2);
  assert.deepEqual(pageSlice(codes, 99), ["f", "g", "h", "i"]);
});

test("an empty list still has one empty page", () => {
  assert.equal(getPageCount(0), 1);
  assert.deepEqual(pageSlice([], 1), []);
});
