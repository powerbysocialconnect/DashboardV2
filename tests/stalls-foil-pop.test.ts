/** Foil Pop (Stall theme #08): Pro only, honest wording on a live stall, Sold state, Buyer Protection off. */
import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { canUseTheme } from "../lib/billing/plans";
import { renderableStallThemeConfig } from "../lib/stalls/downgrade";
import { buildDefaultThemeConfig } from "../lib/themes/resolveThemeConfig";
import { applyLiveHonestWords, auditThemeDefaultsCoverage } from "../lib/themes/liveHonestWords";
import foilPop from "../themes/foil-pop/definition";

const { StallProvider } = await import("../components/themes/stall-kit/StallContext");
const { ThemeFrame } = await import("../components/themes/shared/ThemeFrame");
const { FoilItemPage } = await import("../themes/foil-pop/FoilItemPage");

const saved = { theme_code: "foil-pop", theme_settings: {}, homepage_layout: [], custom_css: null };

test("Foil Pop is locked below Pro", () => {
  for (const plan of ["stall-basic", "stall-plus"]) {
    assert.equal(canUseTheme(plan, "foil-pop", { source: "template", plans: [plan] }), false, plan);
    assert.equal(renderableStallThemeConfig(saved, plan)?.theme_code, "replay-rack", plan);
  }
  assert.equal(canUseTheme("stall-pro", "foil-pop", { source: "template", plans: [] }), true);
  assert.equal(renderableStallThemeConfig(saved, "stall-pro"), saved);
});

test("a live stall shows neutral words and none of the demo details", () => {
  const { sections } = buildDefaultThemeConfig(foilPop);
  const list = Object.entries(sections).map(([id, data]) => ({ ...(data as Record<string, unknown>), id, type: id }));
  const live = applyLiveHonestWords({ themeCode: "foil-pop", sections: list, settings: {}, isPreview: false }).sections;
  const s = Object.fromEntries(live.map((section: any) => [section.id, section]));
  assert.equal(s.profile.heroTitle, "The collection");
  assert.equal(s.profile.heroButtonLabel, "Browse all items");
  assert.equal(s.profile.heroEyebrow, "");
  assert.equal(s.profile.location, "");
  assert.equal(s.pinned_item.detailCaption, "Photo 2");
  assert.equal(s.item_page.detailsHeading, "Item details");
  assert.ok(s.profile.bannerImage, "the demo photo stays");
});

test("every text default is a demo value or a neutral word", () => {
  assert.deepEqual(auditThemeDefaultsCoverage([foilPop]), []);
});

const item = {
  id: "i1", handle: "i1", title: "Mini bag", category: "Bags", pricePounds: 20, wasPounds: null, postagePounds: 3.5,
  postageService: "Standard", stock: 1, oneOfOne: true, acceptOffers: false, digital: false, pinned: false,
  sizes: ["One size"], colours: [], size: "", condition: "Good", facts: [], description: "", photos: ["/a.webp"],
};
const header = { logo: "", items: "Items", allItems: "All items", categories: [], address: "https://x", sampleBadge: false };
const text = {
  eyebrow: "", detailsHeading: "Item details", thumbCaption: "", addLabel: "Add to cart", messageLabel: "Message seller",
  reportItemLabel: "Report item", moreHeading: "", postageHeading: "Postage", offerLabel: "Make an offer",
};
const page = (over: Record<string, unknown> = {}, buyerProtection = true, freeOverMinor: number | null = null) => {
  const value: any = {
    stall: { currency: "GBP", buyerProtection, acceptsOffers: false }, name: "Test stall", location: "", avatar: "",
    homeHref: "/", isPreview: false, isSample: false, storeId: "s1",
    cart: { items: [], open: false, setOpen() {}, add() {}, setQuantity() {}, remove() {} },
    postage: {
      services: [{ id: "a", carrierName: "Royal Mail", serviceName: "Standard", speed: "Standard", tracked: true, priceMinor: 350 }],
      freeOverMinor, selectedId: "", select() {},
    },
    sectionStyle: () => undefined,
  };
  return renderToStaticMarkup(
    React.createElement(ThemeFrame, { themeCode: "foil-pop", store: { id: "s1", name: "Test stall" } } as never,
      React.createElement(StallProvider, { value },
        React.createElement(FoilItemPage, { item: { ...item, ...over } as never, moreItems: [], header, text })))
  );
};

test("a sold item has a disabled Sold button and no Add to cart", () => {
  const html = page({ stock: 0 });
  assert.match(html, /<button[^>]*disabled=""[^>]*>(?:(?!<\/button>).)*Sold/);
  assert.doesNotMatch(html, /Add to cart/);
});

test("Buyer Protection off removes its wording and fee", () => {
  assert.match(page(), /Buyer Protection/);
  assert.doesNotMatch(page({}, false), /Buyer Protection/);
});

test("free postage over the seller's amount shows on the item page, and One size is not a choice", () => {
  assert.match(page(), /£3\.50/);
  assert.doesNotMatch(page({}, true, 1500), /£3\.50/);
  assert.doesNotMatch(page(), /One size/);
});

test("the extra banner, photo and background slots start off and stay honest when switched on", () => {
  const { sections } = buildDefaultThemeConfig(foilPop);
  const ids = ["promo_banner", "promo_banner_2", "section_photos", "page_background"];
  for (const id of ids) assert.equal((sections as any)[id].enabled, false, id);
  const list = ids.map((id) => ({ ...(sections as any)[id], id, type: id }));
  const live = applyLiveHonestWords({ themeCode: "foil-pop", sections: list, settings: {}, isPreview: false }).sections as any[];
  const s = Object.fromEntries(live.map((section) => [section.id, section]));
  assert.equal(s.promo_banner.heading, "The collection");
  assert.equal(s.section_photos.secondCaption, "Photo 2");
});
