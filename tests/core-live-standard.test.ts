import assert from "node:assert/strict";
import test from "node:test";
import { resolveOptionalCopy } from "../themes/core/footerCopy";

test("Core renders saved footer copy and does not restore legacy copy after a clear", () => {
  assert.equal(resolveOptionalCopy(" New copy ", "Legacy copy"), "New copy");
  assert.equal(resolveOptionalCopy("", "Legacy copy"), "");
  assert.equal(resolveOptionalCopy("  ", "Legacy copy"), "");
  assert.equal(resolveOptionalCopy(undefined, "Legacy copy"), "Legacy copy");
});
