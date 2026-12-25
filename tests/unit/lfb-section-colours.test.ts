import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { buildHype3ExcludeIds } from "../../themes/la-famous-boutique/hypeAndLooks";
import { lfbAnnouncementAttrs, lfbSectionAttrs, isDarkBgColour } from "../../themes/la-famous-boutique/sectionColours";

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

describe("La Famous dark-section contrast and band padding guards", () => {
  const cssPath = path.join(process.cwd(), "themes", "la-famous-boutique", "la-famous.css");
  const css = fs.readFileSync(cssPath, "utf8");

  it("keeps fixed dark-fill and white-fill controls on unoverridden --lfb-base-ink", () => {
    assert.ok(css.includes("--lfb-base-ink: var(--pc-text, #0e0e0e);"));
    for (const pattern of [
      /\.lfb-added-toast\s*\{[\s\S]*?background:\s*var\(--lfb-base-ink\);/,
      /\.lfb-item-badge\.is-one\s*\{[\s\S]*?background:\s*var\(--lfb-base-ink\);/,
      /\.lfb-root\s+\.lfb-offer-btn:hover\s*\{[\s\S]*?background:\s*var\(--lfb-base-ink\);/,
      /\.lfb-card-tag\s*\{[\s\S]*?background:\s*var\(--lfb-base-ink\);/,
      /\.lfb-shop-main\s+\.pc-stall-shop-chip\.is-active\s*\{[\s\S]*?background:\s*var\(--lfb-base-ink\);/,
      /\.lfb-shop-main\s+\.pc-stall-shop-sort\s+select\s*\{[\s\S]*?color:\s*var\(--lfb-base-ink\);/,
      /\.lfb-root\s+\.pc-stall-option\s*\{[\s\S]*?color:\s*var\(--lfb-base-ink\);/,
      /\.lfb-card-w\s*\{[\s\S]*?color:\s*var\(--lfb-btn-ink\);/,
    ]) {
      assert.match(css, pattern);
    }
    const helperRes = lfbSectionAttrs({ backgroundColor: "#1F1916", color: "#FAF7F2" });
    assert.equal((helperRes.style as Record<string, string>)["--lfb-base-ink"], undefined);
  });

  it("adds bottom padding under sections with a saved background only", () => {
    assert.match(css, /\.lfb-root\s+\.lfb-sec\[data-own-bg\]\s*\{[\s\S]*?margin-top:\s*24px;[\s\S]*?padding-bottom:\s*24px;/);
  });

  it("detects dark backgrounds for accessible red and default header logo swap", () => {
    assert.equal(isDarkBgColour("#1F1916"), true);
    assert.equal(isDarkBgColour("#000"), true);
    // Mid-tone crossover between #0E0E0E and #FFFFFF is ~0.189 luminance.
    assert.equal(isDarkBgColour("#737373"), true);  // lum ~0.171
    assert.equal(isDarkBgColour("#767676"), true);  // lum ~0.184
    assert.equal(isDarkBgColour("#808080"), false); // lum ~0.216
    assert.equal(isDarkBgColour("#9CA3AF"), false); // mid-grey
    assert.equal(isDarkBgColour("#D4D4D4"), false);
    assert.equal(isDarkBgColour("#F4EDE6"), false);
    assert.equal(isDarkBgColour("#fff"), false);
    assert.equal(isDarkBgColour(undefined), false);

    const darkRes = lfbSectionAttrs({ backgroundColor: "#1F1916", color: "#FAF7F2" });
    assert.equal(darkRes["data-own-bg-dark"], "");
    const lightRes = lfbSectionAttrs({ backgroundColor: "#F4EDE6", color: "#1B1B1B" });
    assert.equal(lightRes["data-own-bg-dark"], undefined);
    const midRes = lfbSectionAttrs({ backgroundColor: "#808080" });
    assert.equal(midRes["data-own-bg-dark"], undefined);

    assert.match(css, /\.lfb-root\s+\[data-own-bg-dark\]\s*\{[\s\S]*?--lfb-red:\s*#f87171;/);
    assert.match(css, /\.lfb-badge\s*\{[\s\S]*?background:\s*var\(--lfb-base-red\);/);
  });

  it("keeps header bar above category row so search suggestions are not clipped", () => {
    assert.match(css, /\.lfb-root\s+\.lfb-hd-bar\s*\{\s*z-index:\s*17;\s*\}/);
    assert.match(css, /\.lfb-root\s+\.lfb-cats\s*>\s*ul\s*\{\s*z-index:\s*16;\s*\}/);
  });

  it("removes top gap between touching coloured sections and after full-width blocks", () => {
    assert.match(css, /\.lfb-root\s+\.lfb-sec\[data-own-bg\]\s*\+\s*\.lfb-sec\[data-own-bg\],\s*\.lfb-root\s+\.lfb-strip\s*\+\s*\.lfb-sec\[data-own-bg\],\s*\.lfb-root\s+\.lfb-hero\s*\+\s*\.lfb-sec\[data-own-bg\],\s*\.lfb-root\s+\.lfb-ban\s*\+\s*\.lfb-sec\[data-own-bg\]\s*\{\s*margin-top:\s*0;\s*\}/);
  });

  it("keeps primary CTA and active shop chip readable on dark bands", () => {
    assert.match(css, /\.lfb-root\s+\[data-own-bg-dark\]\s+\.lfb-btn:not\(:disabled\),\s*\.lfb-root\s+\[data-own-bg-dark\]\s+\.pc-stall-shop-chip\.is-active\s*\{[\s\S]*?background:\s*var\(--lfb-section-ink,\s*#faf7f2\);[\s\S]*?color:\s*var\(--lfb-base-ink\);/);
    assert.match(css, /\.lfb-root\s+:is\(\[data-own-ink\],\s*\[data-own-bg-dark\]\)\s+:is\(\.lfb-sum,\s*\.lfb-quick,\s*\.lfb-ban-in\)\s+\.lfb-btn:not\(:disabled\)\s*\{[\s\S]*?background:\s*var\(--lfb-btn-ink\);[\s\S]*?color:\s*#ffffff;/);
    assert.match(css, /\.lfb-root\s+\[data-own-bg-dark\]\s+\.lfb-btn:not\(:disabled\):focus-visible\s*\{\s*outline-color:\s*var\(--lfb-base-ink\);\s*\}/);
  });

  it("resets fixed white/light surfaces inside coloured sections via one shared rule", () => {
    for (const sel of [".lfb-sum", ".lfb-quick", ".lfb-ban-in", ".lfb-search", ".lfb-s-panel", ".lfb-mega", ".lfb-dr-in", ".lfb-wr", ".lfb-arr", ".lfb-pg", ".lfb-card-w", ".lfb-card-q", ".pc-stall-option", ".pc-stall-shop-sort select"]) {
      assert.ok(css.includes(sel), `Expected ${sel} in shared reset`);
    }
    assert.match(css, /\.lfb-root\s+:is\(\[data-own-ink\],\s*\[data-own-bg-dark\]\)\s+:is\(/);
    assert.match(css, /\.lfb-root\s+\.lfb-cats\[data-own-bg\]\s*\{[\s\S]*?--lfb-cats-bg:\s*var\(--lfb-page\);/);
  });

  it("does not duplicate data-pc-section='catalog' on .lfb-pd inside LaFamousItemPage", () => {
    const itemPage = fs.readFileSync(path.join(process.cwd(), "themes", "la-famous-boutique", "LaFamousItemPage.tsx"), "utf8");
    const pdTag = itemPage.match(/<div\s+[^>]*className="lfb-pd"[^>]*>/);
    assert.ok(pdTag, "Expected <div className=\"lfb-pd\"> tag in LaFamousItemPage.tsx");
    assert.ok(!pdTag[0].includes("data-pc-section"), ".lfb-pd must not carry data-pc-section");
    assert.ok(!pdTag[0].includes("lfbSectionAttrs"), ".lfb-pd must not reapply lfbSectionAttrs");
  });

  it("wires share_stall and reviews section colours", () => {
    const chrome = fs.readFileSync(path.join(process.cwd(), "themes", "la-famous-boutique", "LaFamousChrome.tsx"), "utf8");
    assert.ok(chrome.includes('sectionStyle("share_stall")'));
    assert.ok(chrome.includes("lafamous-editorial-serif-dark.svg"));
    const reviews = fs.readFileSync(path.join(process.cwd(), "themes", "la-famous-boutique", "LaFamousItemReviews.tsx"), "utf8");
    assert.ok(reviews.includes('sectionStyle("reviews")'));
  });
});
