import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const header = readFileSync(path.join(root, "themes/groundwork/Header.tsx"), "utf8");
const css = readFileSync(path.join(root, "themes/groundwork/theme.css"), "utf8");

test("the header switches to the round menu button below 960px", () => {
  assert.match(header, /matchMedia\("\(max-width: 959px\)"\)/, "header checks the 960px breakpoint");
  assert.match(header, /isCompact = overflow \|\| rowHidden \|\| collides \|\| narrow/, "narrow widths also switch to the menu button");
  assert.match(header, /window\.addEventListener\("resize", check\)/, "the breakpoint is re-checked on resize");
});

test("the squeezed tablet header rules are gone: no 0.78 zoom, no 124px brand cap, no 10px nav gap", () => {
  assert.doesNotMatch(css, /zoom:\s*\.78/, "no 0.78 zoom on the header button");
  assert.doesNotMatch(css, /max-width:124px/, "no 124px brand cap");
  assert.doesNotMatch(css, /@media \(max-width:800px\)[^\n]*\.nav\{gap:10px\}/, "no 800px nav gap squeeze");
});

test("between 960px and 1100px the full nav keeps its 14px gaps and 0.88 button scale", () => {
  const block = css.slice(css.indexOf("@media (max-width:1100px)"), css.indexOf("@media (max-width:720px)"));
  assert.match(block, /\.nav\{gap:14px/, "14px nav gap");
  assert.match(block, /\.header-cta\{transform-origin:right center;zoom:\.88\}/, "0.88 header button scale");
});

test("a long website name that runs into the nav switches the header to the menu button", () => {
  assert.match(header, /range\.selectNodeContents\(brandName\)/, "the name's text edge is measured, not just the grid cell");
  assert.match(header, /collides = true/, "a collision with the nav or the button sets compact mode");
  assert.match(header, /isCompact = overflow \|\| rowHidden \|\| collides \|\| narrow/, "collision is part of the compact decision");
  assert.match(header, /useLayoutEffect\(\(\) => \{\s*checkRef\.current\(\);\s*\}\);/, "the check runs again after every render");
});
