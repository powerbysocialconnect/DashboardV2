import test, { after } from "node:test";
import assert from "node:assert/strict";

const ROOT = "pixeocommerce.com";
const prevRootDomain = process.env.NEXT_PUBLIC_ROOT_DOMAIN;
process.env.NEXT_PUBLIC_ROOT_DOMAIN = ROOT;
after(() => {
  if (prevRootDomain === undefined) delete process.env.NEXT_PUBLIC_ROOT_DOMAIN;
  else process.env.NEXT_PUBLIC_ROOT_DOMAIN = prevRootDomain;
});

const { isPlatformDomainHost, resolveHostRouting } = await import("../../lib/stores/routing.ts");
const { allowedOrigins, resolveSafeReturnUrl } = await import("../../lib/commerce/safeReturnUrl.ts");
const { getStoreOrigin } = await import("../../lib/stores/origin.ts");

test("B5 routing: subdomain and bare domain 308 to primary www host; webhooks/api bypass; /dashboard redirects", () => {
  const resolved = {
    store_id: "store-1",
    subdomain: "demo-store",
    public_status: "active",
    primary_domain: "www.demo-store.com",
  };

  assert.deepEqual(
    resolveHostRouting({
      host: "demo-store.pixeocommerce.com",
      pathname: "/product/123",
      rootDomain: ROOT,
      resolvedHost: resolved,
    }),
    { action: "redirect_primary", targetHost: "www.demo-store.com", status: 308 }
  );

  assert.deepEqual(
    resolveHostRouting({
      host: "demo-store.com",
      pathname: "/",
      rootDomain: ROOT,
      resolvedHost: resolved,
    }),
    { action: "redirect_primary", targetHost: "www.demo-store.com", status: 308 }
  );

  assert.deepEqual(
    resolveHostRouting({
      host: "demo-store.pixeocommerce.com",
      pathname: "/api/webhooks/stripe",
      rootDomain: ROOT,
      resolvedHost: resolved,
    }),
    { action: "next" }
  );

  assert.deepEqual(
    resolveHostRouting({
      host: "www.demo-store.com",
      pathname: "/dashboard/domain",
      rootDomain: ROOT,
      resolvedHost: resolved,
    }),
    { action: "redirect_platform", targetHost: "dashboard.pixeocommerce.com", status: 308 }
  );

  assert.deepEqual(
    resolveHostRouting({
      host: "www.demo-store.com",
      pathname: "/product/123",
      rootDomain: ROOT,
      resolvedHost: resolved,
    }),
    { action: "rewrite_store", subdomain: "demo-store", publicStatus: "active", isCustomDomain: true }
  );

  assert.equal(isPlatformDomainHost("fakepixeocommerce.com", ROOT), false);
  assert.equal(isPlatformDomainHost("demo-store.pixeocommerce.com", ROOT), true);
});

test("B5 allowedOrigins & getStoreOrigin include verified custom domains", () => {
  const origins = allowedOrigins({
    subdomain: "demo-store",
    verified_domains: ["www.demo-store.com"],
  });
  assert.ok(origins.includes("https://www.demo-store.com"));
  assert.ok(origins.includes("https://demo-store.com"));
  assert.ok(origins.includes("https://demo-store.pixeocommerce.com"));

  const safe = resolveSafeReturnUrl(
    "https://www.demo-store.com/success",
    { subdomain: "demo-store", verified_domains: ["www.demo-store.com"] },
    "https://www.demo-store.com",
    "/success",
    { requireSessionIdPlaceholder: true }
  );
  assert.equal(safe.rejected, false);
  assert.equal(safe.url, "https://www.demo-store.com/success?session_id={CHECKOUT_SESSION_ID}");

  assert.equal(
    getStoreOrigin({ subdomain: "demo-store", primaryDomain: "www.demo-store.com" }),
    "https://www.demo-store.com"
  );
  assert.equal(
    getStoreOrigin({ subdomain: "demo-store", primaryDomain: null }),
    "https://demo-store.pixeocommerce.com"
  );
});
