import test from "node:test";
import assert from "node:assert/strict";
import { announceHelpVideoState, subscribeHelpVideoState } from "@/lib/theme-editor/helpVideoEvents";

test("help video open and close reach subscribers in order", () => {
  const target = new EventTarget();
  const seen: boolean[] = [];
  subscribeHelpVideoState((open) => seen.push(open), target);
  announceHelpVideoState(true, target);
  announceHelpVideoState(false, target);
  assert.deepEqual(seen, [true, false]);
});

test("unsubscribe stops further tour updates", () => {
  const target = new EventTarget();
  const seen: boolean[] = [];
  const unsubscribe = subscribeHelpVideoState((open) => seen.push(open), target);
  unsubscribe();
  announceHelpVideoState(true, target);
  assert.deepEqual(seen, []);
});

test("without a window the helpers do nothing and do not throw", () => {
  assert.doesNotThrow(() => announceHelpVideoState(true, undefined));
  const unsubscribe = subscribeHelpVideoState(() => {}, undefined);
  assert.equal(typeof unsubscribe, "function");
  unsubscribe();
});
