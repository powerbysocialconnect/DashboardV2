/** One Supabase read stops at 1000 rows, so a busy shop must not hide another shop's held money. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { storesWithHeldMoney } from "../lib/stalls/heldMoney";
import { fakeSupabase } from "./helpers/fakeSupabase";

const order = (id: number, store_id: string, payout_status = "held") => ({
  id: `o${id}`, store_id, is_stall_order: true, payout_status,
});

test("every shop with held money is found, however many held orders there are", async () => {
  const orders = [
    ...Array.from({ length: 2500 }, (_, i) => order(i, "busy")),
    order(2500, "quiet", "frozen"),
    order(2501, "paid", "released"),
  ];
  const held = await storesWithHeldMoney(fakeSupabase({ orders }, { maxRows: 1000 }) as never, ["busy", "quiet", "paid"]);
  assert.deepEqual([...held].sort(), ["busy", "quiet"]);
});
