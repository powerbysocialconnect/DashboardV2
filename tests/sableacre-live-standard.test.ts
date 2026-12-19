import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { mergeThemeConfigWithDefaults } from "@/lib/themes/resolveThemeConfig";
import { sableacreTheme } from "@/themes/sableacre/definition";
import { showcase as sableacreShowcase } from "@/themes/sableacre/showcase";
import { appendUnlinkedFooterPages, resolveSableAcreRenderSection, resolveLiveFooterHref } from "@/themes/sableacre/liveStandard";

test("sableacre: fresh store defaults contain no fake delivery, return, or social claims", () => {
  const { sections } = mergeThemeConfigWithDefaults(sableacreTheme, null);

  assert.equal((sections.announcement_bar as any).enabled, false);
  assert.doesNotMatch(String((sections.announcement_bar as any).text), /free delivery|easy returns/i);
  assert.equal((sections.service_features as any).enabled, false);
  // Demo look, honest words: the gallery shows the demo photos, with no invented handle.
  assert.equal((sections.social_gallery as any).enabled, true);
  assert.equal((sections.social_gallery as any).instagramHandle, "");
  assert.equal((sections.testimonials as any).enabled, false);

  for (let i = 1; i <= 6; i++) {
    assert.match((sections.social_gallery as any)[`image${i}`], /^\/themes\/sableacre\//);
  }

  assert.equal(sableacreTheme.productPage?.trustRowEnabled, false);
  assert.deepEqual(sableacreTheme.productPage?.trustRowItems, []);
  assert.equal(sableacreTheme.cartDrawer?.freeDeliveryEnabled, true);
  assert.equal(sableacreTheme.cartDrawer?.freeDeliveryThreshold, 0);
  assert.equal((sections.footer as any).brandDescription, "");
  assert.doesNotMatch(String((sections.promotional_banner as any).heading), /Dune/i);
  assert.doesNotMatch(JSON.stringify(sections.service_features), /SMALL-BATCH|CAREFULLY SOURCED/i);

  const footerSrc = fs.readFileSync(path.join(process.cwd(), "themes/sableacre/Footer.tsx"), "utf8");
  assert.match(footerSrc, /footerSection\.brandDescription\s*\|\|\s*store\?\.footer_description/);

  // Demo showcase keeps preview-only sections intact.
  assert.equal((sableacreShowcase.sections?.announcement_bar as any)?.enabled, true);
  assert.equal((sableacreShowcase.sections?.service_features as any)?.enabled, true);
  assert.equal((sableacreShowcase.sections?.social_gallery as any)?.enabled, true);
});

test("sableacre: live store hides fake newsletter, empty social/testimonials, and un-imaged circles", () => {
  const { sections } = mergeThemeConfigWithDefaults(sableacreTheme, null);

  // Newsletter renders on live stores when enabled by owner (no hidden actionUrl gate).
  assert.ok(
    resolveSableAcreRenderSection({ type: "newsletter", ...(sections.newsletter as object), enabled: true }, {
      isPreview: false,
      isSiteMode: false,
      categories: [],
    })
  );
  assert.equal(
    resolveSableAcreRenderSection({ type: "newsletter", ...(sections.newsletter as object), enabled: false }, {
      isPreview: false,
      isSiteMode: false,
      categories: [],
    }),
    null
  );

  // Empty social_gallery and testimonials are hidden on live stores even if toggled on.
  assert.equal(
    resolveSableAcreRenderSection({ type: "social_grid", enabled: true }, {
      isPreview: false,
      isSiteMode: false,
      categories: [],
    }),
    null
  );
  assert.equal(
    resolveSableAcreRenderSection({ type: "testimonials", enabled: true, items: [] }, {
      isPreview: false,
      isSiteMode: false,
      categories: [],
    }),
    null
  );

  // Category grid switches from circles to pills on live stores when categories have no images.
  const noImgGrid = resolveSableAcreRenderSection(
    { type: "category_grid", enabled: true, variant: "circles" },
    { isPreview: false, isSiteMode: false, categories: [{ id: "1", name: "Skincare", slug: "skincare", image_url: null }] }
  );
  assert.equal(noImgGrid?.variant, "pills");

  const withImgGrid = resolveSableAcreRenderSection(
    { type: "category_grid", enabled: true, variant: "circles" },
    { isPreview: false, isSiteMode: false, categories: [{ id: "1", name: "Skincare", slug: "skincare", image_url: "https://example.com/a.jpg" }] }
  );
  assert.equal(withImgGrid?.variant, "circles");

  // Footer links to missing store pages are dropped on live stores, kept when page exists or in preview.
  assert.equal(resolveLiveFooterHref({ label: "Contact", href: "/contact" }, false, []), null);
  assert.equal(resolveLiveFooterHref({ label: "Contact", href: "/contact" }, true, []), "/contact");
  assert.equal(
    resolveLiveFooterHref({ label: "Contact", href: "/contact" }, false, [{ title: "Contact", slug: "contact" }]),
    "/contact"
  );
  assert.equal(resolveLiveFooterHref({ label: "All products", href: "/collections/all" }, false, []), "/collections/all");
  // In site mode, commerce routes like /collections/all are dropped while store pages remain.
  assert.equal(resolveLiveFooterHref({ label: "All products", href: "/collections/all" }, false, [], true), null);
  assert.equal(
    resolveLiveFooterHref({ label: "Contact", href: "/contact" }, false, [{ title: "Contact", slug: "contact" }], true),
    "/contact"
  );

  // Unlinked owner footerPages appear in an extra column without duplicating pages already linked.
  const mergedCols = appendUnlinkedFooterPages(
    [{ heading: "Shop", links: [{ label: "All products", href: "/collections/all" }] }, { heading: "Help", links: [{ label: "Contact", href: "/contact" }] }],
    [
      { title: "Contact", slug: "contact" },
      { title: "Shipping policy", slug: "shipping-policy" },
    ]
  );
  assert.equal(mergedCols.length, 3);
  assert.deepEqual(mergedCols[2], { heading: "Links", links: [{ label: "Shipping policy", href: "/shipping-policy" }] });
});
