import { test } from "node:test";
import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";
import { toStallItem, type StallItemData } from "../lib/stalls/item";
import { pickStallChoice, stallCartLine, stallChoicePrompt, startStallChoice, viewStallChoice } from "../lib/stalls/itemChoice";
import { resolveStallLineVariant } from "../lib/stalls/variants";
import { buildStallCheckoutBody } from "../components/themes/stall-kit/discountMode";

process.env.STRIPE_SECRET_KEY ||= "sk_test_unit_mock_key_000000000000";
const { reconcileStallOrderStock } = await import("../lib/stalls/webhooks");

type Reply = { data: unknown; error: { message: string } | null };
function supabase(reply: (fn: string, args: Record<string, unknown>) => Reply) {
  const calls: Array<[string, string | undefined, unknown]> = [];
  const updates: Array<Record<string, any>> = [];
  const q: any = {
    select: () => q, eq: () => q, neq: () => q, gte: () => q, lt: () => q,
    update: (p: Record<string, unknown>) => (updates.push(p), q),
    maybeSingle: async () => ({ data: null, error: null }),
    then: (r: (v: unknown) => void) => r({ data: null, error: null }),
  };
  const client = {
    from: () => q,
    rpc: async (fn: string, args: Record<string, unknown>) => {
      calls.push([fn, args.p_variant_id as string | undefined, args.p_qty]);
      return reply(fn, args);
    },
  } as unknown as SupabaseClient;
  return { client, calls, updates };
}
const order = {
  id: "o1",
  store_id: "s1",
  products: [
    { product_id: "p1", variant_id: "clay", quantity: 1 },
    { product_id: "p1", variant_id: "clay", quantity: 2 },
    { product_id: "p1", variant_id: "ink", quantity: 1 },
    { product_id: "p2", quantity: 1 },
  ],
};

test("a paid order takes each variant's stock once, duplicate lines together", async () => {
  const s = supabase(() => ({ data: true, error: null }));
  assert.deepEqual(await reconcileStallOrderStock(s.client, order), { ok: true });
  assert.deepEqual(s.calls, [
    ["decrement_variant_stock_atomic", "clay", 3],
    ["decrement_variant_stock_atomic", "ink", 1],
    ["decrement_product_stock_atomic", undefined, 1],
  ]);
  assert.ok(s.updates.at(-1)!.products.every((p: any) => p.stock_decremented === true));
});

test("a sold out variant puts back what was taken", async () => {
  const s = supabase((fn, a) => ({ data: !(fn.startsWith("decrement") && a.p_variant_id === "ink"), error: null }));
  const res = await reconcileStallOrderStock(s.client, order);
  assert.deepEqual([res.ok, res.oversold], [false, true]);
  assert.deepEqual(s.calls.filter((c) => c[0].startsWith("increment")), [["increment_variant_stock_atomic", "clay", 3]]);
});

test("a database error is tried again later, never refunded as a sell-out", async () => {
  const s = supabase((fn, a) => (fn.startsWith("decrement") && a.p_variant_id === "ink" ? { data: null, error: { message: "timeout" } } : { data: true, error: null }));
  assert.deepEqual(await reconcileStallOrderStock(s.client, order), { ok: false });
  assert.deepEqual(s.calls.at(-1), ["increment_variant_stock_atomic", "clay", 3]);
  assert.equal(s.updates.length, 0);
});

test("an item with every option switched off cannot be bought as a plain item", () => {
  const res = resolveStallLineVariant({ name: "Dress", price: 5, stock: 9, product_option_groups: [{ id: "g", name: "Colour" }], product_variants: [{ id: "v", active: false }] }, undefined);
  assert.equal(res.ok, false);
});

test("an item whose options were removed after an order sells as a plain item again", () => {
  const row = { id: "p", name: "Dress", price: 5, stock: 9, product_option_groups: [], product_variants: [{ id: "v", active: false }] };
  const res = resolveStallLineVariant(row, undefined);
  assert.deepEqual([res.ok, res.ok && res.stock, toStallItem(row).stock], [true, 9, 9]);
  assert.equal(resolveStallLineVariant(row, "v").ok, false);
  const allOff = { ...row, product_option_groups: [{ id: "g", name: "Colour" }] };
  assert.deepEqual([resolveStallLineVariant(allOff, undefined).ok, toStallItem(allOff).stock], [false, 0]);
});

const variant = (Colour: string, Size: string, pricePounds: number, stock: number, image = "") => ({
  id: `${Colour}-${Size}`, options: { Colour, Size }, label: `${Colour} / ${Size}`, pricePounds, wasPounds: null, stock, image,
});
const dress = {
  id: "p1", title: "Linen dress", pricePounds: 40, wasPounds: null, stock: 5, oneOfOne: false, photos: ["main.jpg"], sizes: [], colours: [],
  size: "", condition: "New", postagePounds: 4, digital: false,
  options: [{ name: "Colour", values: ["Clay", "Ink"] }, { name: "Size", values: ["S", "M"] }],
  variants: [variant("Clay", "S", 40, 3, "clay.jpg"), variant("Clay", "M", 40, 0, "clay.jpg"), variant("Ink", "S", 55, 2, "ink.jpg"), variant("Ink", "M", 55, 1, "ink.jpg")],
} as unknown as StallItemData;

test("picking a colour moves the price, photo and sold out sizes; the cart line names the variant", () => {
  let picked = startStallChoice(dress);
  let view = viewStallChoice(dress, {});
  assert.equal(view.from, true);
  assert.equal(stallChoicePrompt(view), "Pick a colour first.");
  // The page opens on the first colour in stock, so its price and photo match from the start.
  view = viewStallChoice(dress, picked);
  assert.deepEqual([picked, view.from, stallChoicePrompt(view)], [{ Colour: "Clay" }, false, "Pick a size first."]);

  picked = pickStallChoice(dress, picked, "Colour", "Clay");
  view = viewStallChoice(dress, picked);
  assert.deepEqual([view.pricePounds, view.photos[view.photoIndex]], [40, "clay.jpg"]);
  assert.deepEqual(view.options[1].values.map((v) => v.soldOut), [false, true]);

  picked = pickStallChoice(dress, pickStallChoice(dress, picked, "Colour", "Ink"), "Size", "M");
  view = viewStallChoice(dress, picked);
  assert.deepEqual([view.pricePounds, view.stock, view.variantId, view.missing], [55, 1, "Ink-M", null]);

  const line = stallCartLine(dress, picked, view);
  assert.deepEqual([line.id, line.variantId, line.meta, line.pricePounds, line.stock], ["p1|Ink-M", "Ink-M", "Ink / M · New", 55, 1]);
});

test("an accepted offer only shows on the variant it was agreed for", () => {
  const offer = { pricePence: 3000, expiresAt: "2099-01-01", token: "t", variantId: "Ink-S" };
  assert.equal(viewStallChoice(dress, { Colour: "Ink", Size: "S" }, offer).pricePounds, 30);
  const other = viewStallChoice(dress, { Colour: "Ink", Size: "M" }, offer);
  assert.deepEqual([other.pricePounds, other.offer], [55, null]);
});

test("the checkout body carries the variant id", () => {
  const body = buildStallCheckoutBody({
    items: [{ id: "p1|Ink-M", variantId: "Ink-M", quantity: 2 }, { id: "p2", quantity: 1 }],
    shippingServiceId: undefined, buyerCountry: "GB", digitalWaiverAccepted: false,
  });
  assert.deepEqual(body.items.map((i) => [i.productId, "variantId" in i ? i.variantId : null, i.quantity]), [["p1", "Ink-M", 2], ["p2", null, 1]]);
});
