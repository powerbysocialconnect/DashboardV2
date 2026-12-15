import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const css = readFileSync(path.join(root, "themes/portfolio/theme.css"), "utf8");
const editor = readFileSync(path.join(root, "components/theme-editor/ThemeEditor.tsx"), "utf8");

/** The declaration block for an exact selector prefix in theme.css. */
function ruleBody(selector: string): string {
  const at = css.indexOf(selector);
  assert.ok(at >= 0, `theme.css has ${selector}`);
  return css.slice(at + selector.length, css.indexOf("}", at));
}

test("long words wrap inside labels, headings and the header tagline instead of running past the card", () => {
  assert.match(ruleBody('[data-pc-theme="portfolio"] .pf .label{'), /overflow-wrap:\s*anywhere/);
  assert.match(ruleBody('[data-pc-theme="portfolio"] .pf .hero-role{'), /overflow-wrap:\s*anywhere/);
  assert.match(ruleBody('[data-pc-theme="portfolio"] .pf .brand-tag{'), /overflow-wrap:\s*anywhere/);
  assert.match(ruleBody('[data-pc-theme="portfolio"] .pf .brand-tag{'), /min-width:\s*0/);
});

test("the pill button can wrap onto two lines instead of clipping its label", () => {
  const pill = ruleBody('[data-pc-theme="portfolio"] .pf .pill{');
  assert.match(pill, /white-space:\s*normal/);
  assert.match(pill, /min-height:\s*50px/);
  assert.doesNotMatch(pill, /white-space:\s*nowrap/);
});

test("Reset part uses the editor's own confirm dialog and short part names, not window.confirm", () => {
  assert.doesNotMatch(editor, /window\.confirm\(\s*`Reset/);
  assert.match(editor, /data-testid="reset-part-dialog"/);
  assert.match(editor, /setResetPartId\(activeSection\.id\)/);
  assert.match(editor, /shortPartLabel\(themeDef\?\.editableSections/);
  assert.match(editor, /const label = shortPartLabel\(/);
});
