/** Rose Reverie, Noir Editorial and Foil Pop: a live stall with no items shows no example prices, names or links. */
import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { resolveStallLook } from "@/lib/stalls/look";
import type { StallItemData } from "@/lib/stalls/item";
import { StallProvider } from "@/components/themes/stall-kit/StallContext";
import { ThemeFrame } from "@/components/themes/shared/ThemeFrame";
import { ROSE_REVERIE_PRESET } from "@/themes/rose-reverie/definition";
import { NOIR_EDITORIAL_PRESET } from "@/themes/noir-editorial/definition";
import { FOIL_POP_PRESET } from "@/themes/foil-pop/definition";
import roseDef from "@/themes/rose-reverie/definition";
import noirDef from "@/themes/noir-editorial/definition";
import foilDef from "@/themes/foil-pop/definition";
import { RoseReverieHome } from "@/themes/rose-reverie/RoseReverieHome";
import { NoirEditorialHome } from "@/themes/noir-editorial/NoirEditorialHome";
import { FoilHome } from "@/themes/foil-pop/FoilHome";

const liveStall = { currency: "GBP", buyerProtection: true, acceptsOffers: false, subdomain: "mine", shipping: { services: [], freeOverMinor: null }, maxPinned: 1, canHideBranding: true, location: "", socials: { items: [], shape: "round" } } as never;
const header = { logo: "", items: "Items", allItems: "All items", categories: [], address: "https://x", sampleBadge: false };

const cases = [
  { name: "Rose Reverie", code: "rose-reverie", def: roseDef, preset: ROSE_REVERIE_PRESET, render: (p: any) => React.createElement(RoseReverieHome as any, p) },
  { name: "Noir Editorial", code: "noir-editorial", def: noirDef, preset: NOIR_EDITORIAL_PRESET, render: (p: any) => React.createElement(NoirEditorialHome as any, p) },
  { name: "Foil Pop", code: "foil-pop", def: foilDef, preset: FOIL_POP_PRESET, render: (p: any) => React.createElement(FoilHome as any, { ...p, sections: [], header, initialCategory: "" }) },
] as const;

function render(c: (typeof cases)[number], opts: { stall: unknown; isLiveEmpty: boolean; isSample: boolean; items: StallItemData[]; sampleHref: string | null }) {
  const look = resolveStallLook(c.def as any, {});
  const value = {
    storeId: null, look, stall: opts.stall, name: "Mine", location: "", avatar: "", homeHref: "/", isPreview: false,
    isSample: opts.isSample, isLiveEmpty: opts.isLiveEmpty, isDemo: false, hideBranding: false, reportLabel: "Report stall",
    postage: undefined, sectionStyle: () => undefined,
    cart: { items: [], open: false, setOpen() {}, add() {}, setQuantity() {}, remove() {} },
  };
  const pick = (v: unknown, ex: string, fromStall = "") => (typeof v === "string" && v.trim() ? v : fromStall || (opts.isSample && !opts.stall ? ex : ""));
  return renderToStaticMarkup(
    React.createElement(ThemeFrame, { themeCode: c.code, store: { id: "s1", name: "Mine" }, products: [], categories: [] } as never,
      React.createElement(StallProvider, { value: value as never },
        c.render({
          preset: c.preset, items: opts.items, sec: () => ({}), pick, link: "mine.pixeocommerce.com",
          itemHref: (i: StallItemData) => `/product/${i.handle}`, sampleHref: opts.sampleHref,
        })))
  );
}

for (const c of cases) {
  test(`${c.name}: a live stall with no items shows no sample prices, names or links`, () => {
    // Foil keeps its sample layout on a live stall (photo only); Rose and Noir switch it off.
    const html = render(c, { stall: liveStall, isLiveEmpty: true, isSample: c.code === "foil-pop", items: [], sampleHref: null });
    for (const it of c.preset.sample.items) assert.ok(!html.includes(it.title), `sample title leaked: ${it.title}`);
    assert.ok(!/£|&pound;/.test(html), "no price");
    assert.ok(!/href="[^"]*product/.test(html), "no item link");
    assert.ok(html.includes("Your item"), "neutral placeholder title");
  });

  test(`${c.name}: a theme demo still shows its example items`, () => {
    const html = render(c, { stall: null, isLiveEmpty: false, isSample: true, items: [], sampleHref: "/stalls/x" });
    assert.ok(html.includes(c.preset.sample.items[0].title), "demo keeps example title");
  });
}
