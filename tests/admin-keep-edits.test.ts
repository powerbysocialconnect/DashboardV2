import test from "node:test";
import assert from "node:assert/strict";
import { keepEdit, keepLinkEdits } from "../lib/admin/keepEdits";

test("a reload updates untouched fields and keeps edited ones", () => {
  assert.equal(keepEdit("old", "old", "new"), "new");
  assert.equal(keepEdit("typed", "old", "new"), "typed");
  assert.equal(keepEdit("", "old", "new"), "");
});

test("social links are kept one by one", () => {
  const loaded = { instagram: "a", x: "b", youtube: "c" };
  const current = { instagram: "a", x: "", youtube: "c", facebook: "typed" };
  const next = { instagram: "a2", x: "b", youtube: "c", tiktok: "t" };
  assert.deepEqual(keepLinkEdits(current, loaded, next), {
    instagram: "a2",
    x: "",
    youtube: "c",
    tiktok: "t",
    facebook: "typed",
  });
});
