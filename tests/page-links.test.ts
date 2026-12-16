import { test } from "node:test";
import assert from "node:assert/strict";
import { isUnpublishedPageLink } from "@/lib/themes/pageLinks";

test("preset footer links to pages that are not published are left out", () => {
  const published = ["about"];
  for (const link of ["/contact", "/size-guide?x=1", "/delivery-returns/", "/pages/contact"])
    assert.equal(isUnpublishedPageLink(link, published), true, link);
  for (const link of ["/about", "/pages/about#top", "/", "/#footer", "/blog", "/collections/all", "/cart", "https://example.com/contact", "//example.com/x", "mailto:a@b.c", ""])
    assert.equal(isUnpublishedPageLink(link, published), false, link);
});

test("an unknown page list hides nothing", () => {
  assert.equal(isUnpublishedPageLink("/contact", undefined), false);
});
