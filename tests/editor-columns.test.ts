import test from "node:test";
import assert from "node:assert/strict";
import { Window } from "happy-dom";
import { Editor, getSchema } from "@tiptap/core";
import { generateHTML, generateJSON } from "@tiptap/html/server";
import {
  flattenNestedColumns,
  unwrapColumnsHtml,
  getRichTextExtensions,
  plainTextToTiptapDoc,
  renderSanitizedRichTextHtml,
  tiptapDocToPlainText,
} from "@/lib/pages/richText";

const win = new Window();
Object.defineProperty(globalThis, "navigator", { value: win.navigator, configurable: true });
Object.assign(globalThis, {
  requestAnimationFrame: (cb: () => void) => setTimeout(cb, 0),
  cancelAnimationFrame: (id: any) => clearTimeout(id),
  window: win,
  document: win.document,
  Node: win.Node,
  Element: win.Element,
  HTMLElement: win.HTMLElement,
  MutationObserver: win.MutationObserver,
  DOMParser: win.DOMParser,
  getComputedStyle: win.getComputedStyle.bind(win),
});

function makeEditor(content: unknown = plainTextToTiptapDoc("Intro")) {
  return new Editor({
    element: document.createElement("div"),
    extensions: getRichTextExtensions(),
    content: content as any,
  });
}

const p = (text?: string) => (text ? { type: "paragraph", content: [{ type: "text", text }] } : { type: "paragraph" });
const col = (...content: any[]) => ({ type: "column", content });
const image = { type: "image", attrs: { src: "https://abc.supabase.co/storage/v1/object/public/products/stores/s1/a.png", alt: "a" } };
const threeCols = {
  type: "doc",
  content: [
    p("Before"),
    { type: "columns", content: [col(p("One")), col(p("Two")), col(image)] },
    p("After"),
  ],
};

test("columns survive save and reload: doc -> HTML -> doc", () => {
  const ext = getRichTextExtensions();
  const html = generateHTML(threeCols as any, ext);
  assert.match(html, /<div data-pxc-columns="3">/);
  const back = generateJSON(html, ext);
  const cols = (back.content as any[]).find((n) => n.type === "columns");
  assert.equal(cols.content.length, 3);
  assert.equal(cols.content[2].content[0].type, "image");
});

test("live rendering keeps columns, text and the picture after the sanitiser", () => {
  const html = renderSanitizedRichTextHtml(threeCols as any);
  assert.match(html, /<div data-pxc-columns="3">/);
  assert.equal((html.match(/data-pxc-column(?=[ >=])(?!s)/g) || []).length, 3);
  assert.match(html, /<p>One<\/p>/);
  assert.match(html, /<img src="https:\/\/abc\.supabase\.co\/storage/);
  assert.ok(html.indexOf("Before") < html.indexOf("One") && html.indexOf("Two") < html.indexOf("<img") && html.indexOf("<img") < html.indexOf("After"));
});

test("the sanitiser still blocks unsafe things inside a column", () => {
  const doc = {
    type: "doc",
    content: [
      {
        type: "columns",
        content: [
          col({ type: "image", attrs: { src: "http://evil.example/x.png" } }),
          col({ type: "paragraph", content: [{ type: "text", text: "x", marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }] }] }),
        ],
      },
    ],
  };
  const html = renderSanitizedRichTextHtml(doc as any);
  assert.doesNotMatch(html, /evil\.example/);
  assert.doesNotMatch(html, /javascript:/);
});

test("a column count the editor never makes is not given the columns layout", () => {
  const html = renderSanitizedRichTextHtml({ type: "doc", content: [{ type: "columns", content: [col(p("a"))] }] } as any);
  assert.doesNotMatch(html, /data-pxc-columns="\d"/);
  assert.match(html, /<p>a<\/p>/);
});

test("columns inside columns are flattened so the content is kept", () => {
  const nested = {
    type: "doc",
    content: [
      { type: "columns", content: [col(p("A"), { type: "columns", content: [col(p("inner1")), col(p("inner2"))] }), col(p("B"))] },
    ],
  };
  const flat = flattenNestedColumns(nested);
  assert.equal(JSON.stringify(flat).match(/"columns"/g)?.length, 1);
  const html = renderSanitizedRichTextHtml(nested as any);
  assert.equal((html.match(/data-pxc-columns/g) || []).length, 1);
  for (const t of ["A", "inner1", "inner2", "B"]) assert.match(html, new RegExp(`<p>${t}</p>`));
});

test("old pages render exactly as before (no columns markup, no extra attributes)", () => {
  const old = {
    type: "doc",
    content: [
      { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Hello" }] },
      p("Plain text"),
      { type: "bulletList", content: [{ type: "listItem", content: [p("one")] }] },
    ],
  };
  assert.equal(
    renderSanitizedRichTextHtml(old as any),
    '<h2>Hello</h2><p>Plain text</p><ul><li><p>one</p></li></ul>'
  );
});

test("plain text for search reads each column in order", () => {
  assert.equal(tiptapDocToPlainText(threeCols), "Before\n\nOne\n\nTwo\n\nAfter");
});

test("editor schema: 2 to 4 columns, never nested", () => {
  const schema = getSchema(getRichTextExtensions());
  const ok = (json: any) => { try { schema.nodeFromJSON(json).check(); return true; } catch { return false; } };
  const mk = (n: number, inner?: any) => ({ type: "columns", content: Array.from({ length: n }, () => col(inner ?? p("x"))) });
  assert.equal(ok({ type: "doc", content: [mk(2)] }), true);
  assert.equal(ok({ type: "doc", content: [mk(4)] }), true);
  assert.equal(ok({ type: "doc", content: [mk(1)] }), false);
  assert.equal(ok({ type: "doc", content: [mk(5)] }), false);
  assert.equal(ok({ type: "doc", content: [mk(2, mk(2))] }), false);
});

test("insertColumns adds empty columns with the cursor in the first one, keeping the text around", () => {
  const ed = makeEditor({ type: "doc", content: [p("Intro"), p("Outro")] });
  ed.commands.setTextSelection(3);
  assert.equal(ed.commands.insertColumns(3), true);
  const json = ed.getJSON() as any;
  assert.deepEqual(json.content.map((n: any) => n.type), ["paragraph", "columns", "paragraph"]);
  assert.equal(json.content[1].content.length, 3);
  assert.equal(tiptapDocToPlainText(json), "Intro\n\nOutro");
  assert.ok(ed.state.selection.$from.node(-1).type.name === "column");
  // Typing lands in the first column.
  ed.commands.insertContent("Hello");
  assert.equal((ed.getJSON() as any).content[1].content[0].content[0].content[0].text, "Hello");
  ed.destroy();
});

test("insertColumns at the end of the page leaves a paragraph below, and refuses inside columns", () => {
  const ed = makeEditor(plainTextToTiptapDoc("Only"));
  ed.commands.focus("end");
  ed.commands.insertColumns(2);
  const types = (ed.getJSON() as any).content.map((n: any) => n.type);
  assert.equal(types.at(-1), "paragraph");
  assert.equal(ed.commands.insertColumns(2), false);
  assert.equal(ed.commands.insertColumns(7), false);
  ed.destroy();
});

test("an empty paragraph is replaced by the columns, not left above them", () => {
  const ed = makeEditor({ type: "doc", content: [p("Top"), p()] });
  ed.commands.focus("end");
  ed.commands.insertColumns(2);
  const types = (ed.getJSON() as any).content.map((n: any) => n.type);
  assert.deepEqual(types, ["paragraph", "columns", "paragraph"]);
  ed.destroy();
});

test("add and remove a column, within 2 to 4", () => {
  const ed = makeEditor(plainTextToTiptapDoc("x"));
  ed.commands.insertColumns(2);
  assert.equal(ed.commands.removeColumn(), false, "cannot go below 2");
  assert.equal(ed.commands.addColumn(), true);
  assert.equal(ed.commands.addColumn(), true);
  assert.equal(ed.commands.addColumn(), false, "cannot go above 4");
  const count = () => (ed.getJSON() as any).content.find((n: any) => n.type === "columns").content.length;
  assert.equal(count(), 4);
  assert.equal(ed.commands.removeColumn(), true);
  assert.equal(count(), 3);
  ed.destroy();
});

test("removing a column and undo gives the column back", () => {
  const ed = makeEditor({ type: "doc", content: [{ type: "columns", content: [col(p("A")), col(p("B")), col(p("C"))] }, p("after")] });
  ed.commands.setTextSelection(4); // inside A
  assert.equal(ed.commands.removeColumn(), true);
  assert.equal(tiptapDocToPlainText(ed.getJSON()), "B\n\nC\n\nafter");
  ed.commands.undo();
  assert.equal(tiptapDocToPlainText(ed.getJSON()), "A\n\nB\n\nC\n\nafter");
  ed.destroy();
});

test("delete columns keeps the content around the block; undo and redo behave", () => {
  const ed = makeEditor({ type: "doc", content: [p("Before"), { type: "columns", content: [col(p("A")), col(p("B"))] }, p("After")] });
  ed.commands.setTextSelection(12); // inside a column
  assert.equal(ed.commands.deleteColumns(), true);
  assert.equal(tiptapDocToPlainText(ed.getJSON()), "Before\n\nAfter");
  ed.commands.undo();
  assert.equal(tiptapDocToPlainText(ed.getJSON()), "Before\n\nA\n\nB\n\nAfter");
  ed.commands.redo();
  assert.equal(tiptapDocToPlainText(ed.getJSON()), "Before\n\nAfter");
  ed.destroy();
});

test("deleting the only block on a page leaves one empty paragraph", () => {
  const ed = makeEditor({ type: "doc", content: [{ type: "columns", content: [col(p("A")), col(p("B"))] }] });
  ed.commands.setTextSelection(4);
  ed.commands.deleteColumns();
  assert.deepEqual((ed.getJSON() as any).content.map((n: any) => n.type), ["paragraph"]);
  ed.destroy();
});

test("pasted HTML with columns inside columns cannot nest", () => {
  const ed = makeEditor(plainTextToTiptapDoc("x"));
  ed.commands.insertContent(
    '<div data-pxc-columns="2"><div data-pxc-column><p>a</p><div data-pxc-columns="2"><div data-pxc-column><p>deep</p></div><div data-pxc-column><p>deeper</p></div></div></div><div data-pxc-column><p>b</p></div></div>'
  );
  const doc = ed.getJSON() as any;
  // Whatever the editor made of it, no column may hold columns, and no text is lost.
  const nested = (n: any, inCol = false): boolean =>
    (inCol && n.type === "columns") || (n.content || []).some((c: any) => nested(c, inCol || n.type === "column"));
  assert.equal(nested(doc), false);
  const text = tiptapDocToPlainText(doc);
  for (const t of ["a", "deep", "deeper", "b"]) assert.match(text, new RegExp(t));
  ed.destroy();
});

test("columns saved inside a list or a quote are flattened and keep their content in order", () => {
  const doc = {
    type: "doc",
    content: [
      { type: "bulletList", content: [{ type: "listItem", content: [p("item"), { type: "columns", content: [col(p("L1")), col(p("L2"))] }] }] },
      { type: "blockquote", content: [{ type: "columns", content: [col(p("Q1")), col(p("Q2"))] }] },
    ],
  };
  const flat = flattenNestedColumns(doc);
  assert.equal(JSON.stringify(flat).includes('"columns"'), false);
  const html = renderSanitizedRichTextHtml(doc as any);
  assert.equal((html.match(/data-pxc-columns/g) || []).length, 0);
  const order = ["item", "L1", "L2", "Q1", "Q2"].map((t) => html.indexOf(`<p>${t}</p>`));
  assert.ok(order.every((i) => i >= 0), html);
  assert.deepEqual([...order].sort((a, b) => a - b), order);
});

test("top level columns are still kept", () => {
  const html = renderSanitizedRichTextHtml({ type: "doc", content: [{ type: "columns", content: [col(p("a")), col(p("b"))] }] } as any);
  assert.equal((html.match(/data-pxc-columns="2"/g) || []).length, 1);
});

test("pasting columns HTML where columns are off gives plain blocks in order", () => {
  const pasted = '<p>before</p><div data-pxc-columns="2"><div data-pxc-column><p>one</p><div class="keep">x</div></div><div data-pxc-column><p>two</p></div></div><p>after</p>';
  const out = unwrapColumnsHtml(pasted);
  assert.equal(out, '<p>before</p><p>one</p><div class="keep">x</div><p>two</p><p>after</p>');
  assert.equal(unwrapColumnsHtml("<p>plain</p>"), "<p>plain</p>");
});
