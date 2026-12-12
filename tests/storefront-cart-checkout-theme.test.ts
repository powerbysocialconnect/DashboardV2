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
    assert.match(page, /getStorefrontCatalog\(subdomain\)/);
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
