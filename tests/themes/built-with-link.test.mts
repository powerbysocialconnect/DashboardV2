import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const FOOTERS: Record<string, number> = {
  core: 2,
  glowing: 3,
  morrowfen: 1,
  motion: 2,
  rosethimble: 3,
  sableacre: 1,
  velune: 3,
};

const LINK = /<a\s[^>]*?href="https:\/\/www\.pixeocommerce\.com"[^>]*?className="([^"]*)"/gs;

test("Built with PixeoCommerce is 12px, underlined and uses the theme text colour in every footer layout", () => {
  for (const [theme, expected] of Object.entries(FOOTERS)) {
    const src = readFileSync(resolve(process.cwd(), `themes/${theme}/Footer.tsx`), "utf8");
    const classes = [...src.matchAll(LINK)].map((m) => m[1]);
    assert.equal(classes.length, expected, `${theme}: number of footer copies`);
    for (const cls of classes) {
      const list = cls.split(/\s+/);
      assert.ok(list.includes("text-[12px]"), `${theme}: 12px`);
      assert.ok(list.includes("underline"), `${theme}: underline`);
      assert.ok(list.includes("text-[var(--pc-text)]"), `${theme}: theme text colour`);
      assert.doesNotMatch(cls, /pc-muted|text-\[(10|11)px\]|text-\[#|(^|\s)opacity-/, `${theme}: no faint styling`);
    }
    // The owner's "hide" setting still removes every copy: each link sits right
    // after a `!hideBadge &&` guard (or inside the `badge` constant that has one).
    for (const m of src.matchAll(LINK)) {
      const guard = src.lastIndexOf("!hideBadge &&", m.index);
      assert.ok(guard >= 0 && m.index! - guard < 400, `${theme}: link without a hideBadge guard`);
    }
  }
});
