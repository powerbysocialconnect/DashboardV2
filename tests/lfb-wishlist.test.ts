import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { isWishlistEnabled } from "../lib/wishlist/enabled";
import laFamousTheme from "../themes/la-famous-boutique/definition";
import { buildLfbWishlistHref } from "../themes/la-famous-boutique/hypeAndLooks";

const read = (file: string) =>
  fs.readFileSync(path.join(process.cwd(), "themes/la-famous-boutique", file), "utf8");

test("the shared /wishlist route opens for La Famous Boutique", () => {
  assert.equal(isWishlistEnabled(laFamousTheme, []), true);
});

test("wishlist link: live home, live sub-path and preview", () => {
  assert.equal(buildLfbWishlistHref("/", false), "/wishlist");
  assert.equal(buildLfbWishlistHref("/store/my-stall", false), "/store/my-stall/wishlist");
  assert.equal(buildLfbWishlistHref("/theme-preview/la-famous-boutique", true), "/theme-preview/la-famous-boutique?pf=wishlist");
  assert.equal(buildLfbWishlistHref("/theme-preview/la-famous-boutique?a=1", true), "/theme-preview/la-famous-boutique?a=1&pf=wishlist");
});

test("every heart uses the saved list, not page memory", () => {
  for (const file of ["LaFamousCard.tsx", "LaFamousShopPage.tsx", "LaFamousItemPage.tsx", "LaFamousChrome.tsx"]) {
    assert.match(read(file), /useLfbWishlist\(\)/, file);
  }
  assert.doesNotMatch(read("LaFamousHome.tsx"), /setWishlist/);
  assert.doesNotMatch(read("LaFamousItemPage.tsx"), /setWished/);
});

test("the editor opens the wishlist page while its wording is edited", () => {
  const section = laFamousTheme.editableSections.find((s) => s.id === "wishlist_page");
  assert.equal(section?.previewPage, "wishlist");
});

test("hearts and the header link hide when the wishlist route is closed", () => {
  for (const file of ["LaFamousCard.tsx", "LaFamousShopPage.tsx", "LaFamousItemPage.tsx", "LaFamousChrome.tsx"]) {
    assert.match(read(file), /wishlist\.enabled \?/, file);
  }
});

test("the header shows the wishlist right before the bag", () => {
  const chrome = read("LaFamousChrome.tsx");
  const wish = chrome.indexOf("href={buildLfbWishlistHref(");
  const bag = chrome.indexOf("href={cartHref}");
  assert.ok(wish > 0 && bag > wish);
});
