import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { markLocalManualSignOut } from "../lib/dev-login/clientSignOut";

function fakeDocument(): { cookie: string } {
  return { cookie: "" };
}

test("dev sign-out: a local page marks the manual sign-out cookie", () => {
  const doc = fakeDocument();
  const original = (globalThis as any).document;
  (globalThis as any).document = doc;
  try {
    markLocalManualSignOut("localhost");
    assert.match(doc.cookie, /^pxc_dev_signed_out=1; path=\/;/);
    doc.cookie = "";
    markLocalManualSignOut("admin.localhost");
    assert.match(doc.cookie, /pxc_dev_signed_out=1/);
  } finally {
    (globalThis as any).document = original;
  }
});

test("dev sign-out: a non-local page does not set the cookie", () => {
  const doc = fakeDocument();
  const original = (globalThis as any).document;
  (globalThis as any).document = doc;
  try {
    markLocalManualSignOut("shop.pixeocommerce.com");
    markLocalManualSignOut("evil.example.com");
    assert.equal(doc.cookie, "");
  } finally {
    (globalThis as any).document = original;
  }
});

test("dev server binding: next dev is bound to 127.0.0.1 in the dev script and the theme previews launcher", () => {
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  assert.match(pkg.scripts.dev, /next dev .*-H 127\.0\.0\.1/);
  const launcher = readFileSync(new URL("../scripts/theme-previews.ts", import.meta.url), "utf8");
  assert.match(launcher, /"next", "dev", "-H", "127\.0\.0\.1"/);
});
