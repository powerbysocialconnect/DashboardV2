import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const header = readFileSync(path.join(root, "themes/groundwork/Header.tsx"), "utf8");
const css = readFileSync(path.join(root, "themes/groundwork/theme.css"), "utf8");

/** The source block that starts at the given class name and runs to the next "</nav>". */
function navBlock(className: string): string {
  const start = header.indexOf(`className="${className}"`);
  assert.ok(start >= 0, `${className} block exists`);
  return header.slice(start, header.indexOf("</nav>", start));
}

test("the open menu lists every header link, from the same list and in the same order", () => {
  const row = navBlock("nav");
  const panel = navBlock("menu-nav");
  assert.match(row, /\{menu\.map\(\(item\)/, "the header row maps over the menu list");
  assert.match(panel, /\{menu\.map\(\(item\)/, "the open menu maps over the same menu list");
  assert.ok(!/slice\(|filter\(/.test(panel), "the open menu does not drop or trim links");
});

test("menu links can grow to fit long names instead of clipping them", () => {
  const rule = css.match(/\.menu-nav a\{[^}]*\}/g) ?? [];
  assert.ok(rule.length > 0, "menu link rules exist");
  for (const r of rule) {
    assert.ok(!/(^|[;{])height:54px/.test(r), "no fixed 54px height on a menu link: " + r.slice(0, 60));
  }
  assert.ok(rule.some((r) => /min-height:54px/.test(r)), "menu links use a 54px minimum height");
});

test("the menu button is treated as compact when the row is hidden on phones", () => {
  assert.match(header, /rowHidden/, "header checks whether the row is hidden");
  assert.match(header, /isCompact = overflow \|\| rowHidden/, "a hidden row also switches to the menu button");
});
