import test from "node:test";
import assert from "node:assert/strict";
import { validateOwnerParts } from "@/lib/pages/ownerPageContent";
import { spacePart } from "@/lib/pages/parts/space";
import { textPart } from "@/lib/pages/parts/text";

function saved(parts: unknown[]) {
  const r = validateOwnerParts(parts);
  assert.equal(r.ok, true, r.ok ? "" : r.error);
  return (r as unknown as { ok: true; parts: Record<string, unknown>[] }).parts;
}

test("save keeps unknown saved keys on known parts", () => {
  const [p] = saved([{ id: "a", type: "cta_banner", cta_heading: "Hi", cta_button_text: "Go", legacy_flag: 1 }]);
  assert.equal(p.legacy_flag, 1);
  assert.equal(p.cta_button_text, "Go");
});

test("a button keeps its saved background colour", () => {
  const [p] = saved([{ id: "a", type: "cta_banner", cta_heading: "Hi", cta_background_color: "#123456" }]);
  assert.equal(p.cta_background_color, "#123456");
});

test("a spacer without a height stays without one (storefront default unchanged)", () => {
  const [p] = saved([{ id: "s", type: "spacer" }]);
  assert.equal("height" in p, false);
});

test("text without a rich-text doc does not gain one", () => {
  const [p] = saved([{ id: "t", type: "text", content: "Hello" }]);
  assert.equal("content_doc" in p, false);
  assert.equal(p.content, "Hello");
});

test("long text is cut on save", () => {
  const [p] = saved([{ id: "i", type: "image_text", content: "Body", heading: "x".repeat(500) }]);
  assert.equal((p.heading as string).length, 200);
});

test("theme parts are not cleaned", () => {
  const [p] = saved([{ id: "h", type: "hero", heading: "Keep me", extra: true }]);
  assert.equal(p.extra, true);
});

test("save refuses an unsafe look photo and keeps a safe look", () => {
  const bad = validateOwnerParts([{ id: "a", type: "cta_banner", cta_heading: "Hi", look: { background: "photo", backgroundImage: "javascript:1" } }]);
  assert.equal(bad.ok, false);
  const [good] = saved([{ id: "s", type: "spacer", height: 96, look: { spaceAbove: "l" } }]);
  assert.deepEqual(good.look, { spaceAbove: "l" });
});

test("text clean keeps the rich-text doc and sanitises the plain text", () => {
  const doc = { type: "doc", content: [] };
  const t = textPart.clean({ id: "t", type: "text", content: "y".repeat(25000), content_doc: doc }) as unknown as Record<string, unknown>;
  assert.equal((t.content as string).length, 20000);
  assert.equal(t.content_doc, doc);
});
