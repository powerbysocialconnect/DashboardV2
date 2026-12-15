import test from "node:test";
import assert from "node:assert/strict";
import { isSafeAssetUrl, isSafeRelativePath } from "../lib/safeAssetUrl";

test("relative path: a single leading / is a site path", () => {
  assert.equal(isSafeRelativePath("/"), true);
  assert.equal(isSafeRelativePath("/x"), true);
  assert.equal(isSafeRelativePath("/images/pic.png"), true);
});

test("relative path: // and /\\ are refused (browsers read them as another site)", () => {
  assert.equal(isSafeRelativePath("//host"), false);
  assert.equal(isSafeRelativePath("//host/x.png"), false);
  assert.equal(isSafeRelativePath("/\\host"), false);
  assert.equal(isSafeRelativePath("/\\host/x.png"), false);
});

test("relative path: tab, newline or carriage return inside the path is refused", () => {
  assert.equal(isSafeRelativePath("/\t/evil.test"), false);
  assert.equal(isSafeRelativePath("/\n/evil.test"), false);
  assert.equal(isSafeRelativePath("/\r/evil.test"), false);
  assert.equal(isSafeRelativePath("/\t"), false);
});

test("relative path: not a path at all is refused", () => {
  assert.equal(isSafeRelativePath("https://host"), false);
  assert.equal(isSafeRelativePath("x.png"), false);
  assert.equal(isSafeRelativePath(""), false);
});

test("asset url: site paths and http(s) links pass, // and /\\ refused", () => {
  assert.equal(isSafeAssetUrl("/x"), true);
  assert.equal(isSafeAssetUrl("https://host/x.png"), true);
  assert.equal(isSafeAssetUrl("http://host/x.png"), true);
  assert.equal(isSafeAssetUrl("//host/x.png"), false);
  assert.equal(isSafeAssetUrl("/\\host"), false);
});

test("asset url: spaces in a path are refused", () => {
  assert.equal(isSafeAssetUrl("/a b.png"), false);
});
