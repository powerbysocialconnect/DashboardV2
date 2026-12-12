import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

// Regression: the cart and checkout pages must take the store's theme from the server,
// not from a browser query (the browser client gets no rows from store_theme_configs,
// so every store showed the core look).
const root = process.cwd();
const read = (rel: string) => readFileSync(path.join(root, rel), "utf8").replace(/\r\n/g, "\n");

const cartPage = read("app/store/[subdomain]/cart/page.tsx");
const checkoutPage = read("app/store/[subdomain]/checkout/page.tsx");
const cartClient = read("app/store/[subdomain]/cart/CartPageClient.tsx");
const checkoutClient = read("app/store/[subdomain]/checkout/CheckoutPageClient.tsx");

for (const [name, page, client] of [
  ["cart", cartPage, cartClient],
  ["checkout", checkoutPage, checkoutClient],
] as const) {
  test(`${name} page reads the full storefront catalog on the server and passes the shell down`, () => {
    assert.match(page, /getStorefrontShell\(subdomain\)/);
    assert.doesNotMatch(page, /getStorefrontCatalog/);
    assert.doesNotMatch(page, /readStoreThemeConfig/);
    assert.match(page, /themeCode: config\?\.themeConfig\?\.theme_code \|\| "core"/);
    assert.match(page, /settings: config\?\.effectiveThemeSettings/);
    assert.match(page, /sections: config\?\.effectiveHomepageLayout/);
    assert.match(page, /headerPages: storefront\?\.headerPages/);
    assert.match(page, /footerPages: storefront\?\.footerPages/);
  });

  test(`${name} client takes the shell as a prop and does not query the theme table`, () => {
    assert.match(client, /shell = \{\}\s*\}: \{ shell\?: Record<string, unknown> \}/);
    assert.match(client, /<ThemeShell \{\.\.\.shell\}/);
    assert.doesNotMatch(client, /store_theme_configs/);
    assert.doesNotMatch(client, /setThemeCode/);
  });
}

test("checkout still shows the paused message for a paused-checkout store", () => {
  assert.match(checkoutClient, /store\.public_status === "paused_checkout"/);
  assert.match(checkoutClient, /Checkout is temporarily paused/);
});

// Regression: cart and checkout must not count as storefront page views. The catalog read
// records page weight against the store's monthly bandwidth; the shell read must not.
const storefrontRequest = read("lib/storefront/storefrontRequest.ts");
const shellResolver = read("lib/storefront/resolveStoreConfig.ts");
const shellFn = storefrontRequest.slice(storefrontRequest.indexOf("export const getStorefrontShell"), storefrontRequest.indexOf("export const storefrontNoIndex"));
const shellResolverFn = shellResolver.slice(shellResolver.indexOf("export async function resolveStorefrontShell"), shellResolver.indexOf("export async function resolveStorefront("));

test("the shell read records no page view and does not load the product list", () => {
  assert.ok(shellFn.length > 0, "getStorefrontShell exists");
  assert.doesNotMatch(shellFn, /recordStorefrontPageView/);
  assert.doesNotMatch(shellFn, /resolveStorefront\(/);
  assert.doesNotMatch(shellResolverFn, /from\("products"\)/);
  assert.doesNotMatch(shellResolverFn, /limit\(200\)/);
});

for (const [name, page] of [["cart", cartPage], ["checkout", checkoutPage]] as const) {
  test(`${name} page records nothing: no catalog read, no page-view call`, () => {
    assert.doesNotMatch(page, /getStorefrontCatalog/);
    assert.doesNotMatch(page, /recordStorefrontPageView/);
    assert.match(page, /getStorefrontShell/);
  });
}

test("cart and checkout take text colour from the theme, not hard-coded black", () => {
  for (const client of [cartClient, checkoutClient]) {
    assert.doesNotMatch(client, /\btext-black\b/);
    assert.doesNotMatch(client, /\btext-gray-900\b/);
  }
});

test("shell hides dead and Sale menu links through the same helper as the full storefront", () => {
  const resolver = readFileSync(new URL("../lib/storefront/resolveStoreConfig.ts", import.meta.url), "utf8");
  const helper = readFileSync(new URL("../lib/storefront/liveMenus.ts", import.meta.url), "utf8");
  const shell = resolver.slice(resolver.indexOf("export async function resolveStorefrontShell"), resolver.indexOf("export async function resolveStorefront("));
  assert.match(shell, /applyLiveMenuLinks\(/);
  assert.match(resolver, /applyLiveMenuLinks\(/);
  assert.match(helper, /markDeadLinks\(/);
  assert.match(helper, /storeHasSale\(/);
  // The only product read in the helper is the same newest-200 list the full storefront uses.
  assert.match(resolver, /beautyKlubProductList/);
  assert.match(readFileSync(new URL("../lib/storefront/beautyKlubProductList.ts", import.meta.url), "utf8"), /\.limit\(200\)/);
});

test("cart and checkout use theme surface tokens, not light or black fills", () => {
  for (const client of [cartClient, checkoutClient]) {
    assert.doesNotMatch(client, /\bbg-gray-50/);
    assert.doesNotMatch(client, /\bbg-white\b/);
    assert.doesNotMatch(client, /\bbg-black\b/);
    assert.doesNotMatch(client, /\bborder-black\b/);
    assert.doesNotMatch(client, /\btext-white\b/);
  }
});

test("checkout empty bag and product image use the same placeholder and page background as cart", () => {
  assert.doesNotMatch(checkoutClient, /bg-white min-h-screen/);
  assert.match(checkoutClient, /<ShoppingBag className="w-5 h-5" \/>/);
  assert.match(checkoutClient, /\{item\.image \? \(\s*<img src=\{item\.image\}/);
});
