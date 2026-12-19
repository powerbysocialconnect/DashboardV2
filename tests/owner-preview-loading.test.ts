import test from "node:test";
import assert from "node:assert/strict";
import { previewSourceState } from "../lib/themes/editorPreviewBridge";

test("the owner preview is loading until the store address has arrived", () => {
  assert.equal(previewSourceState({ loading: true, loadFailed: false, subdomain: "" }), "loading");
});

test("the owner preview is ready only once a real store address is known", () => {
  assert.equal(
    previewSourceState({ loading: false, loadFailed: false, subdomain: "sable-acre" }),
    "ready"
  );
});

test("the owner preview shows an error, not demo content, when the store has no address", () => {
  assert.equal(previewSourceState({ loading: false, loadFailed: false, subdomain: "" }), "error");
  assert.equal(previewSourceState({ loading: false, loadFailed: false, subdomain: "  " }), "error");
});

test("a failed config load shows the retry error even while loading state is still set", () => {
  assert.equal(previewSourceState({ loading: true, loadFailed: true, subdomain: "" }), "error");
  assert.equal(previewSourceState({ loading: false, loadFailed: true, subdomain: "x" }), "error");
});
