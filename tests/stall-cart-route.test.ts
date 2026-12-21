import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { STALL_THEME_CODES } from "../lib/billing/plans";

const read = (rel: string) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

// Regression: /cart on a stall showed the website bag, which is always empty there.
test("a stall's /cart draws the stall itself, except La Famous Boutique, which has its own bag page", () => {
  const page = read("app/store/[subdomain]/cart/page.tsx");
  assert.match(page, /STALL_THEME_CODES\.has\(themeCode\) && themeCode !== "la-famous-boutique"/);
  assert.match(page, /return <StorefrontPage params=\{params\} \/>/);
  assert.equal(STALL_THEME_CODES.has("la-famous-boutique"), true);
});

test("every stall layout opens its own bag on /cart", () => {
  for (const file of [
    "components/themes/stall-kit/StallLayout.tsx",
    "themes/foil-pop/Layout.tsx",
    "themes/noir-editorial/Layout.tsx",
    "themes/rose-reverie/Layout.tsx",
  ]) {
    assert.match(read(file), /cartView \|\| \(!isPreview && isStallCartRoute\(pathname\)\)/, file);
  }
});
