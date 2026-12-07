import assert from "node:assert/strict";
import test from "node:test";
import { readErrorMessage } from "../lib/apiErrorMessage";

test("unwraps headless { error: { code, message } } payloads", () => {
  const body = {
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "Your account cannot currently make live charges.",
    },
  };
  assert.equal(
    readErrorMessage(body, "Failed to initiate checkout"),
    "Your account cannot currently make live charges."
  );
});

test("accepts an unwrapped error object or string", () => {
  assert.equal(
    readErrorMessage({ code: "BAD_REQUEST", message: "Invalid JSON request body." }, "fallback"),
    "Invalid JSON request body."
  );
  assert.equal(readErrorMessage({ error: "Store not found" }, "fallback"), "Store not found");
  assert.equal(readErrorMessage("Plain message", "fallback"), "Plain message");
});

test("falls back for anything that cannot be shown as text", () => {
  assert.equal(readErrorMessage(undefined, "fallback"), "fallback");
  assert.equal(readErrorMessage(null, "fallback"), "fallback");
  assert.equal(readErrorMessage({}, "fallback"), "fallback");
  assert.equal(readErrorMessage({ error: { code: "X" } }, "fallback"), "fallback");
  assert.equal(readErrorMessage({ error: { message: "   " } }, "fallback"), "fallback");
  assert.equal(readErrorMessage(42, "fallback"), "fallback");
});
