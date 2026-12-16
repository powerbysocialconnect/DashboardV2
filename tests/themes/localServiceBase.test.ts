import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createLocalServiceAreasSection,
  createLocalServiceBeforeAfterSection,
  createLocalServiceCallBannerSection,
  createLocalServiceFaqSection,
  createLocalServiceHeaderSection,
  createLocalServiceHeroSection,
  createLocalServiceLatestPostsSection,
  createLocalServiceProcessSection,
  createLocalServiceQuoteFormSection,
  createLocalServiceReviewsSection,
  createLocalServiceServicesGridSection,
} from "@/lib/themes/localServiceSections";
import { SHOP_WORDS } from "@/lib/themes/websiteContract";
import { followMenuLinks, pageAvailable } from "@/lib/themes/websiteMenu";
import { buildFontshareUrl, buildGoogleFontsUrl, resolveTokens, tokenStyle } from "@/components/themes/shared/tokens";

describe("localServiceSections", () => {
  const builders = [
    createLocalServiceHeaderSection,
    createLocalServiceHeroSection,
    createLocalServiceCallBannerSection,
    createLocalServiceServicesGridSection,
    createLocalServiceBeforeAfterSection,
    createLocalServiceProcessSection,
    createLocalServiceReviewsSection,
    createLocalServiceAreasSection,
    createLocalServiceFaqSection,
    createLocalServiceQuoteFormSection,
    createLocalServiceLatestPostsSection,
  ];

  it("builds all 11 local-service sections with editable fields and no shop wording", () => {
    for (const make of builders) {
      const sec = make();
      assert.ok(sec.id, "section id required");
      assert.ok(sec.fields.length > 0, `${sec.id} should have fields`);
      assert.ok(!SHOP_WORDS.test(sec.label), `${sec.id} label should not contain shop words`);
      if (sec.description) {
        assert.ok(!SHOP_WORDS.test(sec.description), `${sec.id} description should not contain shop words`);
      }
      for (const f of sec.fields) {
        assert.ok(!SHOP_WORDS.test(f.label), `${sec.id}.${f.key} label should not contain shop words`);
      }
    }
  });

  it("applies custom defaults without hardcoding content into the builder", () => {
    const hero = createLocalServiceHeroSection({
      defaults: {
        heading: "Alder & Ochre Decorating",
        callLabel: "Call 01234 567890",
        callPhone: "01234567890",
        quoteLabel: "Request a quote",
      },
    });
    const heading = hero.fields.find((f) => f.key === "heading");
    const callLabel = hero.fields.find((f) => f.key === "callLabel");
    const quoteLabel = hero.fields.find((f) => f.key === "quoteLabel");
    assert.equal(heading?.defaultValue, "Alder & Ochre Decorating");
    assert.equal(callLabel?.defaultValue, "Call 01234 567890");
    assert.equal(quoteLabel?.defaultValue, "Request a quote");
    assert.equal(callLabel?.buttonColour, true);
    assert.equal(quoteLabel?.buttonColour, true);
  });

  it("satisfies latest_posts contract fields for blog-plan gating", () => {
    const latest = createLocalServiceLatestPostsSection();
    assert.equal(latest.id, "latest_posts");
    assert.equal(latest.supportsToggle, true);
    const keys = new Set(latest.fields.map((f) => f.key));
    for (const req of ["title", "order", "limit", "chosen", "buttonLabel"]) {
      assert.ok(keys.has(req), `latest_posts missing ${req}`);
    }
    const chosen = latest.fields.find((f) => f.key === "chosen");
    assert.equal(chosen?.type, "post_multi");
  });
});

describe("websiteMenu dropdown & plan gating", () => {
  it("preserves nested submenu children from Dashboard > Menus", () => {
    const links = followMenuLinks(
      [
        {
          title: "Services",
          href: "/services",
          children: [
            { title: "Interior Painting", href: "/interior-painting" },
            { title: "Exterior Painting", href: "/exterior-painting" },
          ],
        },
        { title: "Contact", href: "/contact" },
      ],
      { services: "Services", contact: "Contact" },
      { services: "Services", contact: "Contact" }
    );
    assert.ok(links);
    assert.equal(links.length, 2);
    assert.equal(links[0].children.length, 2);
    assert.equal(links[0].children[0].label, "Interior Painting");
    assert.equal(links[0].children[1].href, "/exterior-painting");
  });

  it("gates blog menu visibility to blog plans", () => {
    const published = new Set(["home", "services", "contact", "blog"]);
    assert.equal(pageAvailable("blog", { isEntry: false, isPreview: true, published, blog: false }), false);
    assert.equal(pageAvailable("blog", { isEntry: false, isPreview: false, published, blog: true }), true);
  });
});

describe("tokens labelFont support", () => {
  it("resolves labelFont to --pc-font-label and loads Google/Fontshare fonts", () => {
    const tokens = resolveTokens({
      headingFont: "Barlow Condensed",
      bodyFont: "General Sans",
      labelFont: "JetBrains Mono",
    });
    assert.equal(tokens.labelFont, "JetBrains Mono");
    const style = tokenStyle(tokens) as Record<string, string>;
    assert.equal(style["--pc-font-label"], '"JetBrains Mono"');
    const gUrl = buildGoogleFontsUrl(tokens.headingFont, tokens.bodyFont, tokens.labelFont);
    assert.ok(gUrl?.includes("Barlow+Condensed"));
    assert.ok(gUrl?.includes("JetBrains+Mono"));
    assert.ok(!gUrl?.includes("General+Sans"));
    const fsUrl = buildFontshareUrl(tokens.headingFont, tokens.bodyFont, tokens.labelFont);
    assert.ok(fsUrl?.includes("general-sans"));
  });
});
