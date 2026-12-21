import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { builtInLinkLabel, resolveLinkPickerConfig } from "../../lib/themes/linkValue";

describe("resolveLinkPickerConfig (stall vs shop vs website)", () => {
  it("stalls show only All, Categories, and Products with no Pages, Blog, or Custom link", () => {
    const cfg = resolveLinkPickerConfig({ isStall: true, isWebsite: false, hasBlog: true });
    assert.equal(cfg.mode, "stall");
    assert.deepEqual(cfg.visibleTabs, ["all", "category", "product"]);
    assert.equal(cfg.visibleTabs.includes("page"), false);
    assert.equal(cfg.visibleTabs.includes("post"), false);
    assert.equal(cfg.visibleTabs.includes("custom"), false);
    assert.equal(cfg.allowCustomFooter, false);
    assert.equal(cfg.placeholder, "Choose a product or category");
    assert.equal(cfg.allSearchPlaceholder, "Search products and categories...");
  });

  it("shops keep Pages, Categories, Products, Custom link (and Blog posts when plan has blog)", () => {
    const withBlog = resolveLinkPickerConfig({ isStall: false, isWebsite: false, hasBlog: true });
    assert.equal(withBlog.mode, "shop");
    assert.deepEqual(withBlog.visibleTabs, ["all", "page", "category", "product", "post", "custom"]);
    assert.equal(withBlog.allowCustomFooter, true);
    assert.equal(withBlog.placeholder, "Choose a page, category, product, or custom link");

    const noBlog = resolveLinkPickerConfig({ isStall: false, isWebsite: false, hasBlog: false });
    assert.deepEqual(noBlog.visibleTabs, ["all", "page", "category", "product", "custom"]);
  });

  it("websites keep Pages, Custom link (and Blog posts when plan has blog) with no Categories/Products", () => {
    const withBlog = resolveLinkPickerConfig({ isStall: false, isWebsite: true, hasBlog: true });
    assert.equal(withBlog.mode, "website");
    assert.deepEqual(withBlog.visibleTabs, ["all", "page", "post", "custom"]);
    assert.equal(withBlog.allowCustomFooter, true);
    assert.equal(withBlog.placeholder, "Choose a website page or custom link");

    const noBlog = resolveLinkPickerConfig({ isStall: false, isWebsite: true, hasBlog: false });
    assert.deepEqual(noBlog.visibleTabs, ["all", "page", "custom"]);
  });

  it("gives readable labels for /shop and stall section jumps", () => {
    assert.equal(builtInLinkLabel("/shop"), "All products");
    assert.equal(builtInLinkLabel("/#lfb-arrivals"), "New Arrivals section");
    assert.equal(builtInLinkLabel("#lfb-arrivals"), "New Arrivals section");
    assert.equal(builtInLinkLabel("/#lfb-hype"), "Shop the Hype section");
    assert.equal(builtInLinkLabel("/#lfb-looks"), "IRL Looks section");
    assert.equal(builtInLinkLabel("/#lfb-promo"), "Promo banner section");
    assert.equal(builtInLinkLabel("/#lfb-collection"), "Collection edit section");
  });
});
