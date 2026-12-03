import test from "node:test";
import assert from "node:assert/strict";
import { isPlatformDomainHost, resolveHostRouting } from "../../lib/stores/routing.ts";
import { allowedOrigins, resolveSafeReturnUrl } from "../../lib/commerce/safeReturnUrl.ts";
import { getStoreOrigin } from "../../lib/stores/origin.ts";

const ROOT = "pixeocommerce.com";

test("B5 routing: subdomain and bare domain 308 to primary www host; webhooks/api bypass; /dashboard redirects", () => {
  const resolved = {
    store_id: "store-1",
    subdomain: "aura",
    public_status: "active",
    primary_domain: "www.aura.com",
  };

  assert.deepEqual(
    resolveHostRouting({
      host: "aura.pixeocommerce.com",
      pathname: "/product/123",
      rootDomain: ROOT,
      resolvedHost: resolved,
    }),
    { action: "redirect_primary", targetHost: "www.aura.com", status: 308 }
  );

  assert.deepEqual(
    resolveHostRouting({
      host: "aura.com",
      pathname: "/",
      rootDomain: ROOT,
      resolvedHost: resolved,
    }),
    { action: "redirect_primary", targetHost: "www.aura.com", status: 308 }
  );

  assert.deepEqual(
    resolveHostRouting({
      host: "aura.pixeocommerce.com",
      pathname: "/api/webhooks/stripe",
      rootDomain: ROOT,
      resolvedHost: resolved,
    }),
    { action: "next" }
  );

  assert.deepEqual(
    resolveHostRouting({
      host: "www.aura.com",
      pathname: "/dashboard/domain",
      rootDomain: ROOT,
      resolvedHost: resolved,
    }),
    { action: "redirect_platform", targetHost: "dashboard.pixeocommerce.com", status: 308 }
  );

  assert.deepEqual(
    resolveHostRouting({
      host: "www.aura.com",
      pathname: "/product/123",
      rootDomain: ROOT,
      resolvedHost: resolved,
    }),
    { action: "rewrite_store", subdomain: "aura", publicStatus: "active", isCustomDomain: true }
  );

  assert.equal(isPlatformDomainHost("fakepixeocommerce.com", ROOT), false);
  assert.equal(isPlatformDomainHost("aura.pixeocommerce.com", ROOT), true);
});

test("B5 allowedOrigins & getStoreOrigin include verified custom domains", () => {
  const origins = allowedOrigins({
    subdomain: "aura",
    verified_domains: ["www.aura.com"],
  });
  assert.ok(origins.includes("https://www.aura.com"));
  assert.ok(origins.includes("https://aura.com"));
  assert.ok(origins.includes("https://aura.pixeocommerce.com"));

  const safe = resolveSafeReturnUrl(
    "https://www.aura.com/success",
    { subdomain: "aura", verified_domains: ["www.aura.com"] },
    "https://www.aura.com",
    "/success",
    { requireSessionIdPlaceholder: true }
  );
  assert.equal(safe.rejected, false);
  assert.equal(safe.url, "https://www.aura.com/success?session_id={CHECKOUT_SESSION_ID}");

  assert.equal(
    getStoreOrigin({ subdomain: "aura", primaryDomain: "www.aura.com" }),
    "https://www.aura.com"
  );
  assert.equal(
    getStoreOrigin({ subdomain: "aura", primaryDomain: null }),
    "https://aura.pixeocommerce.com"
  );
});
