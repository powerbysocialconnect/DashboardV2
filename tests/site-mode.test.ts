import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { register } from "node:module";
import { pathToFileURL } from "node:url";

const repoRoot = path.resolve(import.meta.dirname, "..");

const loaderSource = `
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const repoRoot = ${JSON.stringify(repoRoot)};

function resolveTsFile(basePath) {
  for (const ext of ["", ".ts", ".tsx", ".mts", ".js", ".mjs"]) {
    const candidate = basePath + ext;
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return pathToFileURL(candidate).href;
    }
  }
  return null;
}

export async function resolve(specifier, context, nextResolve) {
  if (specifier === "server-only") return { url: "data:text/javascript,export {}", shortCircuit: true };
  if (specifier.startsWith("next/") && !specifier.endsWith(".js")) {
    return nextResolve(specifier + ".js", context);
  }
  if (specifier.startsWith("@/")) {
    const resolved = resolveTsFile(path.join(repoRoot, specifier.slice(2)));
    if (resolved) return { url: resolved, shortCircuit: true };
  }
  if (specifier.startsWith("./") || specifier.startsWith("../")) {
    const parentPath = context.parentURL ? new URL(context.parentURL).pathname : repoRoot;
    const dir = path.dirname(decodeURIComponent(parentPath).replace(/^\\/([A-Za-z]:)/, "$1"));
    const resolved = resolveTsFile(path.resolve(dir, specifier));
    if (resolved) return { url: resolved, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}
`;

register(`data:text/javascript,${encodeURIComponent(loaderSource)}`, pathToFileURL(import.meta.filename));

const { isSiteModeStore, isSiteModeSkippedSection, isSitePlanName } = await import("../lib/themes/siteMode");
const { getPlan } = await import("../lib/billing/plans");

test("getPlan resolves site plans with maxProducts === 0", () => {
  for (const slug of [
    "starter-site",
    "basic-site",
    "maintain-site",
    "maintenance-site",
    "pro-site",
    "custom-site",
  ]) {
    assert.equal(getPlan(slug).maxProducts, 0, `${slug} should have maxProducts === 0`);
    assert.equal(isSitePlanName(slug), true, `${slug} should be a site plan`);
  }

  for (const slug of ["launch-store", "starter-store", "premium-store", "pro-store"]) {
    assert.notEqual(getPlan(slug).maxProducts, 0, `${slug} should not have maxProducts === 0`);
    assert.equal(isSitePlanName(slug), false, `${slug} should not be a site plan`);
  }
});

test("isSiteModeStore detects branding.kind === 'site', maxProducts === 0, and site plan names", () => {
  assert.equal(isSiteModeStore({ branding: { kind: "site" } }), true);
  assert.equal(isSiteModeStore({ current_plan_name: "starter-site" }), true);
  assert.equal(isSiteModeStore({ current_plan_name: "basic-site" }), true);
  assert.equal(isSiteModeStore({ branding: {} }, { maxProducts: 0 }), true);

  assert.equal(isSiteModeStore({ branding: { kind: "store" }, current_plan_name: "starter-store" }), false);
  assert.equal(isSiteModeStore(null), false);
  assert.equal(isSiteModeStore({}), false);
});

test("isSiteModeSkippedSection skips product and category sections only", () => {
  assert.equal(isSiteModeSkippedSection("featured_products"), true);
  assert.equal(isSiteModeSkippedSection("category_grid"), true);

  assert.equal(isSiteModeSkippedSection("hero"), false);
  assert.equal(isSiteModeSkippedSection("newsletter"), false);
  assert.equal(isSiteModeSkippedSection("contact_form"), false);
  assert.equal(isSiteModeSkippedSection("text"), false);
});

test("site-mode guards are wired across core theme, storefront routes, headless checkout, and dashboard nav", () => {
  const headerSrc = fs.readFileSync(path.join(repoRoot, "themes/core/Header.tsx"), "utf8");
  assert.match(headerSrc, /isSiteModeStore\(store\)/);
  assert.match(headerSrc, /!isSiteMode/);

  const layoutSrc = fs.readFileSync(path.join(repoRoot, "themes/core/Layout.tsx"), "utf8");
  assert.match(layoutSrc, /isSiteModeSkippedSection/);

  const frameSrc = fs.readFileSync(path.join(repoRoot, "components/themes/shared/ThemeFrame.tsx"), "utf8");
  assert.match(frameSrc, /!isSiteMode && <CartDrawer/);
  assert.match(frameSrc, /!isSiteMode && <SearchOverlay/);

  const cartPageSrc = fs.readFileSync(path.join(repoRoot, "app/store/[subdomain]/cart/page.tsx"), "utf8");
  assert.match(cartPageSrc, /isSiteModeStore\(store\)/);
  assert.match(cartPageSrc, /notFound\(\)/);

  const checkoutPageSrc = fs.readFileSync(path.join(repoRoot, "app/store/[subdomain]/checkout/page.tsx"), "utf8");
  assert.match(checkoutPageSrc, /isSiteModeStore\(store\)/);
  assert.match(checkoutPageSrc, /notFound\(\)/);

  const productPageSrc = fs.readFileSync(path.join(repoRoot, "app/store/[subdomain]/product/[id]/page.tsx"), "utf8");
  assert.match(productPageSrc, /isSiteModeStore/);
  assert.match(productPageSrc, /notFound\(\)/);

  const storeGateSrc = fs.readFileSync(path.join(repoRoot, "lib/headless/storeGate.ts"), "utf8");
  assert.match(storeGateSrc, /SITE_MODE_CHECKOUT_DISABLED/);
  assert.match(storeGateSrc, /status: 403/);

  const dashShellSrc = fs.readFileSync(path.join(repoRoot, "components/dashboard/dashboard-shell.tsx"), "utf8");
  assert.match(dashShellSrc, /SITE_MODE_HIDDEN_HREFS/);
  assert.match(dashShellSrc, /\/dashboard\/products/);
  assert.match(dashShellSrc, /\/dashboard\/orders/);
  assert.match(dashShellSrc, /\/dashboard\/discounts/);
});
