/** A live stall with zero items keeps its layout but shows no example prices, names, or links. */
import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { resolveStallLook } from "@/lib/stalls/look";
import type { StallItemData } from "@/lib/stalls/item";
import { isLiveEmptyStall, showsExampleContent } from "@/components/themes/stall-kit/liveEmpty";
import { StallProvider } from "@/components/themes/stall-kit/StallContext";
import { StallHome } from "@/components/themes/stall-kit/StallHome";
import { ThemeFrame } from "@/components/themes/shared/ThemeFrame";
import { REPLAY_RACK_PRESET } from "@/themes/replay-rack/definition";
import replayRack from "@/themes/replay-rack/definition";

const liveStall = { currency: "GBP", buyerProtection: true, acceptsOffers: false, subdomain: "mine", shipping: { services: [], freeOverMinor: null }, maxPinned: 1, canHideBranding: true, location: "" } as never;
const sampleTitle = REPLAY_RACK_PRESET.sample.items[0].title;
const sampleTitles = REPLAY_RACK_PRESET.sample.items.map((m) => m.title);

test("only a live stall with no items counts as live and empty", () => {
  assert.equal(isLiveEmptyStall({ stall: liveStall, isPreview: false, itemCount: 0 }), true);
  assert.equal(isLiveEmptyStall({ stall: liveStall, isPreview: false, itemCount: 1 }), false);
  assert.equal(isLiveEmptyStall({ stall: liveStall, isPreview: true, itemCount: 0 }), false);
  assert.equal(isLiveEmptyStall({ stall: null, isPreview: false, itemCount: 0 }), false);
});

test("example content shows only in theme demos and previews with no items", () => {
  assert.equal(showsExampleContent({ stall: null, isPreview: false, itemCount: 0 }), true);
  assert.equal(showsExampleContent({ stall: null, isPreview: true, itemCount: 0 }), true);
  assert.equal(showsExampleContent({ stall: liveStall, isPreview: false, itemCount: 0 }), false);
  assert.equal(showsExampleContent({ stall: liveStall, isPreview: false, itemCount: 2 }), false);
});

const look = resolveStallLook(replayRack, {});
const realItem: StallItemData = {
  id: "real-1", handle: "real-1", title: "Real jacket", category: "Coats", pricePounds: 47, wasPounds: null,
  postagePounds: 3.5, postageService: "Standard", stock: 1, oneOfOne: true, acceptOffers: false, digital: false,
  pinned: true, sizes: [], colours: [], size: "", condition: "Good", facts: [], description: "", photos: ["/real.webp"],
} as never;

function home(opts: { stall: unknown; isSample: boolean; isLiveEmpty: boolean; items: StallItemData[]; sampleHref: string | null }) {
  const value = {
    storeId: null, look, stall: opts.stall, name: "Mine", location: "", avatar: "", homeHref: "/", isPreview: false,
    isSample: opts.isSample, isLiveEmpty: opts.isLiveEmpty, isDemo: false, hideBranding: false, reportLabel: "Report stall",
    postage: undefined, sectionStyle: () => undefined,
    cart: { items: [], open: false, setOpen() {}, add() {}, setQuantity() {}, remove() {} },
  };
  return renderToStaticMarkup(
    React.createElement(ThemeFrame, { themeCode: "replay-rack", store: { id: "s1", name: "Mine" }, products: [], categories: [] } as never,
      React.createElement(StallProvider, { value: value as never },
        React.createElement(StallHome, {
          preset: REPLAY_RACK_PRESET, items: opts.items, sec: () => ({}), order: [], pick: (v: unknown, ex: string, fromStall = "") => fromStall || (opts.isSample ? ex : ""),
          link: "mine.pixeocommerce.com", itemHref: (i: StallItemData) => `/product/${i.handle}`, sampleHref: opts.sampleHref,
        } as never)))
  );
}

test("a live stall with no items shows no sample prices, names, or links", () => {
  const html = home({ stall: liveStall, isSample: false, isLiveEmpty: true, items: [], sampleHref: null });
  for (const title of sampleTitles) assert.ok(!html.includes(title), `sample title leaked: ${title}`);
  assert.ok(!/£|&pound;/.test(html), "no price row");
  assert.ok(!html.includes("Sample"), "no Sample badge");
  assert.ok(!/href="[^"]*product/.test(html), "no item link");
  assert.ok(html.includes("Your item"), "neutral placeholder title");
});

test("a theme demo still shows its example items and prices", () => {
  const html = home({ stall: null, isSample: true, isLiveEmpty: false, items: [], sampleHref: "/stalls/replay-rack" });
  assert.ok(html.includes(sampleTitle), "demo keeps example title");
});

test("a live stall with one item shows that item, not the example", () => {
  const html = home({ stall: liveStall, isSample: false, isLiveEmpty: false, items: [realItem], sampleHref: null });
  assert.ok(html.includes("Real jacket"));
  for (const title of sampleTitles) assert.ok(!html.includes(title), `sample title leaked: ${title}`);
});
