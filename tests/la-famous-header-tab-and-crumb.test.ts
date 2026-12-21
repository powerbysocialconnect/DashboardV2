import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), "utf8");

test("la-famous-boutique tabLabel keeps WOMEN only for sample/demo, empty on live stalls", () => {
  const def = read("themes/la-famous-boutique/definition.ts");
  assert.match(def, /key:\s*"tabLabel"[\s\S]*?defaultValue:\s*"WOMEN"[\s\S]*?liveValue:\s*""[\s\S]*?isSample:\s*true/);

  for (const file of [
    "themes/la-famous-boutique/LaFamousHome.tsx",
    "themes/la-famous-boutique/LaFamousItemPage.tsx",
    "themes/la-famous-boutique/LaFamousShopPage.tsx",
    "themes/la-famous-boutique/LaFamousCartPage.tsx",
  ]) {
    const src = read(file);
    assert.doesNotMatch(src, /tabLabel=\{str\(hdrSec\.tabLabel\)\s*\|\|\s*"WOMEN"\}/, `${file} still falls back to WOMEN unconditionally`);
    assert.match(src, /tabLabel=\{str\(hdrSec\.tabLabel\)\s*\|\|\s*\(isSample\s*\?\s*"WOMEN"\s*:\s*""\)\}/, `${file} should only use WOMEN for isSample`);
  }

  const chrome = read("themes/la-famous-boutique/LaFamousChrome.tsx");
  assert.match(chrome, /\{tabLabel\.trim\(\)\s*\?\s*\(\s*<span className="lfb-hd-tab"/);
});

test("LaFamousItemPage removes hard-coded Women breadcrumb", () => {
  const itemPage = read("themes/la-famous-boutique/LaFamousItemPage.tsx");
  assert.doesNotMatch(itemPage, />Women<\/a>/);
});
