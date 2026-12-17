import assert from "node:assert/strict";
import test from "node:test";
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import { NextRequest, NextResponse } from "next/server";
import { formatStoreLink } from "../lib/storefront/storeLink";
import { resolveHostRouting, stripStorePrefix } from "../lib/stores/routing";
import { buildCheckoutBody } from "../lib/commerce/startCheckout";

register(
  `data:text/javascript,${encodeURIComponent(
    'export async function resolve(s, c, n) { if (s === "server-only") return { url: "data:text/javascript,export {}", shortCircuit: true }; return n(s, c); }'
  )}`,
  pathToFileURL(import.meta.filename)
);
const { runProxy } = await import("../proxy");
type ProxyDeps = NonNullable<Parameters<typeof runProxy>[1]>;

const ROOT = "pixeocommerce.com";

function makeProxyDeps(overrides: Partial<ProxyDeps> = {}): ProxyDeps {
  return {
    resolveGate: async () => ({
      store_id: "store-1",
      subdomain: "lafamousboutique",
      effective_state: "active",
      public_notice_copy: null,
      primary_domain: null,
      storefront_password_version: null,
    }),
    verifyToken: async () => false,
    updateSessionFn: async () => NextResponse.next(),
    findOfflineStoreFn: async () => null,
    ...overrides,
  };
}

test("formatStoreLink returns short paths on store host and /store/<sub> paths on platform/preview", () => {
  // Store host (subdomain or custom domain) -> clean short URLs
  assert.equal(formatStoreLink("/", "lafamousboutique", true), "/");
  assert.equal(formatStoreLink("/collections/all", "lafamousboutique", true), "/collections/all");
  assert.equal(formatStoreLink("product/silk-dress", "lafamousboutique", true), "/product/silk-dress");
  assert.equal(formatStoreLink("/wishlist", "lafamousboutique", true), "/wishlist");
  assert.equal(formatStoreLink("/cart", "lafamousboutique", true), "/cart");

  // Platform / preview / theme-preview -> prefixed /store/<sub> paths
  assert.equal(formatStoreLink("/", "lafamousboutique", false), "/store/lafamousboutique/");
  assert.equal(
    formatStoreLink("/collections/all", "lafamousboutique", false),
    "/store/lafamousboutique/collections/all"
  );
  assert.equal(
    formatStoreLink("product/silk-dress", "lafamousboutique", false),
    "/store/lafamousboutique/product/silk-dress"
  );

  // Empty subdomain always returns clean path
  assert.equal(formatStoreLink("/cart", "", false), "/cart");
  assert.equal(formatStoreLink("/cart", "", true), "/cart");
});

test("stripStorePrefix strips /store/<sub> (case-insensitive) and ignores other slugs", () => {
  assert.equal(stripStorePrefix("/store/lafamousboutique", "lafamousboutique"), "/");
  assert.equal(stripStorePrefix("/store/lafamousboutique/", "lafamousboutique"), "/");
  assert.equal(
    stripStorePrefix("/store/lafamousboutique/collections/all", "lafamousboutique"),
    "/collections/all"
  );
  assert.equal(
    stripStorePrefix("/store/LaFamousBoutique/product/Test-1", "lafamousboutique"),
    "/product/Test-1"
  );
  assert.equal(stripStorePrefix("/store/other-shop/collections/all", "lafamousboutique"), null);
  assert.equal(stripStorePrefix("/store/lafamousboutique2/x", "lafamousboutique"), null);
  assert.equal(stripStorePrefix("/collections/all", "lafamousboutique"), null);
});

test("resolveHostRouting redirects /store/<sub>/... to short path on subdomain and custom domain", () => {
  const resolved = {
    store_id: "store-1",
    subdomain: "lafamousboutique",
    public_status: "active",
    primary_domain: null,
  };

  assert.deepEqual(
    resolveHostRouting({
      host: "lafamousboutique.pixeocommerce.com",
      pathname: "/store/lafamousboutique",
      rootDomain: ROOT,
      resolvedHost: resolved,
    }),
    { action: "redirect_short_path", pathname: "/", status: 308 }
  );

  assert.deepEqual(
    resolveHostRouting({
      host: "lafamousboutique.pixeocommerce.com",
      pathname: "/store/lafamousboutique/collections/all",
      rootDomain: ROOT,
      resolvedHost: resolved,
    }),
    { action: "redirect_short_path", pathname: "/collections/all", status: 308 }
  );

  // Custom domain with old /store/<sub>/... URL -> 308 to short path
  assert.deepEqual(
    resolveHostRouting({
      host: "www.lafamousboutique.com",
      pathname: "/store/lafamousboutique/product/dress",
      rootDomain: ROOT,
      resolvedHost: { ...resolved, primary_domain: "www.lafamousboutique.com" },
    }),
    { action: "redirect_short_path", pathname: "/product/dress", status: 308 }
  );

  // Subdomain with primary custom domain + old /store/<sub>/... -> single-hop 308 to primary + short path
  assert.deepEqual(
    resolveHostRouting({
      host: "lafamousboutique.pixeocommerce.com",
      pathname: "/store/lafamousboutique/collections/all",
      rootDomain: ROOT,
      resolvedHost: { ...resolved, primary_domain: "www.lafamousboutique.com" },
    }),
    {
      action: "redirect_primary",
      targetHost: "www.lafamousboutique.com",
      pathname: "/collections/all",
      status: 308,
    }
  );
});

test("runProxy 308-redirects /store/<sub>/... to short URL preserving query string and password-gate headers", async () => {
  // Active store: /store/<sub>/collections/all?page=2 -> 308 /collections/all?page=2
  {
    const req = new NextRequest(
      "https://lafamousboutique.pixeocommerce.com/store/lafamousboutique/collections/all?page=2",
      { headers: { host: "lafamousboutique.pixeocommerce.com" } }
    );
    const res = await runProxy(req, makeProxyDeps());
    assert.equal(res.status, 308);
    assert.equal(
      res.headers.get("location"),
      "https://lafamousboutique.pixeocommerce.com/collections/all?page=2"
    );
  }

  // Active store root: /store/<sub> -> 308 /
  {
    const req = new NextRequest(
      "https://lafamousboutique.pixeocommerce.com/store/lafamousboutique",
      { headers: { host: "lafamousboutique.pixeocommerce.com" } }
    );
    const res = await runProxy(req, makeProxyDeps());
    assert.equal(res.status, 308);
    assert.equal(res.headers.get("location"), "https://lafamousboutique.pixeocommerce.com/");
  }

  // Custom domain: /store/<sub>/wishlist -> 308 /wishlist
  {
    const req = new NextRequest(
      "https://shop.lafamous.com/store/lafamousboutique/wishlist",
      { headers: { host: "shop.lafamous.com" } }
    );
    const res = await runProxy(
      req,
      makeProxyDeps({
        resolveGate: async () => ({
          store_id: "store-1",
          subdomain: "lafamousboutique",
          effective_state: "active",
          public_notice_copy: null,
          primary_domain: "shop.lafamous.com",
          storefront_password_version: null,
        }),
      })
    );
    assert.equal(res.status, 308);
    assert.equal(res.headers.get("location"), "https://shop.lafamous.com/wishlist");
  }

  // Password-locked store: /store/<sub>/product/x -> 308 /product/x with no-store
  {
    const req = new NextRequest(
      "https://private.pixeocommerce.com/store/private/product/x",
      { headers: { host: "private.pixeocommerce.com" } }
    );
    const res = await runProxy(
      req,
      makeProxyDeps({
        resolveGate: async () => ({
          store_id: "store-2",
          subdomain: "private",
          effective_state: "password_locked",
          public_notice_copy: null,
          primary_domain: null,
          storefront_password_version: 1,
        }),
      })
    );
    assert.equal(res.status, 308);
    assert.equal(res.headers.get("location"), "https://private.pixeocommerce.com/product/x");
    assert.match(res.headers.get("cache-control") || "", /no-store/);
  }

  // Active store short URL rewrite forwards x-store-pathname on request headers for Server Components
  {
    const req = new NextRequest(
      "https://lafamousboutique.pixeocommerce.com/collections/all",
      { headers: { host: "lafamousboutique.pixeocommerce.com" } }
    );
    const res = await runProxy(req, makeProxyDeps());
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("x-store-pathname"), "/collections/all");
    assert.equal(res.headers.get("x-middleware-request-x-store-pathname"), "/collections/all");
    assert.equal(res.headers.get("x-middleware-request-x-store-subdomain"), "lafamousboutique");
  }
});

test("buildCheckoutBody uses short Stripe return URLs on store hosts and prefixed URLs otherwise", () => {
  const base = {
    storeId: "store-1",
    subdomain: "lafamousboutique",
    origin: "https://lafamousboutique.pixeocommerce.com",
    items: [{ id: "line-1", product_id: "p1", name: "Dress", price: 50, quantity: 1 }],
    expectedSubtotal: 50,
    expectedDiscount: 0,
  };

  const shortBody = buildCheckoutBody({ ...base, shortUrls: true });
  assert.equal(
    shortBody.success_url,
    "https://lafamousboutique.pixeocommerce.com/success?session_id={CHECKOUT_SESSION_ID}"
  );
  assert.equal(shortBody.cancel_url, "https://lafamousboutique.pixeocommerce.com/cart");

  const prefixedBody = buildCheckoutBody({
    ...base,
    origin: "http://localhost:3000",
    shortUrls: false,
  });
  assert.equal(
    prefixedBody.success_url,
    "http://localhost:3000/store/lafamousboutique/success?session_id={CHECKOUT_SESSION_ID}"
  );
  assert.equal(prefixedBody.cancel_url, "http://localhost:3000/store/lafamousboutique/cart");
});
