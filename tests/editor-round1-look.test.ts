import test from "node:test";
import assert from "node:assert/strict";
import { cleanLook, isSafeBackgroundImage, lookRender } from "@/lib/pages/parts/look";
import { validateOwnerParts } from "@/lib/pages/ownerPageContent";

test("no look means no wrapper, so old parts render as before", () => {
  assert.equal(lookRender(undefined), null);
  assert.equal(lookRender({ background: "none", spaceAbove: "none", spaceBelow: "none" }), null);
});

test("cleanLook keeps only known keys and clamps darkness", () => {
  const out = cleanLook({ background: "neon", spaceAbove: "xl", spaceBelow: "m", darkness: 93, onclick: "x", backgroundImage: "https://cdn.example.com/a.jpg" });
  assert.deepEqual(out, { spaceBelow: "m", darkness: 80, backgroundImage: "https://cdn.example.com/a.jpg" });
  assert.equal(cleanLook({ darkness: -20 })?.darkness, 0);
  assert.equal(cleanLook("nope"), undefined);
});

test("photo addresses must be a site path or https, with no quotes or brackets", () => {
  assert.equal(isSafeBackgroundImage("/uploads/a.jpg"), true);
  assert.equal(isSafeBackgroundImage("https://x.example/a.jpg"), true);
  assert.equal(isSafeBackgroundImage("javascript:alert(1)"), false);
  assert.equal(isSafeBackgroundImage('/a.jpg");background:red'), false);
  assert.equal(isSafeBackgroundImage("http://insecure.example/a.jpg"), false);
});

test("a photo look darkens with a veil and forces white text", () => {
  const r = lookRender({ background: "photo", backgroundImage: "/uploads/a.jpg", darkness: 60 });
  assert.ok(r);
  assert.equal(r.veil, 0.6);
  assert.ok(r.style.backgroundImage?.includes("rgba(0,0,0,0.6)"));
  assert.ok(r.className.includes("!text-white"));
});

test("a photo without an address falls back to no background", () => {
  assert.equal(lookRender({ background: "photo" }), null);
});

test("theme colour uses the theme's own accent pair and dark text", () => {
  const r = lookRender({ background: "brand" });
  assert.ok(r);
  assert.equal(r.style.backgroundColor, "var(--pc-accent)");
  assert.equal(r.dark, true);
});

test("space above and below map to padding classes", () => {
  const r = lookRender({ spaceAbove: "l", spaceBelow: "s" });
  assert.ok(r);
  assert.ok(r.className.includes("pt-20"));
  assert.ok(r.className.includes("pb-6"));
});

test("validateOwnerParts rejects an unsafe background photo address", () => {
  const bad = validateOwnerParts([{ id: "a", type: "text", content: "x", look: { background: "photo", backgroundImage: "javascript:1" } }]);
  assert.equal(bad.ok, false);
  const good = validateOwnerParts([{ id: "a", type: "text", content: "x", look: { background: "photo", backgroundImage: "/uploads/a.jpg" } }]);
  assert.equal(good.ok, true);
});
