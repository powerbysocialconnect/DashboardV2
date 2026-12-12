import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  applyNewsletterLock,
  applyStorefrontAccessNewsletterLock,
  isNewsletterAllowed,
  resolveNewsletterAllowed,
  storeOwnsNewsletterAddon,
  stripNewsletterLink,
  withoutNewsletterSections,
} from "../lib/themes/newsletterPlanLock";
import { NEWSLETTER_CLOSED_TEXT, resolveNewsletterFormConfig } from "../lib/themes/newsletterTarget";

const LINK = "https://forms.example.test/signup/abc123";

test("newsletter lock: pro and custom plans are included, store and site", () => {
  for (const planName of ["pro-store", "custom-store", "pro-site", "custom-site", "Pro Store", "Custom Site"]) {
    assert.equal(isNewsletterAllowed({ planName, hasAddon: false }), true, planName);
  }
});

test("newsletter lock: other plans are locked without the add-on", () => {
  for (const planName of [
    "launch-store",
    "starter-store",
    "growth-store",
    "premium-store",
    "maintain-store",
    "starter-site",
    "basic-site",
    "growth-site",
    "maintain-site",
  ]) {
    assert.equal(isNewsletterAllowed({ planName, hasAddon: false }), false, planName);
  }
});

test("newsletter lock: no plan is locked, unless the add-on is owned", () => {
  assert.equal(isNewsletterAllowed({ planName: null, hasAddon: false }), false);
  assert.equal(isNewsletterAllowed({ planName: "", hasAddon: false }), false);
  assert.equal(isNewsletterAllowed({ planName: undefined, hasAddon: true }), true);
});

test("newsletter lock: premium with the add-on is allowed, without it locked", () => {
  assert.equal(isNewsletterAllowed({ planName: "premium-store", hasAddon: true }), true);
  assert.equal(isNewsletterAllowed({ planName: "premium-store", hasAddon: false }), false);
});

test("newsletter lock: unknown plan is locked even with the add-on", () => {
  assert.equal(isNewsletterAllowed({ planName: "enterprise-mega", hasAddon: true }), false);
  assert.equal(isNewsletterAllowed({ planName: "pro-store-lookalike", hasAddon: false }), false);
});

test("newsletter lock: the add-on check is injectable and a failed check locks the store", async () => {
  const store = { id: "store-1", current_plan_name: "premium-store" };
  assert.equal(await resolveNewsletterAllowed(store, () => true), true);
  assert.equal(await resolveNewsletterAllowed(store, () => false), false);
  assert.equal(
    await resolveNewsletterAllowed(store, () => {
      throw new Error("lookup down");
    }),
    false
  );
  assert.equal(await resolveNewsletterAllowed({ id: "store-2", current_plan_name: "pro-store" }, () => false), true);
});

test("newsletter lock: the built-in add-on check says no store owns the add-on yet", async () => {
  assert.equal(await storeOwnsNewsletterAddon("any-store"), false);
});

test("newsletter lock: a downgrade flips an included store to locked", async () => {
  const id = "store-downgrade";
  const before = await resolveNewsletterAllowed({ id, current_plan_name: "pro-store" }, () => false);
  const after = await resolveNewsletterAllowed({ id, current_plan_name: "growth-store" }, () => false);
  assert.equal(before, true);
  assert.equal(after, false);
});

test("newsletter lock: locked output has no newsletter section and no form link", () => {
  const config = {
    effectiveHomepageLayout: [
      { type: "hero" },
      { type: "newsletter", settings: { newsletterAction: LINK, heading: "Stay in touch" } },
      { type: "footer" },
    ],
    effectiveThemeSettings: { showNewsletter: true, newsletterAction: LINK, primaryColor: "#000" },
    themeConfig: { theme_settings: { sections: { newsletter: { newsletterAction: LINK } } } },
    sectionOverrides: [{ newsletterAction: LINK }],
  };
  const locked = applyNewsletterLock(config, false);
  assert.deepEqual(
    locked.effectiveHomepageLayout.map((s) => s.type),
    ["hero", "footer"],
    "no gap left behind"
  );
  assert.equal(JSON.stringify(locked).includes(LINK), false, "form link must not be in the output");
  assert.equal((locked.effectiveThemeSettings as { showNewsletter: boolean }).showNewsletter, false);
  assert.equal((locked.effectiveThemeSettings as { primaryColor: string }).primaryColor, "#000");
});

test("newsletter lock: saved settings are kept, not wiped", () => {
  const original = {
    effectiveHomepageLayout: [{ type: "newsletter", settings: { newsletterAction: LINK } }],
    effectiveThemeSettings: { showNewsletter: true, newsletterAction: LINK },
  };
  const snapshot = JSON.stringify(original);
  applyNewsletterLock(original, false);
  assert.equal(JSON.stringify(original), snapshot, "the input object must not change");
  const allowed = applyNewsletterLock(original, true);
  assert.equal(allowed, original, "an allowed store gets the same config back");
  assert.equal(JSON.stringify(allowed.effectiveThemeSettings).includes(LINK), true);
});

test("newsletter lock: allowed store keeps the newsletter section and link", () => {
  const config = {
    effectiveHomepageLayout: [{ type: "newsletter", settings: { newsletterAction: LINK } }],
    effectiveThemeSettings: { showNewsletter: true, newsletterAction: LINK },
  };
  const out = applyNewsletterLock(config, true);
  assert.equal(out.effectiveHomepageLayout.length, 1);
  assert.equal((out.effectiveThemeSettings as { newsletterAction: string }).newsletterAction, LINK);
});

test("newsletter lock: beauty klub footer settings are hidden for a locked store", () => {
  // The footer shows the form only when showNewsletter is true, and a live store needs the link.
  const footer = { showNewsletter: true, newsletterAction: LINK, newsletterFieldName: "email" };
  const locked = stripNewsletterLink(footer);
  assert.equal(locked.showNewsletter, false);
  assert.equal("newsletterAction" in locked, false);
  assert.equal(footer.newsletterAction, LINK, "original saved value is untouched");
});

test("newsletter lock: stripping works on nested arrays and keeps other fields", () => {
  const value = { list: [{ newsletterAction: LINK, label: "a" }, { label: "b" }] };
  const out = stripNewsletterLink(value);
  assert.deepEqual(out, { list: [{ label: "a", showNewsletter: false }, { label: "b" }] });
});

test("newsletter lock: section filter removes only newsletter sections", () => {
  const out = withoutNewsletterSections([{ type: "hero" }, { type: "newsletter" }, { type: "grid" }]);
  assert.deepEqual(out.map((s) => s.type), ["hero", "grid"]);
  assert.deepEqual(withoutNewsletterSections(null), []);
});

test("newsletter lock + honest words: locked hidden, allowed with link posts, allowed without link shows honest note (including Beauty Klub footer)", () => {
  const baseConfig = {
    effectiveHomepageLayout: [{ type: "newsletter", settings: { newsletterAction: LINK } }],
    effectiveThemeSettings: { showNewsletter: true, newsletterAction: LINK },
  };
  // 1. Locked store: section removed and link stripped; Beauty Klub footer showNewsletter becomes false.
  const locked = applyNewsletterLock(baseConfig, false);
  assert.equal(locked.effectiveHomepageLayout.length, 0);
  assert.equal((locked.effectiveThemeSettings as { showNewsletter: boolean }).showNewsletter, false);
  assert.equal(JSON.stringify(locked).includes(LINK), false);

  // 2. Allowed store with valid https link: section kept and form posts to link.
  const allowedWithLink = applyNewsletterLock(baseConfig, true);
  assert.equal(allowedWithLink.effectiveHomepageLayout.length, 1);
  assert.deepEqual(
    resolveNewsletterFormConfig(allowedWithLink.effectiveHomepageLayout[0].settings as Record<string, unknown>, false),
    { visible: true, closed: false, action: LINK, fieldName: "email" }
  );

  // 3. Allowed store without link: section kept, Beauty Klub showNewsletter kept, form visible with closed=true ("Sign-ups open soon.").
  const noLinkConfig = {
    effectiveHomepageLayout: [{ type: "newsletter", settings: {} }],
    effectiveThemeSettings: { showNewsletter: true },
  };
  const allowedNoLink = applyNewsletterLock(noLinkConfig, true);
  assert.equal(allowedNoLink.effectiveHomepageLayout.length, 1);
  assert.equal((allowedNoLink.effectiveThemeSettings as { showNewsletter: boolean }).showNewsletter, true);
  assert.deepEqual(resolveNewsletterFormConfig({}, false), {
    visible: true,
    closed: true,
    action: undefined,
    fieldName: "email",
  });
  assert.equal(NEWSLETTER_CLOSED_TEXT, "Sign-ups open soon.");
});

test("newsletter lock: beauty klub footer in effectiveHomepageLayout is locked with or without newsletterAction", () => {
  const bkConfig = {
    effectiveHomepageLayout: [
      { type: "header", settings: {} },
      { type: "footer", settings: { showNewsletter: true, newsletterAction: LINK } },
    ],
    effectiveThemeSettings: {},
  };
  const lockedWithLink = applyNewsletterLock(bkConfig, false);
  const footerWithLink = lockedWithLink.effectiveHomepageLayout[1].settings as Record<string, unknown>;
  assert.equal(footerWithLink.showNewsletter, false);
  assert.equal("newsletterAction" in footerWithLink, false);
  assert.equal(JSON.stringify(lockedWithLink).includes(LINK), false);

  const bkNoLink = {
    effectiveHomepageLayout: [{ type: "footer", settings: { showNewsletter: true } }],
    effectiveThemeSettings: {},
  };
  const lockedNoLink = applyNewsletterLock(bkNoLink, false);
  const footerNoLink = lockedNoLink.effectiveHomepageLayout[0].settings as Record<string, unknown>;
  assert.equal(footerNoLink.showNewsletter, false);
});

test("newsletter lock: getStorefrontShell uses access.store (paid store stays unlocked even when config.store lacks current_plan_name)", async () => {
  const resolver = readFileSync(path.join(process.cwd(), "lib/storefront/resolveStoreConfig.ts"), "utf8").replace(/\r\n/g, "\n");
  const shellResolverFn = resolver.slice(
    resolver.indexOf("export async function resolveStorefrontShell"),
    resolver.indexOf("export async function resolveStorefront(")
  );
  assert.doesNotMatch(shellResolverFn, /resolveNewsletterAllowed|applyNewsletterLock/);

  const storefrontReq = readFileSync(path.join(process.cwd(), "lib/storefront/storefrontRequest.ts"), "utf8").replace(/\r\n/g, "\n");
  const getShellFn = storefrontReq.slice(
    storefrontReq.indexOf("export const getStorefrontShell"),
    storefrontReq.indexOf("export const storefrontNoIndex")
  );
  assert.match(getShellFn, /applyStorefrontAccessNewsletterLock\(\s*access\.store/);

  const successPage = readFileSync(path.join(process.cwd(), "app/store/[subdomain]/success/page.tsx"), "utf8").replace(/\r\n/g, "\n");
  assert.match(successPage, /getStorefrontShell\(/);

  const makeShellResult = () => ({
    config: {
      store: { id: "store-1", subdomain: "shop-1" }, // PUBLIC_STORE_SELECT omits current_plan_name
      effectiveHomepageLayout: [
        { type: "footer", settings: { showNewsletter: true, newsletterAction: LINK } },
      ],
      effectiveThemeSettings: {
        sections: { footer: { showNewsletter: true, newsletterAction: LINK } },
      },
      themeConfig: {
        theme_code: "beauty-klub",
        theme_settings: {
          sections: { footer: { showNewsletter: true, newsletterAction: LINK } },
        },
      },
      sectionOverrides: {
        footer: { showNewsletter: true, newsletterAction: LINK },
      },
    },
    headerPages: [],
    footerPages: [],
  });

  // 1. Paid store (pro-store): stays unlocked even though config.store has no current_plan_name
  const proShell = await applyStorefrontAccessNewsletterLock(
    { id: "store-1", current_plan_name: "pro-store" },
    makeShellResult()
  );
  assert.ok(proShell);
  assert.equal(JSON.stringify(proShell.config).includes(LINK), true);

  // 2. Locked store (premium-store): form link never reaches page data
  const lockedShell = await applyStorefrontAccessNewsletterLock(
    { id: "store-1", current_plan_name: "premium-store" },
    makeShellResult()
  );
  assert.ok(lockedShell);
  assert.equal(JSON.stringify(lockedShell.config).includes(LINK), false);
  assert.equal(JSON.stringify(lockedShell.config).includes("newsletterAction"), false);
});
