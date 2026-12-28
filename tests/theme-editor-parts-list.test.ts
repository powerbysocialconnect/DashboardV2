import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { shortPartLabel } from "../lib/themes/partLabel";

test("shortPartLabel drops the page prefix and the trailing note", () => {
  assert.equal(shortPartLabel("Home: about"), "About");
  assert.equal(shortPartLabel("Home page: selected work"), "Selected work");
  assert.equal(shortPartLabel("Services (home and Services page)"), "Services");
  assert.equal(shortPartLabel("Header"), "Header");
  assert.equal(shortPartLabel("Footer (all pages)"), "Footer");
});

test("shortPartLabel never returns an empty name", () => {
  assert.equal(shortPartLabel("(all pages)"), "(all pages)");
});

const src = readFileSync(
  path.join(process.cwd(), "components/theme-editor/ThemeEditor.tsx"),
  "utf8"
).replace(/\r\n/g, "\n");

test("parts list is grouped into header, page and footer", () => {
  assert.match(src, /partGroups\.map\(/);
  assert.match(src, /title: "Header"/);
  assert.match(src, /title: "Footer"/);
  assert.match(src, /title: isStall \? pageLabel : `\$\{pageLabel\} page`/);
});

test("logo label says Website logo on a website and Store logo on a store", () => {
  const logo = readFileSync(
    path.join(process.cwd(), "components/theme-editor/StoreLogoLink.tsx"),
    "utf8"
  );
  assert.match(logo, /isWebsite \? "Website logo" : "Store logo"/);
  assert.match(src, /const isWebsite = isSitePlanName\(planSlug\) \|\| Boolean\(themeDef\?\.websiteOnly\)/);
  assert.match(src, /\{logoLabel\(isWebsite\)\}/);
  assert.doesNotMatch(src, />Store logo</);
  assert.doesNotMatch(src, /Store Logo\n/);
  assert.match(src, /const w = isStall && !upgradedStall \? STALL_WORDS : siteWords\(isWebsite\);/);
  assert.match(src, /across the whole \{w\.site\}/);
});

test("row controls stay reachable on touch and keyboard", () => {
  assert.match(src, /group-focus-within:flex/);
  assert.match(src, /\[@media\(hover:none\)\]:flex/);
});
