import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { getPlan, PLANS } from "../lib/billing/plans";
import { checkoutPageActive, planAllowsCheckoutPage, planBrandUpdate } from "../lib/stores/brandSettings";
import { getThemeCodes } from "../lib/themes/registry";

const read = (rel: string) => readFileSync(path.join(process.cwd(), rel), "utf8").replace(/\r\n/g, "\n");

test("only the Pro, Custom and Website + Store + Blog plans include the checkout page", () => {
  const names = Object.keys(PLANS as Record<string, unknown>);
  assert.ok(names.length >= 2);
  for (const name of names) {
    const resolved = getPlan(name).name;
    const expected = resolved === "pro" || resolved === "custom" || resolved === "website-store-blog";
    assert.equal(getPlan(name).features.checkoutPage, expected, `plan ${name}`);
  }
  assert.equal(planAllowsCheckoutPage("not-a-plan"), false);
  assert.equal(planAllowsCheckoutPage(null), false);
});

test("saving the setting is enforced on the server by plan", () => {
  const starter = planBrandUpdate({ current_plan_name: "starter", branding: { x: 1 } }, { useCheckoutPage: true });
  assert.equal(starter.ok, false);
  if (!starter.ok) assert.equal(starter.status, 403);

  for (const plan of ["pro", "custom"]) {
    const on = planBrandUpdate({ current_plan_name: plan, branding: { x: 1 } }, { useCheckoutPage: true });
    assert.equal(on.ok, true);
    if (on.ok) assert.deepEqual(on.update.branding, { x: 1, useCheckoutPage: true });
    const off = planBrandUpdate({ current_plan_name: plan, branding: { x: 1, useCheckoutPage: true } }, { useCheckoutPage: false });
    assert.equal(off.ok, true);
    if (off.ok) assert.deepEqual(off.update.branding, { x: 1 });
  }

  // Turning it off is always allowed, even after a downgrade.
  const down = planBrandUpdate({ current_plan_name: "starter", branding: { useCheckoutPage: true } }, { useCheckoutPage: false });
  assert.equal(down.ok, true);
  assert.equal(planBrandUpdate({ current_plan_name: "pro", branding: null }, { useCheckoutPage: "yes" }).ok, false);
});

test("the checkout page is used only when the plan allows it and the setting is on (downgrade falls back)", () => {
  assert.equal(checkoutPageActive("pro", { useCheckoutPage: true }), true);
  assert.equal(checkoutPageActive("custom", { useCheckoutPage: true }), true);
  assert.equal(checkoutPageActive("pro", {}), false);
  assert.equal(checkoutPageActive("custom", null), false);
  assert.equal(checkoutPageActive("starter", { useCheckoutPage: true }), false);
  assert.equal(checkoutPageActive("growth", { useCheckoutPage: true }), false);
});

test("server and storefront wiring follow the plan and setting", () => {
  const page = read("app/store/[subdomain]/checkout/page.tsx");
  assert.match(page, /checkoutPageActive !== true/);
  assert.match(page, /redirect\(`\$\{await storePathPrefix\(subdomain\)\}\/cart`\)/);
  assert.match(read("lib/stores/getStoreConfig.ts"), /checkoutPageActive\(/);
  const brand = read("app/api/dashboard/stores/[id]/brand/route.ts");
  assert.match(brand, /checkoutPageAvailable/);
  assert.match(brand, /plan\.status \?\? 400/);
  const hook = read("lib/commerce/useDrawerCheckout.ts");
  assert.match(hook, /checkoutPageMode/);
  assert.match(hook, /\/checkout/);
  assert.match(read("app/store/[subdomain]/product/[id]/ProductActions.tsx"), /checkoutPageActive/);
  const card = read("components/dashboard/settings/UseCheckoutPageCard.tsx");
  assert.match(card, /Use a checkout page before Stripe/);
  assert.match(card, /checkout-page-hint/);
});

test("every registered theme uses the shared checkout code for its drawer", () => {
  const codes = getThemeCodes();
  assert.ok(codes.length >= 9);
  const payment = /fetch\([^)]*\/checkout|api\/stripe|checkout\/sessions/;
  for (const code of codes) {
    const dir = path.join(process.cwd(), "themes", code);
    assert.ok(existsSync(dir), `theme folder ${code}`);
    const files = readdirSync(dir, { recursive: true }) as string[];
    for (const f of files.filter((n) => /\.(tsx?|jsx?)$/.test(String(n)))) {
      const src = readFileSync(path.join(dir, String(f)), "utf8");
      assert.doesNotMatch(src, payment, `${code}/${f} must not build its own payment call`);
      // A theme that ships its own drawer must use the shared hook.
      if (/CartDrawer/.test(String(f))) {
        assert.match(src, /useDrawerCheckout/, `${code}/${f} must use useDrawerCheckout`);
      }
    }
  }
  assert.match(read("components/themes/shared/CartDrawer.tsx"), /useDrawerCheckout/);
  assert.match(read("themes/beauty-klub/CartDrawer.tsx"), /useDrawerCheckout/);
});
