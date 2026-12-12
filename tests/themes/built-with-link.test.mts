import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/** Copies of the link written out per theme footer (Sable Acre and Morrowfen reuse one `badge`). */
const FOOTERS: Record<string, number> = {
  core: 3,
  glowing: 4,
  morrowfen: 1,
  motion: 3,
  rosethimble: 4,
  sableacre: 1,
  velune: 3,
  northform: 1,
  "beauty-klub": 1,
};

const LINK = /<a\s[^>]*?href="https:\/\/www\.pixeocommerce\.com"[^>]*?className="([^"]*)"/gs;
const read = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");

test("every theme footer has the link, guarded by the owner's hide setting", () => {
  for (const [theme, expected] of Object.entries(FOOTERS)) {
    const src = read(`themes/${theme}/Footer.tsx`);
    const matches = [...src.matchAll(LINK)];
    assert.equal(matches.length, expected, `${theme}: number of footer copies`);
    assert.match(src, /const hideBadge = showPlatformBadge === false;/, `${theme}: uses the shared showPlatformBadge rule`);
    // Each link sits right after a `!hideBadge &&` guard (or inside the `badge` constant that has one).
    for (const m of matches) {
      const guard = src.lastIndexOf("!hideBadge &&", m.index);
      assert.ok(guard >= 0 && m.index! - guard < 400, `${theme}: link without a hideBadge guard`);
    }
  }
});

test("every footer layout branch renders the link", () => {
  for (const theme of Object.keys(FOOTERS)) {
    const src = read(`themes/${theme}/Footer.tsx`);
    // Branches start at each `if (footerStyle === ...)`; the last chunk is the default layout.
    const branches = src.split(/if \(footerStyle === [^)]*\)/).slice(1);
    const chunks = branches.length ? branches : [src];
    chunks.forEach((chunk, i) => {
      const hasLink = /href="https:\/\/www\.pixeocommerce\.com"/.test(chunk) || /\{badge\}/.test(chunk);
      assert.ok(hasLink, `${theme}: layout branch ${i + 1} has no Built with PixeoCommerce link`);
    });
    // Northform and Beauty Klub draw one footer for every layout: the link must not sit behind a style check.
    if (!branches.length) {
      const at = src.search(/href="https:\/\/www\.pixeocommerce\.com"/);
      const before = src.slice(Math.max(0, at - 600), at);
      assert.doesNotMatch(before, /style !== "minimal"|footerStyle !== "minimal"|showPageLinks &&/, `${theme}: link hidden in some layout`);
    }
  }
});

test("the link is 12px, underlined and uses the footer text colour", () => {
  for (const theme of Object.keys(FOOTERS)) {
    const src = read(`themes/${theme}/Footer.tsx`);
    for (const [, cls] of src.matchAll(LINK)) {
      if (theme === "beauty-klub") {
        assert.equal(cls, "bk-built-with");
        continue;
      }
      const list = cls.split(/\s+/);
      assert.ok(list.includes("text-[12px]"), `${theme}: 12px`);
      assert.ok(list.includes("underline"), `${theme}: underline`);
      assert.ok(list.includes("text-[var(--pc-text)]"), `${theme}: theme text colour`);
      assert.doesNotMatch(cls, /pc-muted|text-\[(10|11)px\]|text-\[#|(^|\s)opacity-/, `${theme}: no faint styling`);
      const tall = list.includes("min-h-[44px]") || list.includes("after:h-[44px]");
      assert.ok(tall, `${theme}: 44px tap height`);
    }
  }
  // Beauty Klub styles the link in its own stylesheet: footer text colour (inherited), 12px, underline, 44px tap area.
  const css = read("themes/beauty-klub/theme.css");
  const rule = css.match(/\.bk-footer-line \.bk-built-with \{([^}]*)\}/)?.[1] ?? "";
  assert.match(rule, /font-size: 12px/);
  assert.match(rule, /color: inherit/);
  assert.match(rule, /text-decoration: underline/);
  assert.doesNotMatch(rule, /(^|[;\s])opacity:|#[0-9a-f]{3}/i, "no faint styling at rest");
  assert.match(css, /\.bk-footer-line \.bk-built-with::after \{[^}]*height: 44px/);
});
