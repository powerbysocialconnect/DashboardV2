import assert from "node:assert/strict";
import test from "node:test";
import { resolveOptionalCopy } from "../themes/core/footerCopy";

test("Core renders saved footer copy and restores the store default after a clear", () => {
  assert.equal(resolveOptionalCopy(" New copy ", "Legacy copy"), "New copy");
  assert.equal(resolveOptionalCopy("", "Legacy copy"), "Legacy copy");
  assert.equal(resolveOptionalCopy("  "), "");
  assert.equal(resolveOptionalCopy(undefined, "Legacy copy"), "Legacy copy");
});
