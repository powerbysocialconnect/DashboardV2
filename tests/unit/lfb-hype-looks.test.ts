import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildStallCategoryHref,
  getNewArrivalIds,
  parseArrivalsCount,
  parseHypeProductIds,
  resolveArrivalsViewAllHref,
  resolveHypeCards,
  resolveLookAction,
  sortNewestFirst,
} from "../../themes/la-famous-boutique/hypeAndLooks";
import {
  mergeThemeConfigWithDefaults,
  resolveSectionConfig,
} from "../../lib/themes/resolveThemeConfig";
import { sanitizeStoredConfig } from "../../lib/themes/validateThemeConfig";
import { shortPartLabel } from "../../lib/themes/partLabel";
import { theme as laFamousBoutiqueTheme } from "../../themes/la-famous-boutique/definition";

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

  it("preserves photoOverrides through sanitizeStoredConfig, mergeThemeConfigWithDefaults, and resolveSectionConfig into resolveHypeCards", () => {
    const savedSections = {
      hype_row: {
        enabled: true,
        productIds: ["p-1", "p-2"],
        photoOverrides: {
          "p-1": "https://cdn.example.com/swapped-vera.jpg",
          "bad-proto": "//evil.example/x.jpg",
          "bad-js": "javascript:alert(1)",
        },
      },
    };
    const sanitized = sanitizeStoredConfig(laFamousBoutiqueTheme, {
      tokens: {},
      sections: savedSections,
    });
    assert.deepEqual(sanitized.sections.hype_row.photoOverrides, {
      "p-1": "https://cdn.example.com/swapped-vera.jpg",
    });

    const merged = mergeThemeConfigWithDefaults(laFamousBoutiqueTheme, sanitized);
    const mergedHype = merged.sections.hype_row;
    assert.deepEqual(mergedHype.photoOverrides, {
      "p-1": "https://cdn.example.com/swapped-vera.jpg",
    });
    const fromMerged = resolveHypeCards(
      LIVE_CARDS,
      mergedHype.productIds,
      mergedHype.photoOverrides,
      { isSample: false }
    );
    assert.equal(fromMerged.cards[0].image, "https://cdn.example.com/swapped-vera.jpg");
    assert.equal(fromMerged.cards[1].image, "/img/2.jpg");

    const single = resolveSectionConfig(laFamousBoutiqueTheme, "hype_row", savedSections);
    assert.ok(single);
    assert.deepEqual(single.photoOverrides, {
      "p-1": "https://cdn.example.com/swapped-vera.jpg",
    });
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

describe("La Famous second product row", () => {
  const find = (id: string) => laFamousBoutiqueTheme.editableSections?.find((s) => s.id === id);

  it("has the same editor fields as Shop the Hype and sits right after The collection edit", () => {
    assert.deepEqual(find("hype_row_2")?.fields, find("hype_row")?.fields);
    const ids = (laFamousBoutiqueTheme.editableSections ?? []).map((s) => s.id);
    assert.equal(ids.indexOf("hype_row_2"), ids.indexOf("collections_edit") + 1);
    assert.notEqual(shortPartLabel(find("hype_row_2")?.label ?? ""), shortPartLabel(find("hype_row")?.label ?? ""));
  });

  it("keeps its own heading, items and photos, and is on for a stall saved before it existed", () => {
    const own = { heading: "Party picks", productIds: ["p-3"], photoOverrides: { "p-3": "https://cdn.example.com/3.jpg" } };
    const save = (sections: Record<string, Record<string, unknown>>) =>
      mergeThemeConfigWithDefaults(
        laFamousBoutiqueTheme,
        sanitizeStoredConfig(laFamousBoutiqueTheme, { tokens: {}, sections })
      ).sections;

    const first = { heading: "Shop the Hype", productIds: ["p-1"] };
    const both = save({ hype_row: first, hype_row_2: own });
    assert.equal(both.hype_row.heading, "Shop the Hype");
    assert.deepEqual(both.hype_row.productIds, ["p-1"]);
    assert.equal(both.hype_row_2.heading, "Party picks");
    assert.deepEqual(both.hype_row_2.productIds, ["p-3"]);
    assert.deepEqual(both.hype_row_2.photoOverrides, own.photoOverrides);

    const older = save({ hype_row: first });
    assert.notEqual(older.hype_row_2.enabled, false);
    assert.deepEqual(older.hype_row_2.productIds, []);
  });
});

describe("La Famous third product row", () => {
  const find = (id: string) => laFamousBoutiqueTheme.editableSections?.find((s) => s.id === id);

  it("has the same editor fields (with default heading More to shop) and sits between hype_row_2 and irl_looks", () => {
    const row1Fields = find("hype_row")?.fields ?? [];
    const row3Fields = find("hype_row_3")?.fields ?? [];
    assert.deepEqual(
      row3Fields.map(({ defaultValue: _d, ...rest }) => rest),
      row1Fields.map(({ defaultValue: _d, ...rest }) => rest)
    );
    assert.equal(row3Fields.find((f) => f.key === "heading")?.defaultValue, "More to shop");
    const ids = (laFamousBoutiqueTheme.editableSections ?? []).map((s) => s.id);
    assert.equal(ids.indexOf("hype_row_3"), ids.indexOf("hype_row_2") + 1);
    assert.equal(ids.indexOf("irl_looks"), ids.indexOf("hype_row_3") + 1);
    assert.notEqual(shortPartLabel(find("hype_row_3")?.label ?? ""), shortPartLabel(find("hype_row_2")?.label ?? ""));
    assert.notEqual(shortPartLabel(find("hype_row_3")?.label ?? ""), shortPartLabel(find("hype_row")?.label ?? ""));
  });

  it("keeps rows 1 and 2 unchanged when row 3 changes, and defaults on for older saved stalls", () => {
    const first = { heading: "Shop the Hype", productIds: ["p-1"] };
    const second = { heading: "Shop On Fleek", productIds: ["p-2"] };
    const third = { heading: "Evening picks", productIds: ["p-3"], photoOverrides: { "p-3": "https://cdn.example.com/3.jpg" } };
    const save = (sections: Record<string, Record<string, unknown>>) =>
      mergeThemeConfigWithDefaults(
        laFamousBoutiqueTheme,
        sanitizeStoredConfig(laFamousBoutiqueTheme, { tokens: {}, sections })
      ).sections;

    const all = save({ hype_row: first, hype_row_2: second, hype_row_3: third });
    assert.equal(all.hype_row.heading, "Shop the Hype");
    assert.deepEqual(all.hype_row.productIds, ["p-1"]);
    assert.equal(all.hype_row_2.heading, "Shop On Fleek");
    assert.deepEqual(all.hype_row_2.productIds, ["p-2"]);
    assert.equal(all.hype_row_3.heading, "Evening picks");
    assert.deepEqual(all.hype_row_3.productIds, ["p-3"]);
    assert.deepEqual(all.hype_row_3.photoOverrides, third.photoOverrides);

    const older = save({ hype_row: first, hype_row_2: second });
    assert.notEqual(older.hype_row_3.enabled, false);
    assert.equal(older.hype_row_3.heading, "More to shop");
    assert.deepEqual(older.hype_row_3.productIds, []);
  });

  it("skips items shown in rows 1 and 2 on auto-fill when enough items exist, and allows repeats when too few", () => {
    const many = Array.from({ length: 12 }, (_, i) => ({
      id: `p-${i + 1}`,
      title: `Dress ${i + 1}`,
      image: `/img/${i + 1}.jpg`,
      href: `/product/dress-${i + 1}`,
      sold: false,
    }));
    const row3Fresh = resolveHypeCards(many, [], undefined, {
      isSample: false,
      max: 4,
      excludeIds: ["p-1", "p-2", "p-3", "p-4", "p-5", "p-6", "p-7", "p-8"],
    });
    assert.equal(row3Fresh.isAutomatic, true);
    assert.deepEqual(
      row3Fresh.cards.map((c) => c.id),
      ["p-9", "p-10", "p-11", "p-12"]
    );

    const few = many.slice(0, 5);
    const row3Wrap = resolveHypeCards(few, [], undefined, {
      isSample: false,
      max: 4,
      excludeIds: ["p-1", "p-2", "p-3"],
    });
    assert.deepEqual(
      row3Wrap.cards.map((c) => c.id),
      ["p-4", "p-5", "p-1", "p-2"]
    );

    const picked = resolveHypeCards(many, ["p-1", "p-2"], undefined, {
      isSample: false,
      max: 4,
      excludeIds: ["p-1", "p-2"],
    });
    assert.equal(picked.isAutomatic, false);
    assert.deepEqual(
      picked.cards.map((c) => c.id),
      ["p-1", "p-2"]
    );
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

describe("La Famous New Arrivals helpers", () => {
  const ITEMS = [
    { id: "old-pinned", createdAt: "2026-12-01T10:00:00Z", pinned: true },
    { id: "tie-b", createdAt: "2026-12-10T10:00:00Z" },
    { id: "tie-a", createdAt: "2026-12-10T10:00:00Z" },
    { id: "newest", createdAt: "2026-12-20T10:00:00Z" },
    { id: "mid", createdAt: "2026-12-15T10:00:00Z" },
    { id: "no-date" },
  ];

  it("sorts newest first with a stable id tie-breaker and never promotes pinned items", () => {
    const sorted = sortNewestFirst(ITEMS);
    assert.deepEqual(
      sorted.map((i) => i.id),
      ["newest", "mid", "tie-a", "tie-b", "old-pinned", "no-date"]
    );
  });

  it("supports counts of 4, 8 and 12 (defaulting invalid values to 4) and tags only items in New Arrivals", () => {
    assert.equal(parseArrivalsCount("4"), 4);
    assert.equal(parseArrivalsCount("8"), 8);
    assert.equal(parseArrivalsCount(12), 12);
    assert.equal(parseArrivalsCount("99"), 4);

    const newIds4 = getNewArrivalIds(ITEMS, "4");
    assert.deepEqual([...newIds4], ["newest", "mid", "tie-a", "tie-b"]);
    assert.equal(newIds4.has("old-pinned"), false);

    const newIds8 = getNewArrivalIds(ITEMS, "8");
    assert.equal(newIds8.size, 6);
    assert.equal(newIds8.has("old-pinned"), true);

    const many = Array.from({ length: 14 }, (_, i) => ({
      id: `item-${String(i).padStart(2, "0")}`,
      createdAt: new Date(Date.UTC(2026, 11, i + 1)).toISOString(),
    }));
    assert.equal(getNewArrivalIds(many, "4").size, 4);
    assert.equal(getNewArrivalIds(many, "8").size, 8);
    assert.equal(getNewArrivalIds(many, "12").size, 12);
    assert.equal(getNewArrivalIds(many, "12").has("item-13"), true);
    assert.equal(getNewArrivalIds(many, "12").has("item-00"), false);
  });

  it("treats blank, #lfb-arrivals, and /#lfb-arrivals View all links as /shop while keeping custom links", () => {
    assert.equal(resolveArrivalsViewAllHref("", "/shop"), "/shop");
    assert.equal(resolveArrivalsViewAllHref("#lfb-arrivals", "/shop"), "/shop");
    assert.equal(resolveArrivalsViewAllHref("/#lfb-arrivals", "/shop"), "/shop");
    assert.equal(resolveArrivalsViewAllHref("/shop?cat=dresses", "/shop"), "/shop?cat=dresses");
    assert.equal(
      resolveArrivalsViewAllHref("/#lfb-arrivals", "/theme-preview/la-famous-boutique?pf=shop"),
      "/theme-preview/la-famous-boutique?pf=shop"
    );
  });

  it("builds /shop?cat= links for category selections on live stalls and previews", () => {
    assert.equal(buildStallCategoryHref("/", false, "cat-dresses"), "/shop?cat=cat-dresses");
    assert.equal(buildStallCategoryHref("/", false, ""), "/shop");
    assert.equal(
      buildStallCategoryHref("/theme-preview/la-famous-boutique", true, "Dresses"),
      "/theme-preview/la-famous-boutique?pf=shop&cat=Dresses"
    );
  });
});
