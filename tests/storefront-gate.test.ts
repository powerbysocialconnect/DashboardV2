import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { register } from "node:module";
import { pathToFileURL } from "node:url";

const repoRoot = path.resolve(import.meta.dirname, "..");

// Resolve Next.js extensionless imports and @/* aliases when running under Node strip-types.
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

const { NextRequest, NextResponse } = await import("next/server");
const { runProxy } = await import("../proxy");
const {
  assertStoreCanSellWithDeps,
  assertStorePublicWithDeps,
  extractStorefrontAccessToken,
} = await import("../lib/headless/storeGate");
const { ACCESS_COOKIE } = await import("../lib/storefront/access");

type ProxyDeps = Parameters<typeof runProxy>[1];
type GateCheckedStore = NonNullable<
  Awaited<ReturnType<NonNullable<Parameters<typeof assertStorePublicWithDeps>[2]>["loadStore"]>>
>;
type StoreGateDeps = NonNullable<Parameters<typeof assertStorePublicWithDeps>[2]>;

function makeProxyDeps(overrides: Partial<NonNullable<ProxyDeps>> = {}): NonNullable<ProxyDeps> {
  return {
    resolveGate: async () => ({
      store_id: "store-1",
      subdomain: "northform",
      effective_state: "password_locked",
      public_notice_copy: null,
      primary_domain: null,
      storefront_password_version: 3,
    }),
    verifyToken: async (token) => token === "valid-token",
    updateSessionFn: async () => NextResponse.next(),
    findOfflineStoreFn: async () => null,
    ...overrides,
  };
}

function makeGateStore(overrides: Partial<GateCheckedStore> = {}): GateCheckedStore {
  return {
    id: "store-1",
    name: "Northform",
    subdomain: "northform",
    public_status: "active",
    billing_status: "active",
    is_disabled: false,
    grace_ends_at: null,
    custom_storefront_url: null,
    access_mode: "password",
    storefront_password_version: 3,
    ...overrides,
  };
}

function makeGateDeps(
  store: GateCheckedStore | null,
  validToken = "valid-token"
): StoreGateDeps {
  return {
    loadStore: async () => store,
    getVerifiedDomains: async () => [],
    verifyToken: async (token) => token === validToken,
  };
}

test("proxy: password_locked GET / without cookie returns 200 + noindex + no-store + Vary", async () => {
  const req = new NextRequest("https://northform.pixeocommerce.com/", {
    headers: { host: "northform.pixeocommerce.com" },
  });
  const res = await runProxy(req, makeProxyDeps());

  assert.equal(res.status, 200);
  assert.equal(res.headers.get("x-robots-tag"), "noindex, nofollow");
  assert.equal(res.headers.get("cache-control"), "no-store, private");
  assert.equal(res.headers.get("vary"), "Cookie");
  assert.equal(res.headers.get("retry-after"), null);
  assert.equal(res.headers.get("x-store-public-status"), "password_locked");
});

test("proxy: locked deep link rewrites to the HTTP 503 handler", async () => {
  const req = new NextRequest("https://northform.pixeocommerce.com/products/x", {
    headers: { host: "northform.pixeocommerce.com" },
  });
  const res = await runProxy(req, makeProxyDeps());

  assert.match(res.headers.get("x-middleware-rewrite") || "", /\/storefront-holding\/northform$/);
  assert.equal(res.headers.get("retry-after"), "3600");
  assert.equal(res.headers.get("x-robots-tag"), "noindex, nofollow");
  assert.equal(res.headers.get("cache-control"), "no-store, private");
  assert.equal(res.headers.get("vary"), "Cookie");
  assert.equal(res.headers.get("x-store-pathname"), "/products/x");
});

test("proxy: password_locked with valid cookie unlocks / and /products/x with 200", async () => {
  for (const pathName of ["/", "/products/x"]) {
    const req = new NextRequest(`https://northform.pixeocommerce.com${pathName}`, {
      headers: {
        host: "northform.pixeocommerce.com",
        cookie: `${ACCESS_COOKIE}=valid-token`,
      },
    });
    const res = await runProxy(req, makeProxyDeps());
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("retry-after"), null);
    assert.equal(res.headers.get("x-robots-tag"), "noindex, nofollow");
    assert.equal(res.headers.get("cache-control"), "no-store, private");
    assert.equal(res.headers.get("vary"), "Cookie");
  }
});

test("proxy: canonical primary_domain redirect happens before password unlock", async () => {
  const req = new NextRequest("https://northform.pixeocommerce.com/products/x", {
    headers: { host: "northform.pixeocommerce.com" },
  });
  const res = await runProxy(
    req,
    makeProxyDeps({
      resolveGate: async () => ({
        store_id: "store-1",
        subdomain: "northform",
        effective_state: "password_locked",
        public_notice_copy: null,
        primary_domain: "shop.northform.com",
        storefront_password_version: 3,
      }),
    })
  );

  assert.equal(res.status, 308);
  assert.equal(res.headers.get("location"), "https://shop.northform.com/products/x");
});

test("proxy: unlock, lock, webhooks, and auth routes bypass the password gate", async () => {
  for (const routePath of [
    "/api/storefront/unlock",
    "/api/storefront/lock",
    "/api/webhooks/stripe",
    "/auth/callback",
  ]) {
    const req = new NextRequest(`https://northform.pixeocommerce.com${routePath}`, {
      method: "POST",
      headers: { host: "northform.pixeocommerce.com" },
    });
    const res = await runProxy(req, makeProxyDeps());
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("x-store-public-status"), null);
  }
});

test("proxy: disabled and suspended_unpaid states use existing store-gate rewrite", async () => {
  for (const state of ["disabled", "suspended_unpaid"] as const) {
    const req = new NextRequest("https://northform.pixeocommerce.com/", {
      headers: { host: "northform.pixeocommerce.com" },
    });
    const res = await runProxy(
      req,
      makeProxyDeps({
        resolveGate: async () => ({
          store_id: "store-1",
          subdomain: "northform",
          effective_state: state,
          public_notice_copy: null,
          primary_domain: null,
          storefront_password_version: null,
        }),
      })
    );
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("x-robots-tag"), "noindex, nofollow");
    assert.equal(res.headers.get("x-store-public-status"), null);
  }
});

test("proxy: public active store rewrites normally without noindex or Retry-After", async () => {
  const req = new NextRequest("https://northform.pixeocommerce.com/products/x", {
    headers: { host: "northform.pixeocommerce.com" },
  });
  const res = await runProxy(
    req,
    makeProxyDeps({
      resolveGate: async () => ({
        store_id: "store-1",
        subdomain: "northform",
        effective_state: "active",
        public_notice_copy: null,
        primary_domain: null,
        storefront_password_version: null,
      }),
    })
  );
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("x-store-public-status"), "active");
  assert.equal(res.headers.get("x-robots-tag"), null);
  assert.equal(res.headers.get("retry-after"), null);
});

test("proxy: unknown *.pixeocommerce.com subdomain at / returns 404 instead of platform homepage", async () => {
  const req = new NextRequest("https://aura.pixeocommerce.com/", {
    headers: { host: "aura.pixeocommerce.com" },
  });
  const res = await runProxy(
    req,
    makeProxyDeps({
      resolveGate: async () => null,
      findOfflineStoreFn: async () => null,
    })
  );
  assert.equal(res.status, 404);
  assert.equal(res.headers.get("x-robots-tag"), "noindex, nofollow");
  assert.equal(res.headers.get("cache-control"), "no-store");
});

test("storeGate: public store passes assertStorePublic and assertStoreCanSell", async () => {
  const deps = makeGateDeps(makeGateStore({ access_mode: "public" }));
  const req = new Request("https://northform.pixeocommerce.com/api/headless/stores/store-1/products");

  const pub = await assertStorePublicWithDeps(req, "store-1", deps);
  assert.equal(pub.ok, true);

  const sell = await assertStoreCanSellWithDeps(req, "store-1", deps);
  assert.equal(sell.ok, true);
});

test("storeGate: password_locked without token returns 403 STOREFRONT_LOCKED", async () => {
  const deps = makeGateDeps(makeGateStore());
  const req = new Request("https://northform.pixeocommerce.com/api/headless/stores/store-1/products");

  const res = await assertStorePublicWithDeps(req, "store-1", deps);
  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.response.status, 403);
    assert.equal(res.response.headers.get("vary"), "Origin, Cookie, X-PXC-Storefront-Token");
    const body = await res.response.json();
    assert.equal(body.error.code, "STOREFRONT_LOCKED");
  }
});

test("storeGate: password_locked with valid cookie or header passes public read, but checkout is always 403", async () => {
  const deps = makeGateDeps(makeGateStore());
  const cookieReq = new Request("https://northform.pixeocommerce.com/api/headless/stores/store-1/products", {
    headers: { cookie: `${ACCESS_COOKIE}=valid-token` },
  });
  const headerReq = new Request("https://northform.pixeocommerce.com/api/headless/stores/store-1/products", {
    headers: { "X-PXC-Storefront-Token": "valid-token" },
  });

  assert.equal((await assertStorePublicWithDeps(cookieReq, "store-1", deps)).ok, true);
  assert.equal((await assertStorePublicWithDeps(headerReq, "store-1", deps)).ok, true);

  for (const req of [cookieReq, headerReq]) {
    const sell = await assertStoreCanSellWithDeps(req, "store-1", deps);
    assert.equal(sell.ok, false);
    if (!sell.ok) {
      assert.equal(sell.response.status, 403);
      const body = await sell.response.json();
      assert.equal(body.error.code, "STOREFRONT_LOCKED");
    }
  }
});

test("storeGate: billing-suspended + password returns STORE_DISABLED (billing precedence)", async () => {
  const deps = makeGateDeps(makeGateStore({ billing_status: "suspended", access_mode: "password" }));
  const req = new Request("https://northform.pixeocommerce.com/api/headless/stores/store-1/products", {
    headers: { "X-PXC-Storefront-Token": "valid-token" },
  });

  const res = await assertStorePublicWithDeps(req, "store-1", deps);
  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.response.status, 403);
    const body = await res.response.json();
    assert.equal(body.error.code, "STORE_DISABLED");
  }
});

test("extractStorefrontAccessToken prefers header and parses __pxc_store cookie", () => {
  const reqWithHeader = new Request("https://example.com", {
    headers: {
      "X-PXC-Storefront-Token": "hdr-tok",
      cookie: `${ACCESS_COOKIE}=cookie-tok`,
    },
  });
  assert.equal(extractStorefrontAccessToken(reqWithHeader), "hdr-tok");

  const reqWithCookie = new Request("https://example.com", {
    headers: { cookie: `foo=bar; ${ACCESS_COOKIE}=cookie-tok%2B1; baz=qux` },
  });
  assert.equal(extractStorefrontAccessToken(reqWithCookie), "cookie-tok+1");
});

test("gate files never select storefront_password_hash", () => {
  for (const rel of [
    "proxy.ts",
    "lib/headless/storeGate.ts",
    "lib/storefront/resolveStoreConfig.ts",
    "app/store/[subdomain]/layout.tsx",
  ]) {
    const content = fs.readFileSync(path.join(repoRoot, rel), "utf8");
    assert.equal(
      content.includes("storefront_password_hash"),
      false,
      `${rel} must never reference or select storefront_password_hash`
    );
  }
});
