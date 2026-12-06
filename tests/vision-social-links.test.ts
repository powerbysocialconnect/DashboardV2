import assert from "node:assert/strict";
import test from "node:test";
import { normalizeInspirationUrls, normalizeSocialLinks } from "../lib/vision/socialLinks";

test("normalizes vision form array entries and labels unnamed links", () => {
  assert.deepEqual(normalizeSocialLinks([
    { platform: "instagram", url: " https://example.com/ig " },
    { platform: "", url: "http://example.com" },
  ]), [
    { platform: "instagram", url: "https://example.com/ig" },
    { platform: "Link", url: "http://example.com" },
  ]);
});

test("supports legacy maps and rejects unsafe or malformed entries", () => {
  assert.deepEqual(normalizeSocialLinks({
    tiktok: "https://example.com/tiktok", bad: "javascript:alert(1)", invalid: {},
  }), [{ platform: "tiktok", url: "https://example.com/tiktok" }]);
  for (const value of [null, "text", 42, [{ url: "", platform: "" }], [{ url: 42 }]]) {
    assert.deepEqual(normalizeSocialLinks(value), []);
  }
});

test("adds HTTPS to bare domains without accepting unsafe schemes", () => {
  assert.deepEqual(normalizeSocialLinks({
    instagram: "www.instagram.com/x",
    unsafe: "javascript:alert(1)",
    relative: "instagram/x",
  }), [{ platform: "instagram", url: "https://www.instagram.com/x" }]);
});

test("inspiration URLs accept only HTTP(S) strings in arrays", () => {
  assert.deepEqual(normalizeInspirationUrls([" https://example.com ", "http://example.org", "", null,
    "javascript:alert(1)", "//example.net", { url: "https://example.net" }]),
  ["https://example.com", "http://example.org"]);
  assert.deepEqual(normalizeInspirationUrls("https://example.com"), []);
});
