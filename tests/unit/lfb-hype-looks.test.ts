import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  parseHypeProductIds,
  resolveHypeCards,
  resolveLookAction,
} from "../../themes/la-famous-boutique/hypeAndLooks";

const LIVE_CARDS = [
  { id: "p-1", title: "Dress 1", image: "/img/1.jpg", href: "/product/dress-1", sold: false },
  { id: "p-2", title: "Dress 2", image: "/img/2.jpg", href: "/product/dress-2", sold: true },
  { id: "p-3", title: "Dress 3", image: "/img/3.jpg", href: "/product/dress-3", sold: false },
];

describe("La Famous hype_row helpers", () => {
  it("parses legacy comma-separated values, deduplicates, enforces max 4, and ignores sample IDs on live stalls", () => {
    assert.deepEqual(parseHypeProductIds("p-2, p-1, p-2, p-3, p-4, p-5", { isSample: false }), [
      "p-2",
      "p-1",
      "p-3",
      "p-4",
    ]);
    assert.deepEqual(parseHypeProductIds("mila,vera,lola,valentina", { isSample: false }), []);
    assert.deepEqual(parseHypeProductIds("mila,vera,lola,valentina", { isSample: true }), [
      "mila",
      "vera",
      "lola",
      "valentina",
    ]);
  });

  it("shows newest products automatically when nothing is picked, even with 4 or fewer items", () => {
    const res = resolveHypeCards(LIVE_CARDS, [], undefined, { isSample: false });
    assert.equal(res.isAutomatic, true);
    assert.deepEqual(
      res.cards.map((c) => c.id),
      ["p-1", "p-2", "p-3"]
    );
  });

  it("drops removed/hidden picks without gaps or crashes and preserves sold status", () => {
    const res = resolveHypeCards(LIVE_CARDS, ["p-3", "deleted-id", "p-2"], undefined, {
      isSample: false,
    });
    assert.equal(res.isAutomatic, false);
    assert.deepEqual(
      res.cards.map((c) => c.id),
      ["p-3", "p-2"]
    );
    assert.equal(res.cards[1].sold, true);
  });

  it("applies per-section photo override without mutating the original product card", () => {
    const originalImg = LIVE_CARDS[0].image;
    const res = resolveHypeCards(
      LIVE_CARDS,
      ["p-1", "p-2"],
      { "p-1": "https://cdn.example.com/override-1.jpg", "p-2": "" },
      { isSample: false }
    );
    assert.equal(res.cards[0].image, "https://cdn.example.com/override-1.jpg");
    assert.equal(res.cards[1].image, "/img/2.jpg");
    assert.equal(LIVE_CARDS[0].image, originalImg);
  });
});

describe("La Famous irl_looks helpers", () => {
  it("opens quick shop for live products, item page for sold products, and href for categories/All products", () => {
    const liveProd = resolveLookAction("/product/dress-3", "", LIVE_CARDS, { isSample: false });
    assert.equal(liveProd.kind, "quick_shop");
    if (liveProd.kind === "quick_shop") assert.equal(liveProd.card.id, "p-3");

    const soldProd = resolveLookAction("/product/dress-2", "", LIVE_CARDS, { isSample: false });
    assert.deepEqual(soldProd, { kind: "href", href: "/product/dress-2" });

    const cat = resolveLookAction("/shop?cat=cat-dresses", "", LIVE_CARDS, { isSample: false });
    assert.deepEqual(cat, { kind: "href", href: "/shop?cat=cat-dresses" });

    const all = resolveLookAction("/shop", "", LIVE_CARDS, { isSample: false });
    assert.deepEqual(all, { kind: "href", href: "/shop" });
  });

  it("never falls back to the first product when unlinked, removed, or untouched sample ID on a real stall", () => {
    assert.deepEqual(resolveLookAction("", "", LIVE_CARDS, { isSample: false }), { kind: "none" });
    assert.deepEqual(resolveLookAction("/product/removed-dress", "", LIVE_CARDS, { isSample: false }), {
      kind: "none",
    });
    assert.deepEqual(resolveLookAction("", "noir", LIVE_CARDS, { isSample: false }), { kind: "none" });
  });

  it("matches product handles when editor preview cards use query-string hrefs", () => {
    const previewCards = [
      {
        id: "uuid-vera",
        handle: "vera-blazer-dress",
        title: "Vera Blazer Dress",
        image: "/img/vera.jpg",
        href: "/theme-preview/la-famous-boutique?pf=item&item=uuid-vera",
        sold: false,
      },
    ];
    const res = resolveLookAction("/product/vera-blazer-dress", "", previewCards, { isSample: false });
    assert.equal(res.kind, "quick_shop");
    if (res.kind === "quick_shop") assert.equal(res.card.id, "uuid-vera");
  });
});
