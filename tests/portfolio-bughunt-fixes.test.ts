import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const css = readFileSync(path.join(root, "themes/groundwork/theme.css"), "utf8");
const editor = readFileSync(path.join(root, "components/theme-editor/ThemeEditor.tsx"), "utf8");

/** The declaration block for an exact selector prefix in theme.css. */
function ruleBody(selector: string): string {
  const at = css.indexOf(selector);
  assert.ok(at >= 0, `theme.css has ${selector}`);
  return css.slice(at + selector.length, css.indexOf("}", at));
}

test("long words wrap inside labels, headings and the header tagline instead of running past the card", () => {
  assert.match(ruleBody('[data-pc-theme="groundwork"] .pf .label{'), /overflow-wrap:\s*anywhere/);
  assert.match(ruleBody('[data-pc-theme="groundwork"] .pf .hero-role{'), /overflow-wrap:\s*anywhere/);
  assert.match(ruleBody('[data-pc-theme="groundwork"] .pf .brand-tag{'), /overflow-wrap:\s*anywhere/);
  assert.match(ruleBody('[data-pc-theme="groundwork"] .pf .brand-tag{'), /min-width:\s*0/);
});

test("the pill button can wrap onto two lines instead of clipping its label", () => {
  const pill = ruleBody('[data-pc-theme="groundwork"] .pf .pill{');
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

test("header keeps a 24px gap from the nav and caps the CTA width so the button never touches the last link", () => {
  assert.match(ruleBody('[data-pc-theme="groundwork"] .pf .site-header{display:grid'), /column-gap:\s*24px/);
  assert.match(css, /\.pf \.site-header\{grid-template-columns:auto 1fr auto;gap:12px;column-gap:24px\}/);
  const cta = ruleBody('[data-pc-theme="groundwork"] .pf .header-cta{');
  assert.match(cta, /max-width:\s*280px/);
  assert.match(cta, /min-width:\s*0/);
});

test("clients row keeps a 24px gap between the label column and the first logo", () => {
  assert.match(ruleBody('[data-pc-theme="groundwork"] .pf .clients{display:grid'), /column-gap:\s*24px/);
  assert.match(css, /\.pf \.clients\{grid-template-columns:140px minmax\(0,1fr\);column-gap:24px;/);
});

test("Discard draft uses the editor's own confirm dialog, not window.confirm", () => {
  assert.doesNotMatch(editor, /window\.confirm\(\s*"Discard/);
  assert.match(editor, /data-testid="discard-draft-dialog"/);
  assert.match(editor, /setDiscardOpen\(true\)/);
});

test("the big hero name wraps a long word inside the card instead of running past it", () => {
  const base = css.slice(css.indexOf('[data-pc-theme="groundwork"] .pf .hero-name{--fs:'));
  const body = base.slice(0, base.indexOf("}"));
  assert.match(body, /overflow-wrap:\s*anywhere/);
  assert.doesNotMatch(body, /overflow-wrap:\s*normal/);
});
