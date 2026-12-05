import test from "node:test";
import assert from "node:assert/strict";
import { listSocialLinks, normaliseSocialUrl, safeSocialHref } from "../../lib/social/links.ts";

const url = (platform: Parameters<typeof normaliseSocialUrl>[0], input: string) => {
  const result = normaliseSocialUrl(platform, input);
  return result.ok ? result.url : null;
};

test("handles become profile links", () => {
  assert.equal(url("instagram", "@shop.name"), "https://www.instagram.com/shop.name");
  assert.equal(url("tiktok", "shopname"), "https://www.tiktok.com/@shopname");
  assert.equal(url("x", " @shop_name "), "https://x.com/shop_name");
  assert.equal(url("youtube", "@shop"), "https://www.youtube.com/@shop");
  assert.equal(url("facebook", "shop"), "https://www.facebook.com/shop");
});

test("links are kept and a missing https is added", () => {
  assert.equal(url("instagram", "https://www.instagram.com/shop"), "https://www.instagram.com/shop");
  assert.equal(url("instagram", "instagram.com/shop"), "https://instagram.com/shop");
  assert.equal(url("tiktok", "www.tiktok.com/@shop"), "https://www.tiktok.com/@shop");
  assert.equal(url("instagram", ""), "");
});

test("unsafe or unusable input is refused", () => {
  for (const bad of ["javascript:alert(1)", "data:text/html,x", "ftp://a.com", "two words", "//evil.com", "https://user:pw@a.com", "..", "https://localhost"]) {
    assert.equal(url("instagram", bad), null, bad);
    assert.equal(safeSocialHref(bad), null, bad);
  }
});

test("footer list is ordered, safe, and supports the old twitter key", () => {
  const items = listSocialLinks({
    facebook: "facebook.com/shop",
    instagram: "https://www.instagram.com/shop",
    twitter: "https://twitter.com/shop",
    tiktok: "",
    youtube: "javascript:alert(1)",
  });
  assert.deepEqual(items.map((i) => i.platform), ["instagram", "x", "facebook"]);
  assert.deepEqual(listSocialLinks(null), []);
});
