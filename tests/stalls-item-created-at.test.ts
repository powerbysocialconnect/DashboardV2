import assert from "node:assert/strict";
import test from "node:test";
import { toStallItem } from "../lib/stalls/item.ts";

test("toStallItem exposes optional createdAt from created_at", () => {
  const withDate = toStallItem({
    id: "item-1",
    name: "Test Jacket",
    price: 45,
    created_at: "2026-12-15T10:30:00.000Z",
  });
  assert.equal(withDate.createdAt, "2026-12-15T10:30:00.000Z");

  const withoutDate = toStallItem({
    id: "item-2",
    name: "Older Jacket",
    price: 30,
  });
  assert.equal(withoutDate.createdAt, undefined);
});
