import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ThemeFrame } from "@/components/themes/shared/ThemeFrame";
import { StallProvider } from "@/components/themes/stall-kit/StallContext";
import { StallHeroTitle } from "@/components/themes/stall-kit/StallHome";
import { resolveStallLook } from "@/lib/stalls/look";
import laFamousDef from "@/themes/la-famous-boutique/definition";
import { buildLaFamousSampleHref } from "@/themes/la-famous-boutique/Layout";
import { LaFamousHome } from "@/themes/la-famous-boutique/LaFamousHome";
import { LaFamousItemPage } from "@/themes/la-famous-boutique/LaFamousItemPage";
import { LaFamousQuickShop } from "@/themes/la-famous-boutique/LaFamousQuickShop";
import type { StallItemData } from "@/lib/stalls/item";

const liveStall = {
  currency: "GBP",
  buyerProtection: false,
  acceptsOffers: true,
  subdomain: "lafamousboutique",
  shipping: { services: [], freeOverMinor: null },
  maxPinned: 10,
  canHideBranding: true,
  location: "",
  socials: { items: [], shape: "round" },
} as never;

const sampleItem: StallItemData = {
  id: "amara",
  handle: "amara",
  title: "Amara Ruched Mini Dress",
  category: "Dresses",
  pricePounds: 56,
  wasPounds: null,
  postagePounds: 3.95,
  postageService: "UK Standard",
  stock: 10,
  oneOfOne: false,
  acceptOffers: true,
  digital: false,
  pinned: true,
  sizes: ["XS", "S", "M"],
  colours: ["Black"],
  size: "S",
  condition: "New",
  facts: [],
  description: "Sample dress",
  photos: ["/themes/la-famous-boutique/img/products/amara.jpg"],
};

function wrap(node: React.ReactNode, opts: { isPreview: boolean; isSample: boolean; isLiveEmpty: boolean; homeHref: string }) {
  const look = resolveStallLook(laFamousDef as never, {});
  const value = {
    storeId: opts.isPreview ? null : "9b5469b4-ddaf-4f41-b3de-b7ace2b74e54",
    look,
    stall: opts.isPreview ? null : liveStall,
    name: "Lafamousboutique",
    location: "",
    avatar: "",
    homeHref: opts.homeHref,
    isPreview: opts.isPreview,
    isSample: opts.isSample,
    isLiveEmpty: opts.isLiveEmpty,
    isDemo: false,
    hideBranding: true,
    reportLabel: "Report stall",
    postage: { services: [], freeOverMinor: null, selectedServiceId: null, setSelectedServiceId() {} },
    sectionStyle: () => undefined,
    cart: { items: [], open: false, setOpen() {}, add() {}, setQuantity() {}, remove() {}, clear() {} },
  };
  return renderToStaticMarkup(
    React.createElement(
      ThemeFrame,
      { themeCode: "la-famous-boutique", store: { id: "s1", name: "Lafamousboutique" }, products: [], categories: [] } as never,
      React.createElement(StallProvider, { value: value as never }, node)
    )
  );
}

test("buildLaFamousSampleHref keeps preview links on theme-preview and live links on the stall", () => {
  const previewHref = (view: string, id?: string) => `/theme-preview/la-famous-boutique?pf=${view}${id ? `&item=${id}` : ""}`;
  assert.equal(
    buildLaFamousSampleHref({ id: "amara", isPreview: true, homeHref: "/", previewHref }),
    "/theme-preview/la-famous-boutique?pf=product&item=amara"
  );
  assert.equal(
    buildLaFamousSampleHref({ id: "amara", isPreview: false, homeHref: "/", previewHref }),
    "/?sample=amara"
  );
  assert.equal(
    buildLaFamousSampleHref({ id: "sloane", isPreview: false, homeHref: "/store/lafamousboutique", previewHref }),
    "/store/lafamousboutique?sample=sloane"
  );
});

test("LaFamousItemPage disables buying and hides offers/reviews in live sample view", () => {
  const html = wrap(
    React.createElement(LaFamousItemPage, {
      item: sampleItem,
      similarItems: [{ id: "sloane", title: "Sloane Tailored Set", pricePounds: 68, image: "/x.jpg", href: "/?sample=sloane" }],
      categories: [],
      sec: () => ({}),
      itemHref: (i: StallItemData) => `/product/${i.handle}`,
      cartHref: "/cart",
      isSampleView: true,
    }),
    { isPreview: false, isSample: false, isLiveEmpty: true, homeHref: "/" }
  );
  assert.ok(html.includes("SAMPLE ITEM"), "shows SAMPLE ITEM button label");
  assert.ok(html.includes("Sample item — buying is not available on this stall yet."), "shows unavailable notice");
  assert.ok(!html.includes("Make an offer"), "hides offer button on sample view");
  assert.ok(!html.includes("lfb-rev"), "skips live reviews section for fake sample ids");
  assert.ok(html.includes('href="/?sample=sloane"'), "similar items stay on stall host");
  assert.ok(!html.includes("/theme-preview/"), "no theme-preview links leak");
});

test("LaFamousItemPage keeps ADD TO BAG enabled for real items", () => {
  const html = wrap(
    React.createElement(LaFamousItemPage, {
      item: sampleItem,
      similarItems: [],
      categories: [],
      sec: () => ({}),
      itemHref: (i: StallItemData) => `/product/${i.handle}`,
      cartHref: "/cart",
      isSampleView: false,
    }),
    { isPreview: false, isSample: false, isLiveEmpty: false, homeHref: "/" }
  );
  assert.ok(html.includes(">ADD TO BAG</button>"), "real item keeps ADD TO BAG");
  assert.ok(!html.includes("Sample item — buying is not available"), "no sample notice on real item");
});

test("LaFamousQuickShop disables buying for sample items on a live empty stall", () => {
  const html = wrap(
    React.createElement(LaFamousQuickShop, {
      item: {
        id: "amara",
        title: "Amara Ruched Mini Dress",
        pricePounds: 56,
        postagePounds: 3.95,
        image: "/x.jpg",
        colour: "Black",
        sizes: ["S"],
        href: "/?sample=amara",
      },
      onClose() {},
    }),
    { isPreview: false, isSample: false, isLiveEmpty: true, homeHref: "/" }
  );
  assert.ok(html.includes("SAMPLE ITEM"));
  assert.ok(html.includes('href="/?sample=amara"'));
  assert.ok(html.includes("disabled=\"\""));
});

test("StallHeroTitle supports rendering as h1 for LaFamousHome and defaults to strong", () => {
  const h1Html = renderToStaticMarkup(
    React.createElement(StallHeroTitle, {
      as: "h1",
      heroSelector: ".lfb-hero",
      text: "Lafamousboutique",
      fitKey: "Georgia|{}",
    })
  );
  assert.equal(h1Html, "<h1>Lafamousboutique</h1>");

  const strongHtml = renderToStaticMarkup(
    React.createElement(StallHeroTitle, {
      text: "Lafamousboutique",
      fitKey: "Georgia|{}",
    })
  );
  assert.equal(strongHtml, "<strong>Lafamousboutique</strong>");
});

test("LaFamousHome renders sample links via sampleHref and long stall name inside hero h1", () => {
  const html = wrap(
    React.createElement(LaFamousHome, {
      items: [],
      categories: [],
      sec: () => ({}),
      itemHref: (i: StallItemData) => `/product/${i.handle}`,
      sampleHref: (id: string) => `/?sample=${encodeURIComponent(id)}`,
      cartHref: "/cart",
    }),
    { isPreview: false, isSample: false, isLiveEmpty: true, homeHref: "/" }
  );
  assert.ok(html.includes("<h1>Lafamousboutique</h1>"), "hero renders fallback stall name in h1");
  assert.ok(html.includes('href="/?sample=amara"'), "live empty stall links sample card to stall host");
  assert.ok(!html.includes("/theme-preview/"), "no theme-preview links on live empty stall");
});
