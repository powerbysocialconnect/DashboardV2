import test from "node:test";
import assert from "node:assert/strict";
import {
  applyNewsletterLock,
  applyStorefrontAccessNewsletterLock,
  isNewsletterAllowed,
  resolveNewsletterAllowed,
  stripNewsletterLink,
  withoutNewsletterSections,
} from "../lib/themes/newsletterPlanLock";
import { resolveNewsletterFormConfig } from "../lib/themes/newsletterTarget";

const LINK = "https://forms.example.test/signup/abc123";

test("newsletter is included on every plan (stores, websites, stalls)", async () => {
  for (const planName of [
    "launch-store",
    "starter-store",
    "growth-store",
    "premium-store",
    "maintain-store",
    "pro-store",
    "custom-store",
    "starter-site",
    "basic-site",
    "growth-site",
    "maintain-site",
    "premium-site",
    "pro-site",
    "custom-site",
    "website-blog",
    "website-store-blog",
    "stall-basic",
    "stall-plus",
    "stall-pro",
    null,
  ]) {
    assert.equal(isNewsletterAllowed({ planName, hasAddon: false }), true, String(planName));
    assert.equal(await resolveNewsletterAllowed({ id: "s1", current_plan_name: planName }), true);
  }
});

test("applyNewsletterLock and applyStorefrontAccessNewsletterLock keep newsletter sections and optional action", async () => {
  const config = {
    effectiveHomepageLayout: [
      { id: "hero", type: "hero" },
      { id: "newsletter", type: "newsletter", newsletterAction: LINK, showNewsletter: true },
    ],
    effectiveThemeSettings: { showNewsletter: true, newsletterAction: LINK },
    themeConfig: { sections: { newsletter: { showNewsletter: true, newsletterAction: LINK } } },
    sectionOverrides: { newsletter: { newsletterAction: LINK } },
  };
  assert.deepEqual(applyNewsletterLock(config, false), config);
  assert.deepEqual(stripNewsletterLink(config), config);
  assert.equal(withoutNewsletterSections(config.effectiveHomepageLayout).length, 2);

  const resolved = { config };
  assert.equal(
    await applyStorefrontAccessNewsletterLock({ id: "s1", current_plan_name: "launch-store" }, resolved),
    resolved
  );
});

test("resolveNewsletterFormConfig: live sites are never closed; preview hides external action", () => {
  assert.deepEqual(resolveNewsletterFormConfig({}, false), {
    visible: true,
    closed: false,
    action: undefined,
    fieldName: "email",
  });
  assert.deepEqual(resolveNewsletterFormConfig({ newsletterAction: LINK, newsletterFieldName: "EMAIL" }, false), {
    visible: true,
    closed: false,
    action: LINK,
    fieldName: "EMAIL",
  });
  assert.deepEqual(resolveNewsletterFormConfig({ newsletterAction: LINK }, true), {
    visible: true,
    closed: false,
    action: undefined,
    fieldName: "email",
  });
});
