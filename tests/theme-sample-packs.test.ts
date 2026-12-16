import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  getSamplePack,
  SAMPLE_PACKS,
  toThemeShowcase,
  toWebsiteSectionDefaults,
  type SamplePackThemeKey,
} from "@/lib/themes/sample-packs";

const KEYS: SamplePackThemeKey[] = ["painter", "plumber", "gym-wear", "home-diy"];
const WEBSITE_ROUTES = new Set(["/", "/services", "/projects", "/about", "/blog", "/contact"]);
const SHOP_ROUTES = new Set(["/collections", "/collections/all", "/size-guide", "/blog", "/contact"]);

describe("new themes sample content packs", () => {
  it("provides all four demo packs with required sections, 3 blog posts, and submenu navigation", () => {
    for (const key of KEYS) {
      const pack = getSamplePack(key);
      assert.equal(pack.isDemo, true);
      assert.ok(pack.demoNotice.toLowerCase().includes("demo"));
      assert.equal(pack.currency, "GBP");
      assert.equal(pack.currencySymbol, "£");
      assert.equal(pack.blogPosts.length, 3);
      assert.ok(pack.reviews.length >= 2);
      assert.ok(pack.faq.length >= 3);
      assert.ok(pack.menu.some((item) => Array.isArray(item.children) && item.children.length >= 2));
      assert.ok(pack.contact.email.includes(".example"));
      assert.ok(pack.contact.phone.length > 0);
      assert.ok(pack.fonts && "heading" in pack.fonts && "body" in pack.fonts && "mono" in pack.fonts);

      assert.ok(pack.about.heading.length > 0 && pack.about.paragraphs.length >= 2);
      assert.ok(pack.blogPage.heading.length > 0 && pack.blogPage.readMoreLabel.length > 0);
      assert.ok(pack.contact.heading.length > 0 && pack.contact.formButton.length > 0);

      // Every post, FAQ, and review must be flagged isDemo: true
      assert.ok(pack.blogPosts.every((post) => post.isDemo === true));
      assert.ok(pack.faq.every((item) => item.isDemo === true));
      assert.ok(pack.reviews.every((rev) => rev.isDemo === true && rev.claim === true));

      // No real-brand "Gas Safe" wording anywhere
      const rawSerialized = JSON.stringify(pack).toLowerCase();
      assert.equal(rawSerialized.includes("gas safe"), false);

      const allMenuHrefs = pack.menu.flatMap((item) => [
        item.href,
        ...(item.children ?? []).map((c) => c.href),
      ]);

      if (pack.kind === "website") {
        assert.ok(pack.servicesPage.heading.length > 0);
        assert.ok(pack.projectsPage.heading.length > 0);
        assert.ok(pack.services.length >= 3);
        const serviceIds = new Set(pack.services.map((s) => s.id));
        assert.ok(
          pack.services.every(
            (s) =>
              s.isDemo === true &&
              s.slug.length > 0 &&
              s.priceFrom > 0 &&
              s.priceLabel.includes("£") &&
              s.detail.overview.length > 0 &&
              s.detail.whatsIncluded.length >= 2,
          ),
        );
        assert.ok(pack.beforeAfter.length >= 2);
        assert.ok(
          pack.beforeAfter.every(
            (p) => p.isDemo === true && p.slug.length > 0 && p.beforeNote.length > 0 && p.afterNote.length > 0,
          ),
        );

        for (const href of allMenuHrefs) {
          if (href.startsWith("/services#")) {
            assert.ok(serviceIds.has(href.slice("/services#".length)), `Unknown service href: ${href}`);
          } else {
            assert.ok(WEBSITE_ROUTES.has(href), `Unknown website menu href: ${href}`);
          }
        }

        if (pack.theme === "plumber") {
          assert.ok(pack.trustStrip);
          assert.equal(pack.trustStrip.badgePlaceholder.isDemo, true);
          assert.equal(pack.trustStrip.badgePlaceholder.claim, true);
          assert.equal(pack.trustStrip.badgePlaceholder.text, "Registered engineer · Reg. no. 000000");
          assert.equal(pack.trustStrip.responseTime.isDemo, true);
          assert.equal(pack.trustStrip.responseTime.claim, true);
          assert.equal(pack.trustStrip.reviewCount.isDemo, true);
          assert.equal(pack.trustStrip.reviewCount.claim, true);
        }

        assert.equal(/\bstores?\b/.test(rawSerialized), false);
        assert.equal(/\bshoppers?\b/.test(rawSerialized), false);

        const mapped = toWebsiteSectionDefaults(pack);
        assert.equal(mapped.header.brandName, pack.brandName);
        assert.equal(mapped.hero.heading, pack.hero.heading);
        assert.ok(Array.isArray(mapped.servicesGrid.items) && mapped.servicesGrid.items.length === pack.services.length);
        assert.ok(Array.isArray(mapped.beforeAfter.items) && mapped.beforeAfter.items.length === pack.beforeAfter.length);
        assert.ok(Array.isArray(mapped.process.items) && mapped.process.items.length === pack.process.length);
        assert.ok(Array.isArray(mapped.reviews.items) && mapped.reviews.items.length === pack.reviews.length);
        assert.ok(Array.isArray(mapped.serviceAreas.areas) && mapped.serviceAreas.areas.length === pack.serviceAreas.length);
        assert.ok(Array.isArray(mapped.faq.items) && mapped.faq.items.length === pack.faq.length);
        assert.equal(mapped.quoteForm.formTitle, pack.contact.formHeading);
        assert.equal(mapped.latestPosts.title, pack.blogPage.heading);
        const servicesMenu = mapped.headerMenu.find((m) => m.href === "/services");
        assert.ok(servicesMenu && Array.isArray(servicesMenu.children) && servicesMenu.children.length >= 2);
      } else {
        const collectionSlugs = new Set(pack.collections.map((c) => c.slug));
        for (const href of allMenuHrefs) {
          if (href.startsWith("/collections/") && href !== "/collections/all") {
            assert.ok(
              collectionSlugs.has(href.slice("/collections/".length)),
              `Unknown collection menu href in ${key}: ${href}`,
            );
          } else {
            assert.ok(SHOP_ROUTES.has(href), `Unknown shop menu href in ${key}: ${href}`);
          }
        }

        assert.ok(pack.collectionPage.filters.length >= 2);
        assert.ok(pack.collectionPage.sortOptions.length >= 2);
        assert.ok(pack.cart.emptyTitle.length > 0 && pack.cart.emptyBody.length > 0);
        assert.ok(pack.search.placeholder.length > 0 && pack.search.popularTerms.length >= 2);
        assert.ok(pack.products.length >= 4);
        assert.ok(pack.products.every((p) => p.isDemo === true && p.price > 0));
        if (pack.theme === "gym-wear") {
          const badges = pack.products.map((p) => p.badge).filter(Boolean);
          assert.ok(badges.includes("New"));
          assert.ok(badges.includes("Sale"));
        }
        if (pack.theme === "home-diy") {
          assert.ok(pack.shopTheProject);
          assert.ok(pack.shopTheProject.hotspots.length >= 3);
          const slugs = new Set(pack.products.map((p) => p.slug));
          assert.ok(pack.shopTheProject.hotspots.every((h) => slugs.has(h.productSlug)));
        }
        const showcase = toThemeShowcase(pack, `/themes/${key}`);
        assert.equal(showcase.storeName, pack.brandName);
        assert.equal(showcase.products.length, pack.products.length);
        assert.ok(showcase.sections?.header && showcase.sections?.hero && showcase.sections?.cart_drawer);
      }
    }
  });

  it("uses the expected fictional brand names", () => {
    assert.equal(SAMPLE_PACKS.painter.brandName, "Alder & Ochre Decorating");
    assert.equal(SAMPLE_PACKS.plumber.brandName, "Bracken Pipe & Heat");
    assert.equal(SAMPLE_PACKS["gym-wear"].brandName, "Repvale Athletics");
    assert.equal(SAMPLE_PACKS["home-diy"].brandName, "Peg & Gable Supply");
  });
});
