import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readReviews, cleanReviewItems, validateReviewFields, REVIEWS_MAX_ITEMS, REVIEW_QUOTE_MAX } from "@/lib/pages/reviewsPart";
import { validateSection, createBlankSection, ALLOWED_SECTION_TYPES } from "@/lib/pages/schemas";
import { partKind, newPart, pagePlainText, validateOwnerParts } from "@/lib/pages/ownerPageContent";
import { PART_DEFS, partDef } from "@/lib/pages/parts";
import { ReviewsSection } from "@/components/themes/sections/page_blocks/ReviewsSection";
import { ReviewStars } from "@/components/themes/sections/page_blocks/ReviewStars";

test("reviews is registered as an allowed section and a part", () => {
  assert.ok(ALLOWED_SECTION_TYPES.includes("reviews"));
  assert.ok(PART_DEFS.some((d) => d.kind === "reviews"));
  assert.equal(partKind(createBlankSection("reviews")), "reviews");
});

test("a new Reviews part is empty: no made-up quotes", () => {
  for (const p of [newPart("reviews"), createBlankSection("reviews"), partDef("reviews").defaults("x")] as any[]) {
    assert.deepEqual(p.review_items, []);
    assert.equal(p.review_heading, "");
    assert.equal(validateSection(p), true);
    assert.equal(readReviews(p).items.length, 0);
  }
});

test("a live store shows nothing for an empty or blank-quote part", () => {
  const empty = renderToStaticMarkup(React.createElement(ReviewsSection, { section: newPart("reviews") as any }));
  assert.equal(empty, "");
  const blank = renderToStaticMarkup(
    React.createElement(ReviewsSection, { section: { ...newPart("reviews"), review_items: [{ quote: "   ", name: "A" }] } as any })
  );
  assert.equal(blank, "");
});

test("real quotes render as text with name, role and stars", () => {
  const html = renderToStaticMarkup(
    React.createElement(ReviewsSection, {
      section: { ...newPart("reviews"), review_heading: "Kind words", review_items: [{ quote: "Lovely <b>stuff</b>", name: "Ada", role: "Customer", stars: 4 }, { quote: "Quick", name: "", role: "", stars: 0 }] } as any,
    })
  );
  assert.match(html, /Kind words/);
  assert.match(html, /Lovely &lt;b&gt;stuff&lt;\/b&gt;/);
  assert.doesNotMatch(html, /<b>/);
  assert.match(html, /Ada/);
  assert.match(html, /4 out of 5 stars/);
  assert.equal((html.match(/out of 5 stars/g) || []).length, 1, "no stars when none chosen");
});

test("stars are read out as one phrase", () => {
  const html = renderToStaticMarkup(React.createElement(ReviewStars, { stars: 3 }));
  assert.match(html, /role="img"/);
  assert.match(html, /aria-label="3 out of 5 stars"/);
});

test("bad stored data is cleaned: caps, star range, types", () => {
  const items = cleanReviewItems([{ quote: "q".repeat(REVIEW_QUOTE_MAX + 10), stars: 9 }, { quote: 5, name: {}, stars: "3" }, null, ...Array(20).fill({ quote: "x" })]);
  assert.equal(items.length, REVIEWS_MAX_ITEMS);
  assert.equal(items[0].quote.length, REVIEW_QUOTE_MAX);
  assert.equal(items[0].stars, 0);
  assert.equal(items[1].quote, "");
  assert.equal(items[1].stars, 3);
  assert.equal(cleanReviewItems("nope").length, 0);
});

test("clean() keeps only known fields and look, and drops free HTML or CSS keys", () => {
  const out = partDef("reviews").clean({
    id: "r1", type: "reviews", review_heading: "H", style: "color:red", html: "<script>", look: { spaceAbove: "m", background: "evil" },
    review_items: [{ quote: "Hi", name: "N", role: "R", stars: 5, css: "x" }],
  }) as any;
  assert.equal(out.style, undefined);
  assert.equal(out.html, undefined);
  assert.deepEqual(out.look, { spaceAbove: "m" });
  assert.deepEqual(out.review_items, [{ quote: "Hi", name: "N", role: "R", stars: 5 }]);
});

test("validation rejects bad reviews and accepts good ones", () => {
  assert.notEqual(validateReviewFields({ review_items: "x" } as any), true);
  assert.notEqual(validateReviewFields({ review_items: [{ quote: 1 }] } as any), true);
  assert.notEqual(validateReviewFields({ review_items: [{ quote: "a", stars: 6 }] } as any), true);
  assert.notEqual(validateReviewFields({ review_items: Array(REVIEWS_MAX_ITEMS + 1).fill({ quote: "a" }) } as any), true);
  assert.equal(validateReviewFields({ review_items: [{ quote: "a", name: "b", stars: 5 }] } as any), true);
  assert.equal(validateOwnerParts([{ ...newPart("reviews"), review_items: [{ quote: "ok" }] }]).ok, true);
});

test("quotes are searchable page text", () => {
  assert.match(pagePlainText([{ ...newPart("reviews"), review_heading: "Kind", review_items: [{ quote: "Great shop" }] } as any]), /Kind Great shop/);
});
