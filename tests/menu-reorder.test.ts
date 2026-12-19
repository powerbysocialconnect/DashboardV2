import test from "node:test";
import assert from "node:assert/strict";
import { newDraftItem, reorderItems, type DraftItem } from "@/lib/dashboard/menuDraft";

const item = (label: string, children: DraftItem[] = []): DraftItem => ({
  ...newDraftItem({ label, linkType: "custom", targetUrl: "/" + label }),
  children,
});
const labels = (list: DraftItem[] = []) => list.map((i) => i.label);

test("moves a top-level page", () => {
  const items = [item("A"), item("B"), item("C")];
  assert.deepEqual(labels(reorderItems(items, null, 0, 2)), ["B", "C", "A"]);
  assert.deepEqual(labels(reorderItems(items, null, 2, 0)), ["C", "A", "B"]);
  assert.deepEqual(labels(items), ["A", "B", "C"], "input is not changed");
});

test("moves a child page only under its own parent", () => {
  const other = item("Other", [item("x"), item("y")]);
  const parent = item("Parent", [item("p1"), item("p2"), item("p3")]);
  const next = reorderItems([other, parent], parent.key, 2, 0);
  assert.deepEqual(labels(next[1].children), ["p3", "p1", "p2"]);
  assert.equal(next[0], other, "other parents are untouched");
  assert.deepEqual(labels(next), ["Other", "Parent"]);
});

test("same index returns the same list", () => {
  const items = [item("A"), item("B")];
  assert.equal(reorderItems(items, null, 1, 1), items);
});

test("out-of-range indexes leave the list unchanged", () => {
  const items = [item("A"), item("B")];
  assert.deepEqual(labels(reorderItems(items, null, 0, 5)), ["A", "B"]);
  assert.deepEqual(labels(reorderItems(items, null, -1, 0)), ["A", "B"]);
});

test("two quick moves in a row follow the dragged page", () => {
  let items = [item("A"), item("B"), item("C"), item("D")];
  items = reorderItems(items, null, 0, 1);
  items = reorderItems(items, null, 1, 2);
  assert.deepEqual(labels(items), ["B", "C", "A", "D"]);
});
