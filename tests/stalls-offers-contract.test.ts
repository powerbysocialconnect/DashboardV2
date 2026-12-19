import test from "node:test";
import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  getAcceptedOfferByToken,
  getAcceptedOfferPricePence,
  markOfferUsed,
  RESERVATION_MINUTES,
  releaseReservedOffer,
  reserveAcceptedOffer,
  resolveOfferLinePricing,
} from "@/lib/stalls/offers";
import { chatToken } from "@/lib/stalls/chatToken";
import { offerState } from "@/lib/stalls/messageRules";

process.env.STALL_CHAT_SECRET ??= "test-secret-long-enough";

type Row = Record<string, any>;

/** A tiny in-memory stand-in for the two tables, enough for the chained calls offers.ts makes. */
function fakeAdmin(threads: Row[], offers: Row[]) {
  const tables: Record<string, Row[]> = { stall_threads: threads, stall_offers: offers };
  const value = (row: Row, key: string) => {
    if (key.startsWith("stall_threads.")) {
      const t = threads.find((x) => x.id === row.thread_id);
      return t?.[key.slice("stall_threads.".length)];
    }
    return row[key];
  };
  const from = (name: string) => {
    const filters: Array<(r: Row) => boolean> = [];
    let patch: Row | null = null;
    const matching = () => tables[name].filter((r) => filters.every((f) => f(r)));
    const withJoin = (r: Row) => ({ ...r, stall_threads: threads.find((t) => t.id === r.thread_id) });
    const q: any = {
      select: () => q,
      update: (p: Row) => ((patch = p), q),
      eq: (k: string, v: unknown) => (filters.push((r) => value(r, k) === v), q),
      gt: (k: string, v: string) => (filters.push((r) => value(r, k) > v), q),
      lt: (k: string, v: string) => (filters.push((r) => typeof value(r, k) === "string" && value(r, k) < v), q),
      order: () => q,
      limit: () => q,
      maybeSingle: async () => ({ data: matching().map(withJoin)[0] ?? null }),
      then: (resolve: (v: unknown) => unknown) => {
        const rows = matching();
        if (patch) for (const r of rows) Object.assign(r, patch);
        return Promise.resolve({ data: rows.map((r) => ({ id: r.id })) }).then(resolve);
      },
    };
    return q;
  };
  return { from } as unknown as SupabaseClient;
}

const future = () => new Date(Date.now() + 3600_000).toISOString();
const past = () => new Date(Date.now() - 3600_000).toISOString();

function setup(over: Row = {}, threadOver: Row = {}) {
  const threads: Row[] = [
    { id: "11111111-1111-4111-8111-111111111111", store_id: "s1", product_id: "p1", buyer_email: "b@x.test", buyer_name: "Bea", token_version: 0, ...threadOver },
    { id: "t2", store_id: "s2", product_id: "p9", buyer_email: "c@x.test", buyer_name: "Cy", token_version: 0 },
  ];
  const offers: Row[] = [
    { id: "o1", thread_id: "11111111-1111-4111-8111-111111111111", product_id: "p1", amount_pence: 3800, status: "accepted", expires_at: future(), created_at: "2026-01-01", reserved_order_id: null, reserved_at: null, ...over },
  ];
  return { admin: fakeAdmin(threads, offers), offers };
}

const scope = { storeId: "s1", itemId: "p1" };

test("an accepted offer is found by token only for its own stall and item", async () => {
  const { admin } = setup();
  const token = chatToken("11111111-1111-4111-8111-111111111111");
  const found = await getAcceptedOfferByToken(admin, { ...scope, token });
  assert.equal(found?.pricePence, 3800);
  assert.equal(found?.storeId, "s1");
  assert.equal(found?.buyerEmail, "b@x.test");
  assert.equal(await getAcceptedOfferByToken(admin, { storeId: "s2", itemId: "p1", token }), null);
  assert.equal(await getAcceptedOfferByToken(admin, { storeId: "s1", itemId: "p2", token }), null);
  assert.equal(await getAcceptedOfferByToken(admin, { ...scope, token: "t1.forged" }), null);
  assert.equal(await getAcceptedOfferPricePence(admin, { ...scope, buyerId: "11111111-1111-4111-8111-111111111111" }), 3800);
});

test("an offer can be reserved once, and a second checkout loses", async () => {
  const { admin, offers } = setup();
  assert.equal(await reserveAcceptedOffer(admin, { offerId: "o1", ...scope, orderId: "ord1" }), true);
  assert.equal(offers[0].status, "reserved");
  assert.equal(offers[0].reserved_order_id, "ord1");
  assert.equal(await reserveAcceptedOffer(admin, { offerId: "o1", ...scope, orderId: "ord2" }), false);
  assert.equal(offers[0].reserved_order_id, "ord1");
  // A reserved offer is no longer offered a price by token.
  assert.equal(await getAcceptedOfferByToken(admin, { ...scope, token: chatToken("11111111-1111-4111-8111-111111111111") }), null);
});

test("an expired offer cannot be reserved", async () => {
  const { admin, offers } = setup({ expires_at: past() });
  assert.equal(await reserveAcceptedOffer(admin, { offerId: "o1", ...scope, orderId: "ord1" }), false);
  assert.equal(offers[0].status, "accepted");
});

test("the wrong stall or item cannot reserve, use or release an offer", async () => {
  const { admin, offers } = setup();
  assert.equal(await reserveAcceptedOffer(admin, { offerId: "o1", storeId: "s2", itemId: "p1", orderId: "x" }), false);
  assert.equal(await reserveAcceptedOffer(admin, { offerId: "o1", storeId: "s1", itemId: "p2", orderId: "x" }), false);
  assert.equal(offers[0].status, "accepted");
  await reserveAcceptedOffer(admin, { offerId: "o1", ...scope, orderId: "ord1" });
  assert.equal(await markOfferUsed(admin, { offerId: "o1", storeId: "s2" }), false);
  assert.equal(await markOfferUsed(admin, { offerId: "o1", storeId: "s1", itemId: "p2" }), false);
  assert.equal(await releaseReservedOffer(admin, { offerId: "o1", storeId: "s2" }), false);
  assert.equal(offers[0].status, "reserved");
});

test("an offer is used only from reserved, and then cannot come back", async () => {
  const { admin, offers } = setup();
  assert.equal(await markOfferUsed(admin, { offerId: "o1", storeId: "s1" }), false, "not reserved yet");
  await reserveAcceptedOffer(admin, { offerId: "o1", ...scope, orderId: "ord1" });
  assert.equal(await markOfferUsed(admin, { offerId: "o1", storeId: "s1", itemId: "p1" }), true);
  assert.equal(offers[0].status, "used");
  assert.equal(await markOfferUsed(admin, { offerId: "o1", storeId: "s1" }), false);
  assert.equal(await releaseReservedOffer(admin, { offerId: "o1", storeId: "s1" }), false);
  assert.equal(await reserveAcceptedOffer(admin, { offerId: "o1", ...scope, orderId: "ord2" }), false);
});

test("a released offer can be reserved again, but only the right order releases it", async () => {
  const { admin, offers } = setup();
  await reserveAcceptedOffer(admin, { offerId: "o1", ...scope, orderId: "ord1" });
  assert.equal(await releaseReservedOffer(admin, { offerId: "o1", storeId: "s1", orderId: "other" }), false);
  assert.equal(offers[0].status, "reserved");
  assert.equal(await releaseReservedOffer(admin, { offerId: "o1", storeId: "s1", orderId: "ord1" }), true);
  assert.equal(offers[0].status, "accepted");
  assert.equal(offers[0].reserved_order_id, null);
  assert.equal(await reserveAcceptedOffer(admin, { offerId: "o1", ...scope, orderId: "ord2" }), true);
  assert.equal(offers[0].reserved_order_id, "ord2");
});

test("the offer price never beats the live item price, and a reserved offer still reads as accepted", () => {
  assert.deepEqual(resolveOfferLinePricing(4200, 3800), { unitMinor: 3800, quantity: 1 });
  assert.deepEqual(resolveOfferLinePricing(3000, 3800), { unitMinor: 3000, quantity: 1 });
  const row = { status: "reserved" as const, expires_at: past() };
  assert.equal(offerState(row), "accepted");
});

test("a revoked link prices nothing: the thread's token_version must match", async () => {
  const { admin } = setup({}, { token_version: 1 });
  assert.equal(await getAcceptedOfferByToken(admin, { ...scope, token: chatToken("11111111-1111-4111-8111-111111111111", 0) }), null);
  const ok = await getAcceptedOfferByToken(admin, { ...scope, token: chatToken("11111111-1111-4111-8111-111111111111", 1) });
  assert.equal(ok?.pricePence, 3800);
});

test("an offer that expired while reserved cannot be marked used", async () => {
  const { admin, offers } = setup();
  await reserveAcceptedOffer(admin, { offerId: "o1", ...scope, orderId: "ord1" });
  offers[0].expires_at = past();
  assert.equal(await markOfferUsed(admin, { offerId: "o1", storeId: "s1", itemId: "p1" }), false);
  assert.equal(offers[0].status, "reserved");
});

test("a reservation whose checkout never reported back is let go on the next read", async () => {
  const { admin, offers } = setup();
  await reserveAcceptedOffer(admin, { offerId: "o1", ...scope, orderId: "ord1" });
  // Not stale yet: still held.
  assert.equal(await getAcceptedOfferByToken(admin, { ...scope, token: chatToken("11111111-1111-4111-8111-111111111111") }), null);
  assert.equal(offers[0].status, "reserved");
  offers[0].reserved_at = new Date(Date.now() - (RESERVATION_MINUTES + 1) * 60_000).toISOString();
  const back = await getAcceptedOfferByToken(admin, { ...scope, token: chatToken("11111111-1111-4111-8111-111111111111") });
  assert.equal(back?.pricePence, 3800);
  assert.equal(offers[0].status, "accepted");
  assert.equal(offers[0].reserved_order_id, null);
  assert.equal(await reserveAcceptedOffer(admin, { offerId: "o1", ...scope, orderId: "ord2" }), true);
});

test("a 40-minute-old reservation is still held (Checkout lasts 45 minutes)", async () => {
  const { admin, offers } = setup();
  await reserveAcceptedOffer(admin, { offerId: "o1", ...scope, orderId: "ord1" });
  offers[0].reserved_at = new Date(Date.now() - 40 * 60_000).toISOString();
  assert.equal(await getAcceptedOfferByToken(admin, { ...scope, token: chatToken("11111111-1111-4111-8111-111111111111") }), null);
  assert.equal(offers[0].status, "reserved");
  assert.equal(await markOfferUsed(admin, { offerId: "o1", storeId: "s1", itemId: "p1" }), true);
});
