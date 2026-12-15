import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Meter } from "@/components/dashboard/UsageMeters";
import {
  TRAFFIC_PACK_OPTIONS,
  alertCopy,
  alertsFor,
  formatAmount,
  isPlanLimitError,
  meterAlert,
  parseUsage,
  percentUsed,
  planLimitMessage,
  visibleMeters,
  type StoreUsage,
} from "@/lib/billing/usageUi";

const usage = (over: Partial<StoreUsage> = {}): StoreUsage => ({
  products: { used: 10, limit: 50 },
  pages: { used: 1, limit: 5 },
  storageMb: { used: 100, limit: 1000 },
  bandwidthGb: { used: 3, limit: 15, estimated: true },
  plan: "Entry Online Store",
  ...over,
});

test("thresholds: 79% none, 80% warn, 100% limit, unlimited never alerts", () => {
  assert.equal(meterAlert({ used: 79, limit: 100 }), "none");
  assert.equal(meterAlert({ used: 80, limit: 100 }), "warn");
  assert.equal(meterAlert({ used: 100, limit: 100 }), "limit");
  assert.equal(meterAlert({ used: 500, limit: null }), "none");
  assert.equal(percentUsed({ used: 40, limit: 50 }), 80);
});

test("site plans hide the Products meter", () => {
  assert.deepEqual(visibleMeters(usage()), ["products", "pages", "storageMb", "bandwidthGb"]);
  assert.deepEqual(visibleMeters(usage({ products: { used: 0, limit: 0 } })), ["pages", "storageMb", "bandwidthGb"]);
});

test("a website without a website plan hides Products too, also in the warnings", () => {
  const full = usage({ products: { used: 50, limit: 50 } });
  assert.deepEqual(visibleMeters(full, true), ["pages", "storageMb", "bandwidthGb"]);
  assert.deepEqual(alertsFor(full, true), []);
  assert.equal(alertsFor(full).length, 1);
});

test("alert copy follows the spec wording; 100% sorts first", () => {
  assert.equal(alertCopy("products", 85, "Entry Online Store"), "You've used 85% of your products on Entry Online Store.");
  const list = alertsFor(usage({ products: { used: 43, limit: 50 }, bandwidthGb: { used: 15, limit: 15, estimated: true } }));
  assert.deepEqual(list.map((a) => [a.key, a.level]), [["bandwidthGb", "limit"], ["products", "warn"]]);
  assert.equal(list[1].message, "You've used 86% of your products on Entry Online Store.");
});

test("traffic packs are 25 GB £5, 100 GB £15, 250 GB £30", () => {
  assert.deepEqual(TRAFFIC_PACK_OPTIONS.map((p) => [p.gb, p.priceGbp]), [[25, 5], [100, 15], [250, 30]]);
});

test("formatting and parsing", () => {
  assert.equal(formatAmount("storageMb", 1000), "1 GB");
  assert.equal(formatAmount("storageMb", 250), "250 MB");
  assert.equal(formatAmount("bandwidthGb", 2.5), "2.5 GB");
  assert.equal(parseUsage({ products: { used: 1, limit: null }, pages: { used: 1, limit: 3 }, storageMb: { used: 1, limit: 1000 }, bandwidthGb: { used: 1, limit: 15 } })?.bandwidthGb.estimated, true);
  assert.equal(parseUsage({ products: { used: 1 } }), null);
  assert.equal(parseUsage(null), null);
});

test("plan_limit errors become a plain message", () => {
  assert.ok(isPlanLimitError({ code: "plan_limit" }));
  assert.ok(isPlanLimitError(new Error("QUOTA_EXCEEDED: products")));
  assert.ok(!isPlanLimitError(new Error("network")));
  assert.match(planLimitMessage("products", { limit: 50, plan: "Entry Online Store" }), /products limit \(50\) on Entry Online Store/);
});

test("unlimited bandwidth parses with limit null, emits no alerts, and renders without a progressbar", () => {
  const parsed = parseUsage({
    products: { used: 12, limit: null },
    pages: { used: 4, limit: null },
    storageMb: { used: 500, limit: 102400 },
    bandwidthGb: { used: 612.4, limit: null, estimated: true },
    plan: "Custom Store",
  });
  assert.ok(parsed);
  assert.equal(parsed.bandwidthGb.limit, null);
  assert.equal(alertsFor(parsed).some((a) => a.key === "bandwidthGb"), false);

  const unlimitedHtml = renderToStaticMarkup(
    React.createElement(Meter, { meterKey: "bandwidthGb", usage: parsed })
  );
  assert.match(unlimitedHtml, /612\.4 GB this month · Unlimited/);
  assert.doesNotMatch(unlimitedHtml, /role="progressbar"/);

  const limited = usage({ bandwidthGb: { used: 100, limit: 250, estimated: true }, plan: "Pro Store" });
  const limitedHtml = renderToStaticMarkup(
    React.createElement(Meter, { meterKey: "bandwidthGb", usage: limited })
  );
  assert.match(limitedHtml, /role="progressbar"/);
});
