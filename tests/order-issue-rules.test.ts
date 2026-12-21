import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { cleanImage } from "@/lib/issues/imageClean";
import {
  amountQuote,
  fullQuote,
  issueDeadline,
  itemsQuote,
  orderLines,
  pickItems,
  publicProblemReason,
  type IssueOrder,
  type IssuePolicy,
} from "@/lib/issues/rules";

const policy: IssuePolicy = {
  trader_return_days: 14,
  store_return_days: 14,
  delivery_allowance_days: 7,
  problem_window_days: 30,
  max_age_days: 120,
  evidence_retention_days: 150,
  max_photos: 5,
};
// 2 cups at 10.00 and 1 bowl at 5.00, postage 3.00, tax 2.80, Buyer Protection 1.70.
const stall: IssueOrder = {
  id: "o",
  store_id: "s",
  is_stall_order: true,
  created_at: "2026-01-01T00:00:00Z",
  fulfilled_at: null,
  delivered_at: null,
  buyer_confirmed_at: null,
  currency: "GBP",
  total: 32.5,
  subtotal: 25,
  shipping_cost: 3,
  tax_minor: 280,
  refunded_amount: 0,
  seller_payout_minor: 2800,
  issue_seller_deduction_minor: 0,
  release_at: null,
  shipping_tracked: null,
  products: [
    { name: "Cup", quantity: 2, price: 10 },
    { name: "Bowl", quantity: 1, price: 5 },
  ],
};
const shop: IssueOrder = {
  ...stall,
  is_stall_order: false,
  total: 30,
  seller_payout_minor: 0,
  products: [{ name: "Tee", quantity: 2, price: 24, unit_price: 12 }],
};
const day = (iso: string) => new Date(iso).toISOString().slice(0, 10);
const until = (o: Partial<IssueOrder>, reason: Parameters<typeof issueDeadline>[1], returnDays = 14) => {
  const end = issueDeadline({ ...stall, ...o }, reason, policy, returnDays);
  return end && day(end.toISOString());
};

test("problems get 30 days from delivery; a change of mind gets what the seller offers, or nothing", () => {
  const delivered = { delivered_at: "2026-01-10T00:00:00Z" };
  for (const kind of [{ is_stall_order: true }, { is_stall_order: false }]) {
    for (const problem of ["not_received", "damaged", "wrong_item", "not_as_described", "missing_parts", "other"] as const) {
      for (const returnDays of [0, 14, 60]) {
        assert.equal(until({ ...delivered, ...kind }, problem, returnDays), "2026-02-09", `${problem} ${returnDays}`);
      }
    }
    assert.equal(until({ ...delivered, ...kind }, "changed_mind", 14), "2026-01-24");
    assert.equal(until({ ...delivered, ...kind }, "changed_mind", 60), "2026-03-11");
    assert.equal(until({ ...delivered, ...kind }, "changed_mind", 0), null);
    assert.equal(until(kind, "changed_mind", 0), null, "not before delivery either");
  }
  // No delivery date: a week after it was sent. Not sent: 120 days from the order.
  assert.equal(until({ fulfilled_at: "2026-01-03T00:00:00Z" }, "changed_mind"), "2026-01-24");
  assert.equal(until({ fulfilled_at: "2026-01-03T00:00:00Z" }, "not_received"), "2026-02-09");
  // Tracked stall orders have a real expected day: two days before the payout goes.
  const tracked = { fulfilled_at: "2026-01-03T00:00:00Z", shipping_tracked: true, release_at: "2026-01-08T00:00:00Z" };
  assert.equal(until(tracked, "changed_mind"), "2026-01-20");
  assert.equal(until({ ...tracked, is_stall_order: false }, "changed_mind"), "2026-01-24", "stores do not set one");
  assert.equal(until({ ...tracked, buyer_confirmed_at: "2026-01-05T00:00:00Z" }, "changed_mind"), "2026-01-19");
  assert.equal(until({}, "damaged"), "2026-05-01");
  assert.equal(until({ delivered_at: "2026-04-28T00:00:00Z" }, "damaged"), "2026-05-28", "a slow delivery still gets 30 days");
});

test("picked items are rebuilt from the order; anything that does not fit is refused", () => {
  assert.equal(pickItems(stall, null), null);
  assert.equal(pickItems(stall, [{ index: 0, quantity: 2 }, { index: 1, quantity: 1 }]), null);
  assert.deepEqual(pickItems(stall, [{ index: 0, quantity: 1, valueMinor: 999999, name: "Gold" }]), [
    { index: 0, name: "Cup", quantity: 1, valueMinor: 1000 },
  ]);
  for (const bad of [[], "all", [{ index: 5, quantity: 1 }], [{ index: 0, quantity: 3 }], [{ index: 0, quantity: 0.5 }], [null],
    [{ index: "__proto__", quantity: 1 }], [{ index: 0, quantity: 1 }, { index: 0, quantity: 1 }]]) {
    assert.equal(pickItems(stall, bad), undefined, JSON.stringify(bad));
  }
  assert.equal(orderLines(shop)[0].valueMinor, 2400, "a store line price is already the line total");
});

test("amounts: item plus its tax for a stall, never more than is left", () => {
  assert.deepEqual(itemsQuote(stall, [{ valueMinor: 1000 }]), { full: false, refundMinor: 1100, deductionMinor: 1000 });
  assert.deepEqual(fullQuote(stall), { full: true, refundMinor: 3250, deductionMinor: 2800 });
  assert.deepEqual(fullQuote({ ...stall, refunded_amount: 11, issue_seller_deduction_minor: 1000 }), {
    full: true,
    refundMinor: 2150,
    deductionMinor: 1800,
  });
  assert.deepEqual(itemsQuote(shop, [{ valueMinor: 1200 }]), { full: false, refundMinor: 1200, deductionMinor: 0 });
  for (const bad of [0, -5, 1.5, "500", NaN, 3251, null]) assert.equal(amountQuote(stall, bad), null, String(bad));
  // Every possible typed amount: the seller pays their share and always keeps something, and the platform pays only tax.
  for (let a = 1; a < 3250; a++) {
    const q = amountQuote(stall, a);
    if (!q) continue;
    assert.ok(q.deductionMinor > 0 && q.deductionMinor <= a && q.deductionMinor < 2800, `${a}`);
    assert.ok(a - q.deductionMinor <= 280, `${a}`);
  }
});

test("the internal payout note never reaches people", () => {
  assert.equal(publicProblemReason("Refund request:abc"), "Refund request open");
  assert.equal(publicProblemReason("Box was empty"), "Box was empty");
  assert.equal(publicProblemReason(null), null);
});

test("photos: hidden data goes, the picture stays the same", async () => {
  const base = sharp({ create: { width: 60, height: 40, channels: 3, background: { r: 200, g: 40, b: 90 } } });
  const exif = { IFD0: { Copyright: "SECRET-OWNER", Make: "SECRET-CAMERA" }, IFD3: { GPSLatitude: "51/1 30/1 0/1" } };
  for (const format of ["jpeg", "png", "webp"] as const) {
    const input = Buffer.concat([
      await base.clone().withExif(exif).toFormat(format).toBuffer(),
      Buffer.from("<script>TRAILING</script>"),
    ]);
    assert.ok(input.includes("SECRET-OWNER"), format);
    const out = cleanImage(input);
    assert.ok(out, format);
    assert.equal(out.mime, `image/${format}`);
    assert.deepEqual([out.width, out.height], [60, 40]);
    assert.ok(!out.data.includes("SECRET") && !out.data.includes("TRAILING"), format);
    assert.equal((await sharp(out.data).metadata()).exif, undefined, format);
    assert.ok((await sharp(out.data).raw().toBuffer()).equals(await sharp(input).raw().toBuffer()), `${format} pixels`);
    assert.ok(cleanImage(out.data)?.data.equals(out.data), `${format} cleaning twice changes nothing`);
    for (let cut = 0; cut < input.length - 26; cut += 7) cleanImage(input.subarray(0, cut));
    assert.equal(cleanImage(input.subarray(0, 60)), null);
  }
  const turned = await base.clone().withMetadata({ orientation: 6 }).jpeg().toBuffer();
  const kept = await sharp(cleanImage(turned)!.data).metadata();
  assert.equal(kept.orientation, 6);
  const progressive = await base.clone().jpeg({ progressive: true }).toBuffer();
  assert.ok(await sharp(Buffer.from(cleanImage(progressive)!.data)).stats());
});

test("photos: everything else is refused", async () => {
  const gif = await sharp({ create: { width: 5, height: 5, channels: 3, background: "red" } }).gif().toBuffer();
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
  const fakes = [Buffer.alloc(0), Buffer.from([0xff, 0xd8]), gif, svg, Buffer.from("%PDF-1.7"), Buffer.from("MZ\0\0")];
  for (const f of fakes) assert.equal(cleanImage(f), null);
  // A tiny file that claims to be enormous.
  const png = await sharp({ create: { width: 5, height: 5, channels: 3, background: "red" } }).png().toBuffer();
  png.writeUInt32BE(100_000, 16);
  assert.equal(cleanImage(png), null);
});
