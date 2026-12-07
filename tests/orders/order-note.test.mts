import test from "node:test";
import assert from "node:assert/strict";
import { normalizeOrderNote, orderNotesEnabled, ORDER_NOTE_MAX } from "../../lib/orders/orderNote.ts";

test("normalizeOrderNote trims, keeps line breaks and drops control characters", () => {
  assert.equal(normalizeOrderNote("  Leave with\r\nneighbour at no. 4\u0007  "), "Leave with\nneighbour at no. 4");
  assert.equal(normalizeOrderNote("a\n\n\n\n\nb"), "a\n\nb");
  assert.equal(normalizeOrderNote("Gift‮ note"), "Gift note");
});

test("normalizeOrderNote returns null for empty or non-string input", () => {
  assert.equal(normalizeOrderNote("   \n "), null);
  assert.equal(normalizeOrderNote(undefined), null);
  assert.equal(normalizeOrderNote(42), null);
});

test("normalizeOrderNote caps at 500 characters without splitting emoji", () => {
  assert.equal(normalizeOrderNote("x".repeat(900))!.length, ORDER_NOTE_MAX);
  const emoji = normalizeOrderNote("🎁".repeat(600))!;
  assert.ok(emoji.length <= ORDER_NOTE_MAX);
  assert.equal(emoji, "🎁".repeat(ORDER_NOTE_MAX / 2));
});

test("normalizeOrderNote keeps HTML as plain text (it is escaped wherever it is shown)", () => {
  assert.equal(normalizeOrderNote("<b>hi</b>"), "<b>hi</b>");
});

test("orderNotesEnabled: owner setting wins, else theme default", () => {
  assert.equal(orderNotesEnabled(null, true), true);
  assert.equal(orderNotesEnabled(null, false), false);
  assert.equal(orderNotesEnabled(undefined, undefined), true);
  assert.equal(orderNotesEnabled(true, false), true);
  assert.equal(orderNotesEnabled(false, true), false);
});

test("resolveCartDrawerConfig: the owner's order-notes setting overrides the theme default", async () => {
  const { resolveCartDrawerConfig } = await import("../../lib/themes/storefrontConfig.ts");
  const themeOff = { cartDrawer: { orderNoteEnabled: false } } as any;
  const themeOn = { cartDrawer: { orderNoteEnabled: true } } as any;
  assert.equal(resolveCartDrawerConfig(themeOff, null, { order_notes_enabled: null }).orderNoteEnabled, false);
  assert.equal(resolveCartDrawerConfig(themeOff, null, { order_notes_enabled: true }).orderNoteEnabled, true);
  assert.equal(resolveCartDrawerConfig(themeOn, null, { order_notes_enabled: false }).orderNoteEnabled, false);
  assert.equal(resolveCartDrawerConfig(themeOn, null).orderNoteEnabled, true);
});

test("merchant new-order email shows the order note, escaped", async () => {
  const { renderMerchantAlert } = await import("../../lib/email/render.ts");
  const base = {
    brand: { name: "Nyla", accent: "#111111" } as any,
    orderNumber: "#ABCD1234",
    currency: "GBP",
    items: [],
    total: 10,
    dashboardUrl: "https://example.com/dashboard/orders",
  };
  const withNote = renderMerchantAlert({ ...base, customerNote: "Leave by the <door>\nThanks" });
  assert.match(withNote.html, /Order note/);
  assert.match(withNote.html, /Leave by the &lt;door&gt;/);
  assert.doesNotMatch(withNote.html, /<door>/);
  assert.match(withNote.text, /Order note: Leave by the <door>/);
  const without = renderMerchantAlert(base);
  assert.doesNotMatch(without.html, /Order note/);
});
