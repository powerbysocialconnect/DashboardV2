import test from "node:test";
import assert from "node:assert/strict";
import { cleanFaqRows, publicFaqRows, faqPart, newFaqRow, FAQ_MAX_ROWS, FAQ_MAX_QUESTION, FAQ_MAX_ANSWER } from "@/lib/pages/parts/faq";
import { PART_DEFS, PART_ADDERS, partDef } from "@/lib/pages/parts";
import { validateSection, createBlankSection, ALLOWED_SECTION_TYPES } from "@/lib/pages/schemas";
import { partKind, newPart, validateOwnerParts } from "@/lib/pages/ownerPageContent";

test("FAQ is a registered part with an own section type", () => {
  assert.ok(PART_DEFS.includes(faqPart));
  assert.equal(partDef("faq").sectionType, "faq_rows");
  assert.ok(PART_ADDERS.some((a) => a.id === "faq" && a.label === "FAQ"));
  // The divider still sits right before Space.
  const ids = PART_ADDERS.map((a) => a.id);
  assert.equal(ids[ids.indexOf("space") - 1], "divider");
});

test("FAQ is not offered in the admin page builder list", () => {
  assert.equal(ALLOWED_SECTION_TYPES.includes("faq_rows" as never), false);
});

test("a blank FAQ part is empty and valid, so the store shows nothing until real questions exist", () => {
  const blank = newPart("faq");
  assert.equal(blank.type, "faq_rows");
  assert.deepEqual((blank as { items: unknown[] }).items, []);
  assert.equal(validateSection(blank), true);
  assert.equal(partKind(blank), "faq");
  assert.equal(validateSection(createBlankSection("faq_rows")), true);
});

test("cleanFaqRows keeps only known fields, trims, and cuts long text", () => {
  const rows = cleanFaqRows([
    { id: "a1", question: "  Delivery?  ", answer: "x".repeat(FAQ_MAX_ANSWER + 10), extra: "<img src=x>" },
  ]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].id, "a1");
  assert.equal(rows[0].question, "Delivery?");
  assert.equal(rows[0].answer.length, FAQ_MAX_ANSWER);
  assert.deepEqual(Object.keys(rows[0]).sort(), ["answer", "id", "question"]);
});

test("cleanFaqRows gives every row a unique, safe id and drops junk entries", () => {
  const rows = cleanFaqRows([
    { id: "same", question: "a", answer: "b" },
    { id: "same", question: "c", answer: "d" },
    { id: "bad id with spaces <x>", question: "e", answer: "f" },
    null,
    "text",
    42,
  ]);
  assert.equal(rows.length, 3);
  assert.equal(new Set(rows.map((r) => r.id)).size, 3);
  for (const r of rows) assert.match(r.id, /^[a-zA-Z0-9_-]{1,80}$/);
});

test("cleanFaqRows caps the number of rows and non-list input becomes an empty list", () => {
  const many = Array.from({ length: FAQ_MAX_ROWS + 5 }, (_, i) => ({ id: `r${i}`, question: "q", answer: "a" }));
  assert.equal(cleanFaqRows(many).length, FAQ_MAX_ROWS);
  assert.deepEqual(cleanFaqRows("nope"), []);
  assert.deepEqual(cleanFaqRows(undefined), []);
});

test("the store only shows rows that have both a question and an answer", () => {
  const rows = publicFaqRows([
    { id: "ok", question: "Shipping?", answer: "Two days." },
    { id: "no-answer", question: "Returns?", answer: "   " },
    { id: "no-question", question: "", answer: "Something." },
  ]);
  assert.deepEqual(rows.map((r) => r.id), ["ok"]);
});

test("faqPart.clean keeps the look fields and drops anything unknown", () => {
  const part = faqPart.clean({
    id: "p1",
    type: "faq_rows",
    items: [{ id: "q1", question: "Q", answer: "A" }],
    look: { background: "red", spaceAbove: "m", spaceBelow: "huge" },
    style: "<style>",
  });
  assert.equal(part.type, "faq_rows");
  assert.equal(part.id, "p1");
  assert.deepEqual((part as unknown as { look: unknown }).look, { spaceAbove: "m" });
  assert.equal("style" in part, false);
});

test("save check cleans FAQ parts and rejects bad FAQ data", () => {
  const ok = validateOwnerParts([
    { id: "f1", type: "faq_rows", items: [{ id: "q1", question: "  Q  ", answer: "A", evil: 1 }] },
  ]);
  assert.equal(ok.ok, true);
  if (ok.ok) {
    const saved = ok.parts[0] as unknown as { items: Array<Record<string, unknown>> };
    assert.equal(saved.items[0].question, "Q");
    assert.equal("evil" in saved.items[0], false);
  }

  assert.equal(validateSection({ id: "f2", type: "faq_rows", items: "nope" } as never) === true, false);
  const tooMany = Array.from({ length: FAQ_MAX_ROWS + 1 }, (_, i) => ({ id: `r${i}`, question: "q", answer: "a" }));
  assert.equal(validateSection({ id: "f3", type: "faq_rows", items: tooMany } as never) === true, false);
  const longQ = [{ id: "r", question: "q".repeat(FAQ_MAX_QUESTION + 1), answer: "a" }];
  assert.equal(validateSection({ id: "f4", type: "faq_rows", items: longQ } as never) === true, false);
});

test("newFaqRow makes an empty row with an id", () => {
  const row = newFaqRow();
  assert.equal(row.question, "");
  assert.equal(row.answer, "");
  assert.match(row.id, /^[a-zA-Z0-9_-]+$/);
});
