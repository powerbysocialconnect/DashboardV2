import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { buildHype3ExcludeIds } from "../../themes/la-famous-boutique/hypeAndLooks";
import { lfbAnnouncementAttrs, lfbSectionAttrs } from "../../themes/la-famous-boutique/sectionColours";

describe("buildHype3ExcludeIds", () => {
  const row1 = [{ id: "a" }, { id: "b" }];
  const row2 = [{ id: "c" }, { id: "d" }];

  it("includes both rows when both are enabled", () => {
    assert.deepEqual(buildHype3ExcludeIds(true, row1, true, row2), ["a", "b", "c", "d"]);
  });

  it("ignores row 1 when switched off", () => {
    assert.deepEqual(buildHype3ExcludeIds(false, row1, true, row2), ["c", "d"]);
  });

  it("ignores row 2 when switched off", () => {
    assert.deepEqual(buildHype3ExcludeIds(true, row1, false, row2), ["a", "b"]);
  });

  it("ignores both rows when both are switched off", () => {
    assert.deepEqual(buildHype3ExcludeIds(false, row1, false, row2), []);
  });
});

describe("lfbSectionAttrs", () => {
  it("returns no style or data attributes when nothing is saved", () => {
    const res = lfbSectionAttrs(undefined);
    assert.equal(res.style, undefined);
    assert.equal(res["data-own-bg"], undefined);
    assert.equal(res["data-own-ink"], undefined);
  });

  it("maps background and text colours for standard sections", () => {
    const res = lfbSectionAttrs({
      backgroundColor: "#F4EDE6",
      color: "#1B1B1B",
      "--stall-mute": "color-mix(in srgb, #1B1B1B 82%, #F4EDE6)",
    });
    assert.equal(res["data-own-bg"], "");
    assert.equal(res["data-own-ink"], "");
    const st = res.style as Record<string, string>;
    assert.equal(st.backgroundColor, "#F4EDE6");
    assert.equal(st.color, "#1B1B1B");
    assert.equal(st["--lfb-page"], "#F4EDE6");
    assert.equal(st["--lfb-ink"], "#1B1B1B");
    assert.equal(st["--lfb-section-ink"], "#1B1B1B");
    assert.equal(st["--lfb-text2"], "color-mix(in srgb, #1B1B1B 82%, #F4EDE6)");
  });

  it("preserves --lfb-ink for dark-by-default surface sections (footer, strip, announcement)", () => {
    const res = lfbSectionAttrs(
      {
        backgroundColor: "#1F2937",
        color: "#F9FAFB",
      },
      "surface"
    );
    assert.equal(res["data-own-bg"], "");
    assert.equal(res["data-own-ink"], "");
    const st = res.style as Record<string, string>;
    assert.equal(st.backgroundColor, "#1F2937");
    assert.equal(st.color, "#F9FAFB");
    assert.equal(st["--lfb-section-ink"], "#F9FAFB");
    assert.equal(st["--lfb-ink"], undefined);
    assert.equal(st["--lfb-page"], undefined);
  });

  it("supports text-only colour without setting data-own-bg", () => {
    const res = lfbSectionAttrs({ color: "#2D3748" });
    assert.equal(res["data-own-bg"], undefined);
    assert.equal(res["data-own-ink"], "");
    const st = res.style as Record<string, string>;
    assert.equal(st["--lfb-ink"], "#2D3748");
    assert.equal(st["--lfb-section-ink"], "#2D3748");
  });
});

describe("lfbAnnouncementAttrs", () => {
  it("falls back to legacy backgroundColor and textColor fields", () => {
    const res = lfbAnnouncementAttrs(undefined, "#111111", "#FFFFFF");
    assert.equal(res["data-own-bg"], "");
    assert.equal(res["data-own-ink"], "");
    const st = res.style as Record<string, string>;
    assert.equal(st.background, "#111111");
    assert.equal(st.color, "#FFFFFF");
    assert.equal(st["--lfb-section-ink"], "#FFFFFF");
  });

  it("prefers sectionStyle over legacy fields when both are present", () => {
    const res = lfbAnnouncementAttrs(
      { backgroundColor: "#F4EDE6", color: "#222222" },
      "#111111",
      "#FFFFFF"
    );
    const st = res.style as Record<string, string>;
    assert.equal(st.backgroundColor, "#F4EDE6");
    assert.equal(st.background, undefined);
    assert.equal(st.color, "#222222");
    assert.equal(st["--lfb-section-ink"], "#222222");
  });
});

describe("La Famous section colour wiring", () => {
  const themeDir = path.join(process.cwd(), "themes", "la-famous-boutique");

  const expectedMounts: Array<[string, string[]]> = [
    ["LaFamousHome.tsx", ['sectionStyle("profile")', 'sectionStyle("catalog")', 'sectionStyle(sectionId)', 'sectionStyle("promo_banner")', 'sectionStyle("collections_edit")', 'sectionStyle("irl_looks")', 'sectionStyle("pinned_item")', 'sectionStyle("media_embed")']],
    ["LaFamousChrome.tsx", ['sectionStyle("announcement_bar")', 'sectionStyle("header")', 'sectionStyle("footer")']],
    ["LaFamousCartPage.tsx", ['sectionStyle("cart_page")']],
    ["LaFamousWishlistPage.tsx", ['sectionStyle("wishlist_page")']],
    ["LaFamousItemPage.tsx", ['sectionStyle("catalog")', 'sectionStyle("item_page")']],
    ["LaFamousItemReviews.tsx", ['sectionStyle("catalog")']],
    ["LaFamousShopPage.tsx", ['sectionStyle("shop_page")']],
  ];

  for (const [file, needles] of expectedMounts) {
    it(`${file} wires all expected sectionStyle calls`, () => {
      const content = fs.readFileSync(path.join(themeDir, file), "utf8");
      for (const needle of needles) {
        assert.ok(content.includes(needle), `Missing ${needle} in ${file}`);
      }
    });
  }
});
