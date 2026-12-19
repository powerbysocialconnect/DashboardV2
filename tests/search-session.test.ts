import test from "node:test";
import assert from "node:assert/strict";
import { createSearchSession, type SearchState } from "@/lib/storefront/searchSession";

type Call = { words: string; offset: number; limit: number; signal: AbortSignal; resolve: (v: any) => void; reject: (e: unknown) => void };

function setup() {
  const calls: Call[] = [];
  const states: SearchState[] = [];
  const session = createSearchSession({
    firstPage: 2,
    nextPage: 2,
    debounceMs: 1,
    onChange: (s) => states.push(s),
    fetchPage: (words, offset, limit, signal) =>
      new Promise((resolve, reject) => {
        calls.push({ words, offset, limit, signal, resolve, reject });
      }),
  });
  const last = () => states[states.length - 1];
  const wait = () => new Promise((r) => setTimeout(r, 15));
  const page = (names: string[], total = names.length) => ({ products: names.map((n) => ({ id: n, name: n })), total });
  return { calls, session, last, wait, page };
}

test("an older slow answer never replaces a newer one", async () => {
  const { calls, session, last, wait, page } = setup();
  session.setQuery("ro", true);
  await wait();
  session.setQuery("rose", true);
  await wait();
  assert.equal(calls.length, 2);
  assert.equal(calls[0].signal.aborted, true);
  calls[1].resolve(page(["rose-new"]));
  await wait();
  calls[0].resolve(page(["ro-old"])); // slow, arrives last
  await wait();
  assert.deepEqual(last().items.map((p) => p.id), ["rose-new"]);
  assert.equal(last().status, "ready");
});

test("a Show more answer that arrives after the text changed is dropped", async () => {
  const { calls, session, last, wait, page } = setup();
  session.setQuery("candle", true);
  await wait();
  calls[0].resolve(page(["c1", "c2"], 5));
  await wait();
  session.loadMore();
  assert.equal(calls[1].offset, 2);
  session.setQuery("soap", true); // typed again while "more" is in flight
  await wait();
  calls[1].resolve(page(["c3", "c4"], 5)); // late answer for "candle"
  await wait();
  assert.ok(!last().items.some((p) => p.id === "c3"));
  assert.equal(last().loadingMore, false);
  calls[2].resolve(page(["s1"]));
  await wait();
  assert.deepEqual(last().items.map((p) => p.id), ["s1"]);
});

test("typing quickly asks only once, and earlier matches stay while loading", async () => {
  const { calls, session, last, wait, page } = setup();
  session.setQuery("ab", true);
  session.setQuery("abc", true);
  session.setQuery("abcd", true);
  await wait();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].words, "abcd");
  calls[0].resolve(page(["x"]));
  await wait();
  session.setQuery("abcde", true);
  assert.equal(last().status, "loading");
  assert.deepEqual(last().items.map((p) => p.id), ["x"]);
});

test("failed search shows an error, retry asks again, failed Show more keeps the matches", async () => {
  const { calls, session, last, wait, page } = setup();
  session.setQuery("lamp", true);
  await wait();
  calls[0].reject(new Error("down"));
  await wait();
  assert.equal(last().status, "error");
  session.retry();
  await wait();
  calls[1].resolve(page(["l1", "l2"], 4));
  await wait();
  assert.equal(last().status, "ready");
  session.loadMore();
  calls[2].reject(new Error("down"));
  await wait();
  assert.equal(last().moreFailed, true);
  assert.equal(last().items.length, 2);
  session.loadMore();
  calls[3].resolve(page(["l3", "l4"], 4));
  await wait();
  assert.equal(last().items.length, 4);
});

test("closing or clearing the text stops everything and a late answer is ignored", async () => {
  const { calls, session, last, wait, page } = setup();
  session.setQuery("lamp", true);
  await wait();
  session.setQuery("", true);
  assert.equal(last().status, "idle");
  calls[0].resolve(page(["late"]));
  await wait();
  assert.equal(last().status, "idle");
  assert.equal(last().items.length, 0);
});
