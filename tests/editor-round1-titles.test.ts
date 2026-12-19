import test from "node:test";
import assert from "node:assert/strict";
import { readTitle, titleSizeClass, validateTitleFields, TITLE_MAX_CHARS } from "@/lib/pages/titlePart";
import { validateSection, createBlankSection, ALLOWED_SECTION_TYPES } from "@/lib/pages/schemas";
import { partKind, newPart, pagePlainText } from "@/lib/pages/ownerPageContent";
import { renderSanitizedRichTextHtml, plainTextToTiptapDoc } from "@/lib/pages/richText";

test("title is an allowed section type and a blank title validates", () => {
  assert.ok(ALLOWED_SECTION_TYPES.includes("title"));
  const blank = createBlankSection("title");
  assert.equal(validateSection(blank), true);
  assert.equal(partKind(blank), "title");
});

test("newPart creates a valid title part for the owner editor", () => {
  const p = newPart("title");
  assert.equal(p.type, "title");
  assert.equal(validateSection(p), true);
});

test("readTitle falls back to safe values for bad stored data", () => {
  const t = readTitle({ title_size: "huge", title_align: "right", title_level: "h4", title_text: 42 } as any);
  assert.equal(t.size, "l");
  assert.equal(t.align, "left");
  assert.equal(t.level, "h2");
  assert.equal(t.text, "");
});

test("readTitle keeps valid values and clips long text", () => {
  const long = "a".repeat(TITLE_MAX_CHARS + 50);
  const t = readTitle({ title_size: "xl", title_align: "center", title_level: "h1", title_text: long } as any);
  assert.equal(t.size, "xl");
  assert.equal(t.align, "center");
  assert.equal(t.level, "h1");
  assert.equal(t.text.length, TITLE_MAX_CHARS);
});

test("validateTitleFields rejects unknown sizes, alignments and levels", () => {
  assert.notEqual(validateTitleFields({ title_size: "xxl" } as any), true);
  assert.notEqual(validateTitleFields({ title_align: "justify" } as any), true);
  assert.notEqual(validateTitleFields({ title_level: "h4" } as any), true);
  assert.notEqual(validateTitleFields({ title_text: { html: "<b>x</b>" } } as any), true);
  assert.equal(validateTitleFields({ title_size: "xl", title_align: "center", title_level: "h1", title_text: "Hi" } as any), true);
});

test("validateSection rejects a title with an over-long line", () => {
  const bad = { id: "sec_x", type: "title", title_text: "b".repeat(TITLE_MAX_CHARS + 1) };
  assert.notEqual(validateSection(bad as any), true);
});

test("title sizes map to distinct classes", () => {
  const classes = (["s", "m", "l", "xl"] as const).map(titleSizeClass);
  assert.equal(new Set(classes).size, 4);
});

test("title text is included in plain-text page search", () => {
  const text = pagePlainText([{ id: "sec_a", type: "title", title_text: "New collection" } as any]);
  assert.match(text, /New collection/);
});

test("H4 and the Label style survive sanitising, and unknown classes do not", () => {
  const doc = {
    type: "doc",
    content: [
      { type: "heading", attrs: { level: 4 }, content: [{ type: "text", text: "Four" }] },
      { type: "paragraph", content: [{ type: "text", text: "Tag", marks: [{ type: "pxcLabel" }] }] },
    ],
  };
  const html = renderSanitizedRichTextHtml(doc);
  assert.match(html, /<h4>Four<\/h4>/);
  assert.match(html, /<span class="pxc-label">Tag<\/span>/);
  const plain = plainTextToTiptapDoc("x");
  assert.ok(plain);
  const hostile = renderSanitizedRichTextHtml({
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text: "Y", marks: [{ type: "bold" }] }] }],
  });
  assert.doesNotMatch(hostile, /class=/);
});
