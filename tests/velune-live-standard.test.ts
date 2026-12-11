import test from "node:test";
import assert from "node:assert/strict";
import { mergeThemeConfigWithDefaults } from "@/lib/themes/resolveThemeConfig";
import { veluneTheme } from "@/themes/velune/definition";
import { showcase as veluneShowcase } from "@/themes/velune/showcase";
import { resolveVeluneRenderSection } from "@/themes/velune/liveStandard";

test("velune: fresh store defaults contain no fake delivery, return, placeholder, or UGC claims", () => {
  const { sections } = mergeThemeConfigWithDefaults(veluneTheme, null);

  assert.equal((sections.announcement_bar as any).enabled, false);
  assert.doesNotMatch(String((sections.announcement_bar as any).text), /free delivery|easy returns/i);
  assert.equal((sections.service_features as any).enabled, false);
  assert.equal((sections.collection_promo as any).enabled, false);
  assert.equal((sections.newsletter as any).enabled, false);
  assert.equal((sections.social_gallery as any).enabled, false);

  assert.equal(veluneTheme.productPage?.trustRowEnabled, false);
  assert.deepEqual(veluneTheme.productPage?.trustRowItems, []);
  assert.equal(veluneTheme.cartDrawer?.freeDeliveryEnabled, false);

  // Demo showcase keeps preview-only sections intact.
  assert.equal((veluneShowcase.sections?.announcement_bar as any)?.enabled, true);
  assert.equal((veluneShowcase.sections?.service_features as any)?.enabled, true);
});

test("velune: live store hides fake newsletter, empty social gallery, and imageless promo tiles", () => {
  const { sections } = mergeThemeConfigWithDefaults(veluneTheme, null);

  assert.equal(
    resolveVeluneRenderSection({ type: "newsletter", ...(sections.newsletter as object) }, {
      isPreview: false,
      isSiteMode: false,
    }),
    null
  );
  assert.ok(
    resolveVeluneRenderSection({ type: "newsletter", ...(sections.newsletter as object), enabled: true }, {
      isPreview: true,
      isSiteMode: false,
    })
  );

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
