import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const css = readFileSync(path.join(root, "themes/groundwork/theme.css"), "utf8");

test("contact email and phone links are at least 44px tall on phone", () => {
  // The contact link rule is the one that sets .info-v a (the email and phone links).
  const at = css.indexOf(".info-v a{");
  assert.ok(at >= 0, "theme.css styles .info-v a");
  // That rule must sit inside the phone (max-width:720px) media query, the nearest @media above it.
  const media = css.lastIndexOf("@media", at);
  assert.ok(media >= 0 && css.slice(media, at).startsWith("@media (max-width:720px)"), "the rule is in the 720px phone block");
  const body = css.slice(at + ".info-v a{".length, css.indexOf("}", at));
  assert.match(body, /display:\s*inline-flex/, "link is a flex box so the tap area is the full height");
  assert.match(body, /align-items:\s*center/, "link text is centred in the tap area");
  assert.match(body, /min-height:\s*44px/, "link tap area is at least 44px tall");
});
