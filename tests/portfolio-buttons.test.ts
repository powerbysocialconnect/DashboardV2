import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const css = readFileSync(join(process.cwd(), "themes/groundwork/theme.css"), "utf8");
const parts = readFileSync(join(process.cwd(), "themes/groundwork/parts.tsx"), "utf8");
const def = readFileSync(join(process.cwd(), "themes/groundwork/definition.ts"), "utf8");
const T = '[data-pc-theme="groundwork"]';

function rules(selectorPart: string) {
  return css.split("\n").filter((l) => l.includes(selectorPart));
}

test("Portfolio website: the owner's button colours reach the pill itself, not only the arrow dot", () => {
  const fill = css.split("\n").filter((l) => l.startsWith(`${T} .pf .pill.pc-bc{`));
  assert.equal(fill.length, 1);
  assert.match(fill[0], /background:var\(--pc-bc-bg\)/);
  assert.match(fill[0], /color:var\(--pc-bc-fg\)/);
  assert.match(css, /\.pf \.pill\.pc-bc:hover\{background:var\(--pc-bc-hover\)\}/);
  // The Pill carries the colour class and its variables.
  assert.match(parts, /className=\{`pill pill-\$\{tone\}\$\{colour\.className\}`\}/);
  assert.match(parts, /className: ` \$\{bc\.className\}`/);
});

test("Portfolio website: a button's own Custom colour sets the dot through variables, so Button Style can still restyle it", () => {
  assert.match(parts, /"--pill-dot-bg": "var\(--pc-bc-fg\)"/);
  assert.doesNotMatch(parts, /backgroundColor: "var\(--pc-bc-fg\)"/);
  for (const sel of [".pill-dark .pill-dot{", ".pill-accent .pill-dot{", ".cta-box .pill-dark .pill-dot{", ".pf-deep .pill-dark .pill-dot{"]) {
    const line = rules(sel).find((l) => l.includes(T));
    assert.ok(line, sel);
    assert.match(line!, /var\(--pill-dot-bg,/);
  }
});

test("Portfolio website: Button Style has a visible rule for Solid and for Outline, and Pill stays the default", () => {
  assert.match(def, /key: "buttonStyle"[^}]*defaultValue: "pill"/);
  assert.ok(css.includes(`${T}[data-pc-button="solid"] .pf .pill`));
  assert.ok(css.includes(`${T}[data-pc-button="outline"] .pf .pill`));
  // Pill is the base look: no rule may change the corners for it.
  assert.ok(!css.includes('[data-pc-button="pill"]'));
  // Outline: no fill, a line, and the line colour follows the owner's fill.
  const outline = rules('[data-pc-button="outline"] .pf .pill,').find((l) => l.includes("box-shadow"));
  assert.ok(outline);
  assert.match(outline!, /background:transparent/);
  assert.match(css, /--pf-line:var\(--pc-btn-bg,var\(--pc-text\)\)/);
  assert.match(css, /--pf-line:var\(--pc-btn2-bg,var\(--pc-text\)\)/);
  // Solid is not a capsule.
  assert.match(css, /data-pc-button="solid"\] \.pf \.pill[^{]*\{border-radius:calc\(var\(--pc-radius\)\*0\.5\)\}/);
});
