import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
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
import { LocalServiceFaq } from "@/components/themes/shared/local-service/LocalServiceFaq";
import { LocalServiceHero } from "@/components/themes/shared/local-service/LocalServiceHero";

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

  it("allows hiding the hero and includes editable splitLabel and sendingLabel fields", () => {
    const hero = createLocalServiceHeroSection();
    assert.equal(hero.supportsToggle, true);
    const ba = createLocalServiceBeforeAfterSection();
    assert.ok(ba.fields.some((f) => f.key === "splitLabel"));
    const quote = createLocalServiceQuoteFormSection();
    assert.ok(quote.fields.some((f) => f.key === "sendingLabel"));
  });

  it("renders LocalServiceFaq and LocalServiceHero as empty when enabled is false without hook-order errors", () => {
    const faqHtml = renderToStaticMarkup(
      React.createElement(LocalServiceFaq, {
        data: { enabled: false, items: [{ question: "Q1", answer: "A1" }] },
      })
    );
    assert.equal(faqHtml, "");

    const faqSrc = readFileSync(
      path.join(process.cwd(), "components/themes/shared/local-service/LocalServiceFaq.tsx"),
      "utf8"
    );
    const earlyIdx = faqSrc.indexOf("if (data.enabled === false) return null");
    const hookIdx = faqSrc.search(/\buseState\s*[<(]/);
    assert.ok(hookIdx > -1 && earlyIdx > -1 && hookIdx < earlyIdx, "useState must run before early return");

    const heroHtml = renderToStaticMarkup(
      React.createElement(LocalServiceHero, {
        data: { enabled: false, heading: "Hidden Hero" },
        link: (p: string) => p,
      })
    );
    assert.equal(heroHtml, "");
  });

  it("keeps latest posts column spans in desktop-only CSS instead of inline styles", () => {
    const postsSrc = readFileSync(
      path.join(process.cwd(), "components/themes/shared/local-service/LocalServiceLatestPosts.tsx"),
      "utf8"
    );
    assert.ok(!/gridColumn\s*:/.test(postsSrc), "LocalServiceLatestPosts must not set inline gridColumn");
    const cssSrc = readFileSync(
      path.join(process.cwd(), "components/themes/shared/local-service/local-service.css"),
      "utf8"
    );
    assert.match(cssSrc, /@media\s*\(min-width:\s*961px\)\s*\{[\s\S]*\.pc-ls-post-span-2[\s\S]*\.pc-ls-post-span-3/);
  });

  it("keeps dropdown open state free of :focus-within and returns focus on Escape", () => {
    const lsCss = readFileSync(
      path.join(process.cwd(), "components/themes/shared/local-service/local-service.css"),
      "utf8"
    );
    const painterCss = readFileSync(
      path.join(process.cwd(), "themes/painter/theme.css"),
      "utf8"
    );
    assert.ok(!/\.pc-ls-nav-item:focus-within/.test(lsCss), "local-service.css must not force-open dropdown on :focus-within");
    assert.ok(!/\.ao-nav-item:focus-within/.test(painterCss), "painter/theme.css must not force-open dropdown on :focus-within");

    const lsHeader = readFileSync(
      path.join(process.cwd(), "components/themes/shared/local-service/LocalServiceHeader.tsx"),
      "utf8"
    );
    const painterHeader = readFileSync(
      path.join(process.cwd(), "themes/painter/Header.tsx"),
      "utf8"
    );
    assert.match(lsHeader, /triggerRefs\.current\[dropKey\]/);
    assert.match(painterHeader, /triggerRefs\.current\[dropKey\]/);
  });

  it("excludes Fontshare fonts from ThemeFrame Google Fonts loading", () => {
    const tfSrc = readFileSync(
      path.join(process.cwd(), "components/themes/shared/ThemeFrame.tsx"),
      "utf8"
    );
    assert.ok(!/function googleFontsHref/.test(tfSrc), "ThemeFrame should use buildGoogleFontsUrl, not duplicate googleFontsHref");
    const gUrl = buildGoogleFontsUrl("General Sans", "Cabinet Grotesk", "Inter");
    assert.ok(gUrl && !gUrl.includes("General") && !gUrl.includes("Cabinet"));
    const fsUrl = buildFontshareUrl("General Sans", "Cabinet Grotesk");
    assert.ok(fsUrl && fsUrl.includes("general-sans") && fsUrl.includes("cabinet-grotesk"));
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
