import test from "node:test";
import assert from "node:assert/strict";
import {
  ICON_ROW_ICONS,
  ICON_ROW_MAX_ITEMS,
  ICON_ROW_TITLE_MAX,
  ICON_ROW_TEXT_MAX,
  cleanIconRowItem,
  iconRowPart,
  isIconRowIcon,
  readIconRow,
} from "@/lib/pages/parts/iconRow";
import { validateSection } from "@/lib/pages/schemas";
import type { PageSection } from "@/types/database";

const emoji = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

type Row = { icon: string; title: string; text: string };

/** The stored section is a loose record, so read its rows the way the block does. */
function rowsOf(section: unknown): Row[] {
  return ((section as Record<string, any>).items ?? []) as Row[];
}

test("the icon picker has 30 unique Lucide ids and no emojis", () => {
  assert.equal(ICON_ROW_ICONS.length, 30);
  assert.equal(new Set(ICON_ROW_ICONS.map((i) => i.id)).size, 30);
  for (const icon of ICON_ROW_ICONS) {
    assert.ok(icon.id && icon.label, "every icon needs an id and a plain label");
    assert.doesNotMatch(icon.id, emoji);
    assert.doesNotMatch(icon.label, emoji);
    assert.ok(isIconRowIcon(icon.id));
  }
});

test("a new part has three empty rows and valid icons", () => {
  const part = iconRowPart.defaults("part-1") as PageSection & Record<string, any>;
  assert.equal(part.id, "part-1");
  assert.equal(part.type, "icon_row");
  const items = rowsOf(part);
  assert.equal(items.length, 3);
  for (const item of items) {
    assert.ok(isIconRowIcon(item.icon));
    assert.equal(item.title, "");
    assert.equal(item.text, "");
  }
});

test("clean keeps known fields, strips tags and control characters, and caps length", () => {
  const cleaned = iconRowPart.clean({
    id: "p1",
    type: "icon_row",
    evil: "drop me",
    items: [
      { icon: "truck", title: "<b>Free</b>\u0000 delivery", text: `<script>x</script>${"a".repeat(200)}` },
      { icon: "made-up", title: "Easy returns", text: "Within 30 days" },
    ],
  }) as PageSection & Record<string, any>;

  assert.equal(cleaned.id, "p1");
  assert.equal(cleaned.type, "icon_row");
  assert.equal((cleaned as any).evil, undefined);
  const items = rowsOf(cleaned);
  assert.equal(items.length, 2);
  assert.equal(items[0].title, "Free delivery");
  assert.ok(items[0].text.length <= ICON_ROW_TEXT_MAX);
  assert.doesNotMatch(items[0].text, /[<>]/);
  assert.equal(items[1].icon, "star", "an unknown icon falls back to a safe one");
  assert.ok(items[1].title.length <= ICON_ROW_TITLE_MAX);
});

test("clean pads up to two rows and trims down to four", () => {
  const one = iconRowPart.clean({ id: "p2", items: [{ icon: "leaf", title: "One", text: "" }] });
  assert.equal(rowsOf(one).length, 2);

  const many = iconRowPart.clean({
    id: "p3",
    items: Array.from({ length: 9 }, (_, i) => ({ icon: "star", title: `T${i}`, text: "" })),
  });
  assert.equal(rowsOf(many).length, ICON_ROW_MAX_ITEMS);
});

test("readIconRow always returns 2 to 4 safe rows", () => {
  assert.equal(readIconRow({}).length, 2);
  assert.equal(readIconRow({ items: "nope" }).length, 2);
  assert.equal(readIconRow({ items: [{}, "bad", null, { icon: "smile", title: "Hi", text: "There" }] }).length, 4);
});

test("cleanIconRowItem ignores HTML and never returns an emoji icon", () => {
  const item = cleanIconRowItem({ icon: "truck", title: "  A   B  ", text: "<i>x</i>" });
  assert.deepEqual(item, { icon: "truck", title: "A B", text: "x" });
});

test("the save path accepts 2 to 4 string rows and rejects other shapes", () => {
  const good = {
    id: "p4",
    type: "icon_row",
    items: [
      { icon: "truck", title: "Delivery", text: "Fast" },
      { icon: "heart", title: "Loved", text: "By customers" },
    ],
  } as unknown as PageSection;
  assert.equal(validateSection(good), true);

  const tooMany = {
    id: "p5",
    type: "icon_row",
    items: Array.from({ length: 5 }, () => ({ icon: "star", title: "x", text: "y" })),
  } as unknown as PageSection;
  assert.match(String(validateSection(tooMany)), /2 to 4/);

  const badItem = {
    id: "p6",
    type: "icon_row",
    items: [{ icon: 1, title: "x", text: "y" }, { icon: "star", title: "x", text: "y" }],
  } as unknown as PageSection;
  assert.match(String(validateSection(badItem)), /icon, a title and a line of text/);
});

test("clean keeps the shared look field when it is valid", () => {
  const cleaned = iconRowPart.clean({
    id: "p7",
    items: [
      { icon: "star", title: "A", text: "B" },
      { icon: "star", title: "C", text: "D" },
    ],
    look: { background: "none", spaceAbove: "m", spaceBelow: "l" },
  }) as PageSection & Record<string, any>;
  assert.deepEqual(cleaned.look, { background: "none", spaceAbove: "m", spaceBelow: "l" });
});
