import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { mergeThemeConfigWithDefaults } from "@/lib/themes/resolveThemeConfig";
import { listSocialLinks } from "@/lib/social/links";
import { veluneTheme } from "@/themes/velune/definition";
import { showcase as veluneShowcase } from "@/themes/velune/showcase";
import { appendUnlinkedFooterPages, resolveVeluneRenderSection, resolveLiveFooterHref } from "@/themes/velune/liveStandard";

test("velune: fresh store defaults contain no fake delivery, return, placeholder, or UGC claims", () => {
  const { sections } = mergeThemeConfigWithDefaults(veluneTheme, null);

  assert.equal((sections.announcement_bar as any).enabled, true);
  assert.doesNotMatch(String((sections.announcement_bar as any).text), /free delivery|easy returns/i);
  assert.equal((sections.service_features as any).enabled, true);
  assert.doesNotMatch(JSON.stringify(sections.service_features), /carefully sourced/i);
  assert.doesNotMatch(String((sections.hero as any).subheading), /s-wave/i);
  assert.doesNotMatch(String((sections.brand_statement as any).body), /human hair/i);
  assert.equal((sections.collection_promo as any).enabled, false);
  assert.equal((sections.newsletter as any).enabled, false);
  assert.equal((sections.social_gallery as any).enabled, false);

  assert.equal(veluneTheme.productPage?.trustRowEnabled, false);
  assert.deepEqual(veluneTheme.productPage?.trustRowItems, []);
  assert.equal(veluneTheme.cartDrawer?.freeDeliveryEnabled, true);
  assert.equal(veluneTheme.cartDrawer?.freeDeliveryThreshold, 0);

  // Demo showcase keeps its demo editorial copy while dropping delivery/returns promises.
  assert.equal((veluneShowcase.sections?.announcement_bar as any)?.enabled, true);
  assert.equal((veluneShowcase.sections?.service_features as any)?.enabled, true);
  assert.match(String((veluneShowcase.sections?.hero as any)?.subheading), /s-wave/i);
  assert.match(String((veluneShowcase.sections?.brand_statement as any)?.body), /human hair/i);
});

test("velune: live store respects enabled newsletter, hides empty social/promo tiles, and handles footer socials/description", () => {
  const { sections } = mergeThemeConfigWithDefaults(veluneTheme, null);

  // Newsletter renders on live store when enabled by owner (no hidden actionUrl gate).
  assert.ok(
    resolveVeluneRenderSection({ type: "newsletter", ...(sections.newsletter as object), enabled: true }, {
      isPreview: false,
      isSiteMode: false,
    })
  );
  assert.equal(
    resolveVeluneRenderSection({ type: "newsletter", ...(sections.newsletter as object), enabled: false }, {
      isPreview: false,
      isSiteMode: false,
    }),
    null
  );

  // Social links object Record<string, string> is detected via listSocialLinks.
  assert.equal(listSocialLinks({ instagram: "https://instagram.com/velune" }).length, 1);
  assert.equal(listSocialLinks({}).length, 0);

  // Footer uses listSocialLinks (not Array.isArray) and falls back to store.footer_description with ||.
  const footerSrc = fs.readFileSync(path.join(process.cwd(), "themes/velune/Footer.tsx"), "utf8");
  assert.match(footerSrc, /listSocialLinks\(store\?\.social_links\)/);
  assert.doesNotMatch(footerSrc, /Array\.isArray\(store\?\.social_links\)/);
  assert.match(footerSrc, /footerSection\.brandDescription\s*\|\|\s*store\?\.footer_description/);

  // Footer linkColumns: real routes stay, missing store pages drop on live stores and return when pages exist.
  assert.equal(resolveLiveFooterHref({ label: "All products", href: "/collections/all" }, false, []), "/collections/all");
  assert.equal(resolveLiveFooterHref({ label: "Your bag", href: "/cart" }, false, []), "/cart");
  assert.equal(resolveLiveFooterHref({ label: "Contact", href: "/contact" }, false, []), null);
  assert.equal(
    resolveLiveFooterHref({ label: "Contact", href: "/contact" }, false, [{ title: "Contact", slug: "contact" }]),
    "/contact"
  );
  assert.equal(resolveLiveFooterHref({ label: "Contact", href: "/contact" }, true, []), "/contact");
  // In site mode, commerce routes (/collections, /cart, etc.) are dropped while store pages remain.
  assert.equal(resolveLiveFooterHref({ label: "All products", href: "/collections/all" }, false, [], true), null);
  assert.equal(resolveLiveFooterHref({ label: "Your bag", href: "/cart" }, false, [], true), null);
  assert.equal(
    resolveLiveFooterHref({ label: "Contact", href: "/contact" }, false, [{ title: "Contact", slug: "contact" }], true),
    "/contact"
  );
  assert.match(footerSrc, /!isSiteMode\s*&&\s*SHOP_LINKS\.map/);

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

  assert.equal(
    resolveVeluneRenderSection({ type: "social_grid", enabled: true }, {
      isPreview: false,
      isSiteMode: false,
    }),
    null
  );

  assert.equal(
    resolveVeluneRenderSection({ type: "promo_tiles", enabled: true, tiles: [{ title: "Collection 1" }] }, {
      isPreview: false,
      isSiteMode: false,
    }),
    null
  );
  assert.ok(
    resolveVeluneRenderSection(
      { type: "promo_tiles", enabled: true, tiles: [{ title: "Edit", image: "https://example.com/a.jpg" }] },
      { isPreview: false, isSiteMode: false }
    )
  );
});
