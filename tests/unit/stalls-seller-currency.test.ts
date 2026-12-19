import test from "node:test";
import assert from "node:assert/strict";
import { stallCurrencyOf } from "@/lib/stalls/currencies";
import { formatStallMoney } from "@/lib/stalls/currencies";
import { calculateSingleItemTotals, stallHeadlinePrice } from "@/lib/stalls/pricing";
import { readFileSync } from "node:fs";
import { parseOfferPence } from "@/lib/stalls/messageRules";

test("seller currency follows the shipping country, then the store country, else GBP", () => {
  assert.equal(stallCurrencyOf({ country: "US" }).currency, "USD");
  assert.equal(stallCurrencyOf({ country: "GB", stall_shipping_config: { countryCode: "de" } }).currency, "EUR");
  assert.equal(stallCurrencyOf({}).currency, "GBP");
});

test("seller money uses the stall currency, never a hard-coded pound sign", () => {
  assert.equal(stallHeadlinePrice(30, "USD").formattedAllIn, "$32.00");
  assert.equal(formatStallMoney(calculateSingleItemTotals(25, 4, "EUR").totalPence, "EUR"), "€30.75");
  const sellerFiles = [
    "app/dashboard/stall/items/page.tsx",
    "app/dashboard/stall/items/new/page.tsx",
    "app/dashboard/stall/messages/page.tsx",
    "app/dashboard/stall/messages/[threadId]/page.tsx",
    "components/stalls/StallAddItemForm.tsx",
    "components/stalls/chat/ChatThreadView.tsx",
    "lib/stalls/messaging.ts",
  ];
  for (const file of sellerFiles) {
    const src = readFileSync(file, "utf8");
    assert.doesNotMatch(src, /formatGBP|formatCompactGBP/, `${file} still formats money in GBP only`);
  }
  assert.match(readFileSync("lib/stalls/messaging.ts", "utf8"), /currency: stallCurrencyOf\(row\)\.currency/);
});

test("offer amounts typed with $ or € parse like £", () => {
  assert.equal(parseOfferPence("$24.50"), 2450);
  assert.equal(parseOfferPence("€ 24,50"), 2450);
  assert.equal(parseOfferPence("£24"), 2400);
});
